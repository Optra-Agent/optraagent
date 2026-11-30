import { resolve } from "node:path";
import { createVerificationManifest } from "./manifest";
import { AristotleVerificationProvider, normalizeProviderProperties } from "./provider";
import { AristotleRepository } from "./repository";
import type {
  FormalVerificationProvider,
  VerificationJobState,
  VerificationManifest,
} from "./types";

const TERMINAL_TASK_STATUSES = new Set([
  "COMPLETE",
  "COMPLETE_WITH_ERRORS",
  "OUT_OF_BUDGET",
  "FAILED",
  "CANCELED",
]);

function computeBackoffMs(attemptCount: number): number {
  const base = 15_000;
  return Math.min(base * Math.pow(2, Math.max(0, attemptCount - 1)), 15 * 60_000);
}

function buildAristotlePrompt(manifest: VerificationManifest, isRefutationFixture: boolean): string {
  if (isRefutationFixture) {
    return (
      "Verify property P1_OPTRA_BREAKER_001 on src/lib.rs: " +
      "In authorize_breaker_action_broken, when breaker_active is true and action is ActionKind::Open, " +
      "the function never returns BreakerDecision::Allow."
    );
  }
  const propLines = manifest.properties
    .map((p) => `- ${p.propertyId} (${p.title}): ${p.requirement}`)
    .join("\n");
  return `Formally verify the following OPTRA critical runtime properties in the Rust crate:\n${propLines}`;
}

export class AristotleVerificationWorker {
  constructor(
    private readonly repo: AristotleRepository = new AristotleRepository(),
    private readonly provider: FormalVerificationProvider = new AristotleVerificationProvider(),
    private readonly repoRoot: string = process.cwd(),
  ) {}

  /**
   * Idempotently enqueues a verification job with manifest deduplication and proof caching.
   */
  async enqueueVerification(input: {
    clientVerificationId: string;
    agentId?: string | null;
    agentVersion?: string;
    recipeHash?: string | null;
    strategyMandateHash?: string | null;
    riskMandateHash?: string | null;
    economicMandateHash?: string | null;
    propertyIds?: string[];
    isRefutationFixture?: boolean;
  }) {
    const existingByClient = await this.repo.findJobByClientId(input.clientVerificationId);
    if (existingByClient) {
      return { outcome: "EXISTING_JOB" as const, job: existingByClient };
    }

    const manifest = createVerificationManifest(
      {
        agentId: input.agentId ?? undefined,
        agentVersion: input.agentVersion,
        recipeHash: input.recipeHash,
        strategyMandateHash: input.strategyMandateHash,
        riskMandateHash: input.riskMandateHash,
        economicMandateHash: input.economicMandateHash,
        propertyIds: input.propertyIds,
      },
      this.repoRoot,
    );

    if (!input.isRefutationFixture) {
      const cached = await this.repo.findCurrentProofByContextHash(
        manifest.proofContextHash,
        input.agentId,
      );
      if (cached) {
        if (input.agentId) {
          await this.repo.appendTapeEvent({
            decisionId: input.clientVerificationId,
            agentId: input.agentId,
            eventType: "OPTRA_PROOF_REUSED",
            status: cached.resolvedStatus,
            reason: `Reused current Aristotle proof ${cached.id} for matching proofContextHash`,
            kernelHash: manifest.proofContextHash,
            externalUrl: cached.providerUrl ?? null,
            metadata: { proofId: cached.id, providerRunId: cached.providerRunId },
          });
        }
        return { outcome: "CACHE_HIT" as const, proof: cached, manifest };
      }

      const activeJob = await this.repo.findActiveJobByContextHash(manifest.proofContextHash);
      if (activeJob) {
        return { outcome: "DEDUPLICATED_ACTIVE_JOB" as const, job: activeJob, manifest };
      }
    }

    const policy = await this.repo.getPolicyConfig(input.agentId);
    if (policy.disableNewAristotleRuns) {
      throw new Error("ARISTOTLE_RUNS_DISABLED: Global Risk Desk has disabled new Aristotle runs.");
    }

    const savedManifest = await this.repo.saveManifest(manifest);
    const job = await this.repo.createJob({
      clientVerificationId: input.clientVerificationId,
      manifestId: savedManifest.id,
      proofContextHash: manifest.proofContextHash,
      agentId: input.agentId,
      isRefutationFixture: input.isRefutationFixture ?? false,
    });

    if (input.agentId) {
      await this.repo.appendTapeEvent({
        decisionId: input.clientVerificationId,
        agentId: input.agentId,
        eventType: "VERIFICATION_MANIFEST_CREATED",
        status: "MANIFEST_CREATED",
        reason: `Created verification manifest ${savedManifest.id}`,
        kernelHash: manifest.proofContextHash,
        metadata: { manifestId: savedManifest.id, jobId: job.id },
      });
    }

    return { outcome: "ENQUEUED" as const, job, manifest };
  }

