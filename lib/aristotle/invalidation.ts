import { buildDeterministicProofContext } from "./manifest";
import { AristotleRepository } from "./repository";
import { hashCanonical } from "../harmonic/crypto";

/**
 * Marks any CURRENT proofs whose `proofContextHash` no longer matches the active
 * deterministic proof context as `lifecycleStatus = STALE`, while preserving the
 * historical `resolvedStatus` (e.g., PROVED / REFUTED) intact for auditability.
 */
export async function invalidateStaleProofs(
  repo: AristotleRepository,
  input: {
    agentId?: string | null;
    recipeHash?: string | null;
    strategyMandateHash?: string | null;
    riskMandateHash?: string | null;
    economicMandateHash?: string | null;
    reason?: string;
  },
  repoRoot: string = process.cwd(),
): Promise<{ invalidatedCount: number; currentProofContextHash: string }> {
  const ctx = buildDeterministicProofContext(
    {
      recipeHash: input.recipeHash ?? null,
      strategyMandateHash: input.strategyMandateHash ?? null,
      riskMandateHash: input.riskMandateHash ?? null,
      economicMandateHash: input.economicMandateHash ?? null,
    },
    repoRoot,
  );
  const currentProofContextHash = hashCanonical(ctx);
  const reason =
    input.reason ??
    `Proof context changed (expected ${currentProofContextHash.slice(0, 18)})`;

  const updated = await repo.markProofsStaleForMismatch(
    currentProofContextHash,
    reason,
    input.agentId,
  );

  for (const row of updated) {
    if (row.agentId) {
      await repo.appendTapeEvent({
        decisionId: `stale-${row.id}`,
        agentId: row.agentId,
        eventType: "OPTRA_PROOF_STALE",
        status: "STALE",
        reason,
        kernelHash: row.proofContextHash,
        metadata: {
          proofId: row.id,
          historicalResolvedStatus: row.resolvedStatus,
          previousProofContextHash: row.proofContextHash,
          currentProofContextHash,
        },
      });
    }
  }

  return {
    invalidatedCount: updated.length,
    currentProofContextHash,
  };
}
