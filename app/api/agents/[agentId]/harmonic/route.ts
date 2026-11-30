import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDatabase } from "../../../../../lib/db/client";
import { agents } from "../../../../../db/schema";
import { HarmonicRepository } from "../../../../../lib/harmonic/repository";
import { HarmonicService } from "../../../../../lib/harmonic/service";
import { KernelVerificationService } from "../../../../../lib/harmonic/kernels";
import { hashCanonical } from "../../../../../lib/harmonic/crypto";
import { AristotleRepository } from "../../../../../lib/aristotle/repository";
import { verifyRuntimeAttestation } from "../../../../../lib/aristotle/attestation";
import { AristotleVerificationWorker } from "../../../../../lib/aristotle/worker";
import { invalidateStaleProofs } from "../../../../../lib/aristotle/invalidation";
import {
  buildAgentGradingSummary,
  reconcilePendingHarmonicFilings,
} from "../../../../../lib/harmonic/grading-pipeline";

export async function GET(
  _req: Request,
  context: { params: Promise<{ agentId: string }> },
) {
  const { agentId } = await context.params;
  const db = await getDatabase();
  const repo = new HarmonicRepository(db);
  const aristotleRepo = new AristotleRepository(db);

  const [
    binding,
    policy,
    expectations,
    grades,
    proofs,
    tapeEvents,
    aristotleProofs,
    aristotleJobs,
    aristotlePolicy,
    aristotleAttestation,
    decisionEnvelopes,
  ] = await Promise.all([
    repo.getPublicBinding(agentId),
    repo.getVerificationPolicy(agentId),
    repo.listExpectations(agentId, 15),
    repo.listGrades(agentId, 15),
    repo.listProofs(agentId, 5),
    repo.listTapeEvents(agentId, 30),
    aristotleRepo.listProofs(agentId, 10),
    aristotleRepo.listJobs(10),
    aristotleRepo.getPolicyConfig(agentId),
    verifyRuntimeAttestation(aristotleRepo, { agentId }),
    aristotleRepo.listDecisionEnvelopes(agentId, 10),
  ]);

  const gradingSummary = buildAgentGradingSummary({
    registryId: binding?.harmonicRegistryId ?? null,
    expectations,
    grades,
  });

  return NextResponse.json({
    binding,
    policy,
    expectations,
    grades,
    gradingSummary,
    proofs,
    tapeEvents,
    aristotle: {
      apiKeyConfigured: Boolean(process.env.ARISTOTLE_API_KEY?.trim()),
      proofs: aristotleProofs,
      jobs: aristotleJobs,
      policy: aristotlePolicy,
      attestation: aristotleAttestation,
      decisionEnvelopes,
    },
  });
}

