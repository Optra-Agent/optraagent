import { hashCanonical } from "../harmonic/crypto";
import {
  OPTRA_KERNEL_SET_VERSION,
  OPTRA_RUNTIME_VERSION,
  buildDeterministicProofContext,
} from "./manifest";
import { AristotleRepository } from "./repository";
import type { RuntimeAttestation } from "./types";

/**
 * Verifies that the currently loaded kernel sources & compiled WASM artifact (if present)
 * match an active CURRENT proof artifact in the database.
 */
export async function verifyRuntimeAttestation(
  repo: AristotleRepository,
  input: {
    agentId?: string | null;
    recipeHash?: string | null;
    strategyMandateHash?: string | null;
    riskMandateHash?: string | null;
    economicMandateHash?: string | null;
    emitTapeEvent?: boolean;
  } = {},
  repoRoot: string = process.cwd(),
): Promise<RuntimeAttestation> {
  const ctx = buildDeterministicProofContext(
    {
      recipeHash: input.recipeHash ?? null,
      strategyMandateHash: input.strategyMandateHash ?? null,
      riskMandateHash: input.riskMandateHash ?? null,
      economicMandateHash: input.economicMandateHash ?? null,
    },
    repoRoot,
  );
  const proofContextHash = hashCanonical(ctx);
  const sourceBundleSha256 = hashCanonical(ctx.kernels);
  const compiledArtifactPresent = ctx.executableArtifactSha256 !== null;
  const attestationMode = compiledArtifactPresent
    ? "COMPILED_WASM_ATTESTED"
    : "SOURCE_VERIFIED_FALLBACK";

  const matchedProof = await repo.findCurrentProofByContextHash(
    proofContextHash,
    input.agentId,
  );

  const matched =
    matchedProof !== null &&
    matchedProof.lifecycleStatus === "CURRENT" &&
    matchedProof.resolvedStatus === "PROVED";

  const reason = matched
    ? `Loaded runtime matches current Aristotle proof ${matchedProof.id} (${proofContextHash.slice(0, 14)})`
    : matchedProof
      ? `Proof ${matchedProof.id} exists with status=${matchedProof.resolvedStatus} lifecycle=${matchedProof.lifecycleStatus}`
      : `No CURRENT PROVED Aristotle proof matches proofContextHash ${proofContextHash.slice(0, 14)}`;

  if (input.emitTapeEvent && input.agentId) {
    await repo.appendTapeEvent({
      decisionId: `attest-${input.agentId.slice(0, 8)}-${Date.now()}`,
      agentId: input.agentId,
      eventType: matched ? "RUNTIME_PROOF_MATCH" : "RUNTIME_PROOF_MISMATCH",
      status: matched ? "MATCH" : "MISMATCH",
      reason,
      kernelHash: proofContextHash,
      metadata: {
        attestationMode,
        compiledArtifactPresent,
        executableArtifactSha256: ctx.executableArtifactSha256,
        sourceBundleSha256,
        matchedProofId: matchedProof?.id ?? null,
      },
    });
  }

  return {
    runtimeVersion: OPTRA_RUNTIME_VERSION,
    kernelSetVersion: OPTRA_KERNEL_SET_VERSION,
    attestationMode,
    compiledArtifactPresent,
    executableArtifactSha256: ctx.executableArtifactSha256,
    sourceBundleSha256,
    proofContextHash,
    matchedProofId: matchedProof?.id ?? null,
    matched,
    reason,
    checkedAt: new Date().toISOString(),
  };
}
