import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import type {
  AristotlePropertyStatus,
  CreateVerificationProjectInput,
  FormalVerificationProvider,
  OptraProofPropertyResult,
  ProviderProperty,
  VerificationProject,
  VerificationPropertySpec,
  VerificationRun,
} from "./types";

function resolvePythonBin(repoRoot: string): string {
  if (process.env.ARISTOTLE_PYTHON_BIN?.trim()) {
    return process.env.ARISTOTLE_PYTHON_BIN.trim();
  }
  const venvPy = resolve(repoRoot, ".venv-aristotle/bin/python");
  if (existsSync(venvPy)) return venvPy;
  return "python3";
}

function redactError(message: string): string {
  const key = process.env.ARISTOTLE_API_KEY?.trim();
  if (key && message.includes(key)) {
    return message.replaceAll(key, "[REDACTED]");
  }
  return message;
}

function runPythonCommand<T>(
  command: Record<string, unknown>,
  repoRoot: string = process.cwd(),
  timeoutMs: number = 60_000,
): Promise<T> {
  const pythonBin = resolvePythonBin(repoRoot);
  const scriptPath = resolve(repoRoot, "python/aristotle_runner.py");

  return new Promise((resolvePromise, rejectPromise) => {
    const child = execFile(
      pythonBin,
      [scriptPath],
      {
        cwd: repoRoot,
        timeout: timeoutMs,
        maxBuffer: 4 * 1024 * 1024,
        env: {
          ...process.env,
          PYTHONUNBUFFERED: "1",
        },
      },
      (err, stdout, stderr) => {
        const outText = stdout?.trim() ?? "";
        if (outText) {
          try {
            const parsed = JSON.parse(outText) as T & { ok?: boolean; error?: string };
            if (parsed && typeof parsed === "object" && "ok" in parsed && !parsed.ok) {
              rejectPromise(new Error(redactError(String(parsed.error ?? "Aristotle runner error"))));
              return;
            }
            resolvePromise(parsed);
            return;
          } catch {
            // Fall through to error handling
          }
        }
        if (err) {
          const msg = stderr?.trim() || err.message || "Aristotle runner failed";
          rejectPromise(new Error(redactError(msg)));
          return;
        }
        rejectPromise(new Error("Empty response from Aristotle runner"));
      },
    );

    child.stdin?.write(JSON.stringify(command));
    child.stdin?.end();
  });
}

export function normalizeProviderProperties(
  expected: readonly VerificationPropertySpec[],
  providerProps: readonly ProviderProperty[],
  defaultAssumptions: readonly string[],
): {
  resolvedStatus: AristotlePropertyStatus;
  properties: OptraProofPropertyResult[];
} {
  const results: OptraProofPropertyResult[] = expected.map((spec) => {
    const match = providerProps.find(
      (p) =>
        p.name.toUpperCase().includes(spec.propertyId.toUpperCase()) ||
        p.name.toUpperCase().includes(spec.kernelId.toUpperCase()),
    );

    if (!match) {
      return {
        propertyId: spec.propertyId,
        status: "ERROR",
        assumptions: [...defaultAssumptions],
        summary: `MISSING_RESULT: Provider did not return a declaration for ${spec.propertyId}`,
        evidenceRefs: [],
      };
    }

    let status: AristotlePropertyStatus;
    if (match.status === "PROVED") status = "PROVED";
    else if (match.status === "REFUTED") status = "REFUTED";
    else if (match.status === "UNRESOLVED" || match.status === "IN_PROGRESS") status = "UNRESOLVED";
    else status = "ERROR";

    return {
      propertyId: spec.propertyId,
      status,
      assumptions: [...defaultAssumptions],
      summary: match.description ?? `${match.rawStatus} (${match.name})`,
      counterexample: match.counterexample
        ? {
            summary: match.counterexample.summary ?? undefined,
            artifactRef: match.counterexample.artifactRef ?? undefined,
          }
        : undefined,
      evidenceRefs: match.evidenceRefs,
    };
  });

  let resolvedStatus: AristotlePropertyStatus = "PROVED";
  if (results.some((r) => r.status === "REFUTED")) resolvedStatus = "REFUTED";
  else if (results.some((r) => r.status === "ERROR")) resolvedStatus = "ERROR";
  else if (results.some((r) => r.status === "UNRESOLVED")) resolvedStatus = "UNRESOLVED";

  return { resolvedStatus, properties: results };
}

export class AristotleVerificationProvider implements FormalVerificationProvider {
  constructor(private readonly repoRoot: string = process.cwd()) {}

  async checkConnectivity(): Promise<{ ok: boolean; authenticated: boolean; sdk: string; error?: string }> {
    if (!process.env.ARISTOTLE_API_KEY?.trim()) {
      return {
        ok: false,
        authenticated: false,
        sdk: "aristotlelib==3.4.0",
        error: "ARISTOTLE_API_KEY is not configured in server environment.",
      };
    }
    try {
      const res = await runPythonCommand<{ ok: boolean; authenticated: boolean; sdk: string }>(
        { command: "health" },
        this.repoRoot,
      );
      return res;
    } catch (err) {
      return {
        ok: false,
        authenticated: false,
        sdk: "aristotlelib==3.4.0",
        error: redactError(err instanceof Error ? err.message : "Connectivity check failed"),
      };
    }
  }

  async createProject(input: CreateVerificationProjectInput): Promise<VerificationProject> {
    const res = await runPythonCommand<{
      projectId: string;
      webUrl: string;
      run?: VerificationRun | null;
    }>(
      {
        command: "create_project",
        name: input.name,
        prompt: input.prompt,
        projectDir: input.projectDir,
      },
      this.repoRoot,
    );
    return {
      projectId: res.projectId,
      webUrl: res.webUrl,
      initialRun: res.run ?? undefined,
    };
  }

  async startRun(input: { projectId: string; prompt: string; projectDir?: string }): Promise<VerificationRun> {
    const res = await runPythonCommand<{ run: VerificationRun }>(
      {
        command: "start_run",
        projectId: input.projectId,
        prompt: input.prompt,
        projectDir: input.projectDir ?? null,
      },
      this.repoRoot,
    );
    return res.run;
  }

  async getRun(
    projectId: string,
    runId: string,
  ): Promise<{ run: VerificationRun; properties: ProviderProperty[] }> {
    return runPythonCommand<{ run: VerificationRun; properties: ProviderProperty[] }>(
      {
        command: "get_run",
        projectId,
        runId,
      },
      this.repoRoot,
    );
  }

  async cancelRun(projectId: string, runId: string): Promise<void> {
    await runPythonCommand(
      {
        command: "cancel_run",
        projectId,
        runId,
      },
      this.repoRoot,
    );
  }
}