export async function POST(
  req: Request,
  context: { params: Promise<{ agentId: string }> },
) {
  const { agentId } = await context.params;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const action = String(body.action ?? "");

  const db = await getDatabase();
  const [agent] = await db.select().from(agents).where(eq(agents.id, agentId)).limit(1);
  if (!agent) {
    return NextResponse.json({ error: "Agent not found" }, { status: 404 });
  }

  const repo = new HarmonicRepository(db);
  const service = new HarmonicService(repo);
  const kernelService = new KernelVerificationService(repo);

  try {
    if (action === "register") {
      const binding = await service.ensureAgentRegistered({
        optraAgentId: agent.id,
        name: String(body.name ?? agent.name).slice(0, 40),
        kind: "mcp",
        url: "https://optraagent.cc",
      });
      return NextResponse.json({ ok: true, binding });
    }

    if (action === "updatePolicy") {
      const policy = await repo.upsertVerificationPolicy(agent.id, {
        harmonicRequiredBeforeExecution: Boolean(body.harmonicRequiredBeforeExecution),
        filingMode: (body.filingMode as "PUBLIC_OPEN" | "SEALED" | "DISABLED") ?? "PUBLIC_OPEN",
        onHarmonicUnavailable:
          (body.onHarmonicUnavailable as
            | "BLOCK_ACTION"
            | "ALLOW_WITH_UNVERIFIED_LABEL"
            | "PAUSE_AGENT") ?? "ALLOW_WITH_UNVERIFIED_LABEL",
        requireProofBeforeActivation: Boolean(body.requireProofBeforeActivation),
      });
      return NextResponse.json({ ok: true, policy });
    }

    if (action === "reconcile") {
      const reconciled = await reconcilePendingHarmonicFilings(db);
      return NextResponse.json({ ok: true, reconciled });
    }

    if (action === "aristotleVerify") {
      const aRepo = new AristotleRepository(db);
      const worker = new AristotleVerificationWorker(aRepo);
      const result = await worker.enqueueVerification({
        clientVerificationId: `agent-${agent.id.slice(0, 8)}-${Date.now()}`,
        agentId: agent.id,
        agentVersion: "2.0.0",
        recipeHash: agent.recipeHash,
        strategyMandateHash: hashCanonical(agent.recipe),
        riskMandateHash: hashCanonical({ allowNakedShortOptions: false }),
        economicMandateHash: hashCanonical({ allowTradingCapitalForServices: false }),
      });
      return NextResponse.json({ ok: true, result });
    }

    if (action === "aristotleUpdatePolicy") {
      const aRepo = new AristotleRepository(db);
      const mode =
        body.mode === "OFF" || body.mode === "ADVISORY" || body.mode === "STRICT"
          ? body.mode
          : "ADVISORY";
      const updated = await aRepo.upsertPolicyConfig({
        scopeKey: `agent:${agent.id}`,
        agentId: agent.id,
        mode,
        requireRuntimeHashMatch:
          typeof body.requireRuntimeHashMatch === "boolean"
            ? body.requireRuntimeHashMatch
            : undefined,
        updatedBy: "agent-ui",
      });
      return NextResponse.json({ ok: true, policy: updated });
    }

    if (action === "aristotleInvalidate") {
      const aRepo = new AristotleRepository(db);
      const res = await invalidateStaleProofs(aRepo, {
        agentId: agent.id,
        reason: "Operator requested proof invalidation",
      });
      return NextResponse.json({ ok: true, ...res });
    }

    if (action === "verify") {
      const proof = await kernelService.verifyAgentKernels({
        agentId: agent.id,
        recipeHash: agent.recipeHash,
        strategyMandateHash: hashCanonical(agent.recipe),
        riskMandateHash: hashCanonical({ allowNakedShortOptions: false }),
        economicMandateHash: hashCanonical({ allowTradingCapitalForServices: false }),
        dailyBudgetAtomic: 1_000_000n,
        perRequestLimitAtomic: 100_000n,
        allowNakedShortOptions: false,
        contractAddress: typeof body.contractAddress === "string" ? body.contractAddress : undefined,
      });
      return NextResponse.json({ ok: true, proof });
    }

    if (action === "file") {
      const underlying = String(body.underlying ?? agent.recipe.underlyingSymbol ?? "NVDA").toUpperCase();
      const direction = (body.direction === "down" ? "down" : "up") as "up" | "down";
      const decisionId = `manual-${agent.id.slice(0, 8)}-${Date.now()}`;
      const result = await service.filePreActionExpectation({
        agentId: agent.id,
        decisionId,
        underlying,
        strategy: agent.templateId,
        action: "MANUAL_FILING",
        direction,
        horizon: "1d",
        expectedCondition: `${agent.templateId} ${direction} expectation on ${underlying}`,
        recipeHash: agent.recipeHash,
        strategyMandateHash: hashCanonical(agent.recipe),
        riskMandateHash: hashCanonical({ allowNakedShortOptions: false }),
        economicMandateHash: hashCanonical({ allowTradingCapitalForServices: false }),
        runtimeVersion: "optra.runtime.v3",
      });
      if (!result.unverified) {
        await service.recordOutcomeAndGrade({
          agentId: agent.id,
          decisionId,
          ruleCompliance: "PASS",
          expectationOutcome: "PENDING",
        });
      }
      return NextResponse.json({ ok: true, ...result });
    }

    if (action === "reveal" && typeof body.decisionId === "string") {
      const expectation = await service.revealExpectation(agent.id, body.decisionId);
      return NextResponse.json({ ok: true, expectation });
    }

    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Harmonic action failed" },
      { status: 500 },
    );
  }
}