  /**
   * Claims and advances one job in a restart-safe state machine.
   */
  async processNextJob(workerId: string = `worker-${process.pid}`) {
    const job = await this.repo.claimNextJob(workerId);
    if (!job) return { processed: false as const };

    const manifest = await this.repo.getManifestById(job.manifestId);
    if (!manifest) {
      await this.repo.updateJob(job.id, {
        state: "FAILED",
        lastError: "Manifest record missing",
        lockedAt: null,
        lockedBy: null,
      });
      return { processed: true as const, jobId: job.id, state: "FAILED" };
    }

    try {
      if (job.state === "MANIFEST_CREATED" || job.state === "PROJECT_CREATING") {
        // Never blindly resubmit if a submission was already attempted without a recorded run ID.
        if (job.state === "PROJECT_CREATING" && !job.providerProjectId) {
          await this.repo.updateJob(job.id, {
            state: "UNKNOWN_SUBMISSION",
            lastError: "Worker restarted during PROJECT_CREATING; manual or provider reconciliation required before retry.",
            lockedAt: null,
            lockedBy: null,
          });
          return { processed: true as const, jobId: job.id, state: "UNKNOWN_SUBMISSION" };
        }

        await this.repo.updateJob(job.id, { state: "PROJECT_CREATING" });
        const projectDir = job.isRefutationFixture
          ? resolve(this.repoRoot, "verification-fixtures/refuted-breaker")
          : resolve(this.repoRoot, "verification-kernels");

        const project = await this.provider.createProject({
          name: job.isRefutationFixture
            ? `optra-v3-refutation-${job.id.slice(0, 8)}`
            : `optra-kernels-${manifest.proofContextHash.slice(2, 10)}`,
          prompt: buildAristotlePrompt(manifest, job.isRefutationFixture),
          projectDir,
        });

        const nextState: VerificationJobState = project.initialRun ? "RUNNING" : "PROJECT_CREATED";
        await this.repo.updateJob(job.id, {
          state: nextState,
          providerProjectId: project.projectId,
          providerRunId: project.initialRun?.runId ?? null,
          providerUrl: project.webUrl,
          nextAttemptAt: new Date(Date.now() + 15_000),
          lockedAt: null,
          lockedBy: null,
        });

        if (job.agentId) {
          await this.repo.appendTapeEvent({
            decisionId: job.clientVerificationId,
            agentId: job.agentId,
            eventType: "ARISTOTLE_PROJECT_CREATED",
            status: nextState,
            reason: `Aristotle project ${project.projectId} created`,
            kernelHash: manifest.proofContextHash,
            externalUrl: project.webUrl,
            metadata: {
              providerProjectId: project.projectId,
              providerRunId: project.initialRun?.runId ?? null,
            },
          });
        }
        return { processed: true as const, jobId: job.id, state: nextState };
      }

      if (job.state === "PROJECT_CREATED" && job.providerProjectId && !job.providerRunId) {
        const run = await this.provider.startRun({
          projectId: job.providerProjectId,
          prompt: buildAristotlePrompt(manifest, job.isRefutationFixture),
        });
        await this.repo.updateJob(job.id, {
          state: "RUNNING",
          providerRunId: run.runId,
          nextAttemptAt: new Date(Date.now() + 15_000),
          lockedAt: null,
          lockedBy: null,
        });
        return { processed: true as const, jobId: job.id, state: "RUNNING" };
      }

      if (
        (job.state === "RUN_QUEUED" || job.state === "RUNNING" || job.state === "RESULTS_FETCHING") &&
        job.providerProjectId &&
        job.providerRunId
      ) {
        const { run, properties } = await this.provider.getRun(
          job.providerProjectId,
          job.providerRunId,
        );

        if (!TERMINAL_TASK_STATUSES.has(run.status)) {
          await this.repo.updateJob(job.id, {
            state: "RUNNING",
            nextAttemptAt: new Date(Date.now() + 20_000),
            lockedAt: null,
            lockedBy: null,
          });
          return { processed: true as const, jobId: job.id, state: "RUNNING" };
        }

        const normalized = normalizeProviderProperties(
          manifest.properties,
          properties,
          manifest.assumptions,
        );

        const proof = await this.repo.createProofArtifact({
          manifestId: job.manifestId,
          proofContextHash: manifest.proofContextHash,
          manifestRecordHash: manifest.manifestRecordHash,
          agentId: job.agentId,
          agentVersion: manifest.agentVersion ?? null,
          runtimeVersion: manifest.runtimeVersion,
          kernelSetVersion: manifest.kernelSetVersion,
          executableArtifactSha256: manifest.executableArtifactSha256,
          resolvedStatus: normalized.resolvedStatus,
          lifecycleStatus: job.isRefutationFixture ? "STALE" : "CURRENT",
          properties: normalized.properties,
          providerProjectId: job.providerProjectId,
          providerRunId: job.providerRunId,
          providerUrl: job.providerUrl,
          resolvedAt: new Date(),
        });

        await this.repo.updateJob(job.id, {
          state: "RESOLVED",
          resolvedAt: new Date(),
          lockedAt: null,
          lockedBy: null,
        });

        if (job.agentId) {
          await this.repo.appendTapeEvent({
            decisionId: job.clientVerificationId,
            agentId: job.agentId,
            eventType: "OPTRA_PROOF_CREATED",
            status: normalized.resolvedStatus,
            reason: `Aristotle proof ${proof.id} resolved as ${normalized.resolvedStatus}`,
            kernelHash: manifest.proofContextHash,
            externalUrl: job.providerUrl,
            metadata: {
              proofId: proof.id,
              providerProjectId: job.providerProjectId,
              providerRunId: job.providerRunId,
              isRefutationFixture: job.isRefutationFixture,
            },
          });
        }
        return { processed: true as const, jobId: job.id, state: "RESOLVED", proofId: proof.id };
      }

      await this.repo.updateJob(job.id, {
        state: "FAILED",
        lastError: `Invalid job state transition: ${job.state}`,
        lockedAt: null,
        lockedBy: null,
      });
      return { processed: true as const, jobId: job.id, state: "FAILED" };
    } catch (err) {
      const nextAttempt = job.attemptCount + 1;
      const msg = err instanceof Error ? err.message : "Worker error";
      const exhausted = nextAttempt >= job.maxAttempts;
      await this.repo.updateJob(job.id, {
        state: exhausted ? "FAILED" : (job.state as VerificationJobState),
        attemptCount: nextAttempt,
        nextAttemptAt: new Date(Date.now() + computeBackoffMs(nextAttempt)),
        lastError: msg,
        lockedAt: null,
        lockedBy: null,
      });
      return { processed: true as const, jobId: job.id, state: exhausted ? "FAILED" : job.state, error: msg };
    }
  }
}
