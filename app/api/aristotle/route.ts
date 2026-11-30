import { NextResponse } from "next/server";
import { verifyRuntimeAttestation } from "../../../lib/aristotle/attestation";
import { invalidateStaleProofs } from "../../../lib/aristotle/invalidation";
import { AristotleVerificationProvider } from "../../../lib/aristotle/provider";
import { AristotleRepository } from "../../../lib/aristotle/repository";
import { AristotleVerificationWorker } from "../../../lib/aristotle/worker";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const agentId = url.searchParams.get("agentId");
  const repo = new AristotleRepository();

  const [proofs, jobs, policy, attestation] = await Promise.all([
    repo.listProofs(agentId, 20),
    repo.listJobs(20),
    repo.getPolicyConfig(agentId),
    verifyRuntimeAttestation(repo, { agentId }),
  ]);

  return NextResponse.json({
    provider: "HARMONIC_ARISTOTLE",
    apiKeyConfigured: Boolean(process.env.ARISTOTLE_API_KEY?.trim()),
    proofs,
    jobs,
    policy,
    attestation,
  });
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const action = String(body.action ?? "");
  const agentId = typeof body.agentId === "string" ? body.agentId : null;

  const repo = new AristotleRepository();
  const provider = new AristotleVerificationProvider();
  const worker = new AristotleVerificationWorker(repo, provider);

  try {
    if (action === "checkConnectivity") {
      const status = await provider.checkConnectivity();
      return NextResponse.json({ ok: status.ok, status });
    }

    if (action === "enqueueVerification") {
      const clientVerificationId =
        typeof body.clientVerificationId === "string" && body.clientVerificationId.trim()
          ? body.clientVerificationId.trim()
          : `verify-${agentId ?? "core"}-${Date.now()}`;

      const result = await worker.enqueueVerification({
        clientVerificationId,
        agentId,
        agentVersion: typeof body.agentVersion === "string" ? body.agentVersion : "2.0.0",
        recipeHash: typeof body.recipeHash === "string" ? body.recipeHash : null,
        strategyMandateHash:
          typeof body.strategyMandateHash === "string" ? body.strategyMandateHash : null,
        riskMandateHash: typeof body.riskMandateHash === "string" ? body.riskMandateHash : null,
        economicMandateHash:
          typeof body.economicMandateHash === "string" ? body.economicMandateHash : null,
        propertyIds: Array.isArray(body.propertyIds)
          ? body.propertyIds.map(String)
          : undefined,
        isRefutationFixture: Boolean(body.isRefutationFixture),
      });
      return NextResponse.json({ ok: true, result });
    }

    if (action === "processWorkerOnce") {
      const step = await worker.processNextJob("api-manual");
      return NextResponse.json({ ok: true, step });
    }

    if (action === "invalidateStale") {
      const res = await invalidateStaleProofs(repo, {
        agentId,
        reason: typeof body.reason === "string" ? body.reason : undefined,
      });
      return NextResponse.json({ ok: true, ...res });
    }

    if (action === "updatePolicy") {
      const scopeKey = agentId ? `agent:${agentId}` : "global";
      const updated = await repo.upsertPolicyConfig({
        scopeKey,
        agentId,
        mode:
          body.mode === "OFF" || body.mode === "ADVISORY" || body.mode === "STRICT"
            ? body.mode
            : undefined,
        allowUnresolved:
          typeof body.allowUnresolved === "boolean" ? body.allowUnresolved : undefined,
        allowStale: typeof body.allowStale === "boolean" ? body.allowStale : undefined,
        requireRuntimeHashMatch:
          typeof body.requireRuntimeHashMatch === "boolean"
            ? body.requireRuntimeHashMatch
            : undefined,
        pauseVerificationGatedActivation:
          typeof body.pauseVerificationGatedActivation === "boolean"
            ? body.pauseVerificationGatedActivation
            : undefined,
        disableNewAristotleRuns:
          typeof body.disableNewAristotleRuns === "boolean"
            ? body.disableNewAristotleRuns
            : undefined,
        allowExistingCurrentProofs:
          typeof body.allowExistingCurrentProofs === "boolean"
            ? body.allowExistingCurrentProofs
            : undefined,
        updatedBy: typeof body.updatedBy === "string" ? body.updatedBy : "operator",
      });
      return NextResponse.json({ ok: true, policy: updated });
    }

    return NextResponse.json({ error: `Unsupported action: ${action}` }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Aristotle operation failed" },
      { status: 400 },
    );
  }
}
