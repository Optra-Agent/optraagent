import type { PolicyConfigRecord } from "./repository";
import type { OptraProofArtifactV2, RuntimeAttestation } from "./types";

export type ActivationActionClass =
  | "ACTIVATE"
  | "OPEN"
  | "SPEND_X402"
  | "EXIT"
  | "SETTLE"
  | "EMERGENCY_RECOVERY"
  | "WITHDRAW";

export type ActivationVerificationDecision = {
  allowed: boolean;
  mode: PolicyConfigRecord["mode"];
  decision: "ALLOW" | "ALLOW_WITH_WARNING" | "BLOCK";
  reasons: string[];
  applicableProofIds: string[];
};

const NON_TRAPPED_EXIT_ACTIONS = new Set<ActivationActionClass>([
  "EXIT",
  "SETTLE",
  "EMERGENCY_RECOVERY",
  "WITHDRAW",
]);

/**
 * Evaluates OFF / ADVISORY / STRICT formal-verification policy.
 * - Never traps permitted exits, settlement, emergency recovery, or withdrawals merely because
 *   an entry proof is missing or stale.
 * - Operational Risk Desk global pause overrides formal verification even if all properties are PROVED.
 */
export function evaluateActivationVerificationPolicy(input: {
  action: ActivationActionClass;
  policy: PolicyConfigRecord;
  proof: OptraProofArtifactV2 | null;
  attestation: RuntimeAttestation;
  globalEmergencyPause?: boolean;
}): ActivationVerificationDecision {
  const { action, policy, proof, attestation, globalEmergencyPause } = input;

  // Operational Risk Desk emergency pause always overrides formal verification.
  if (globalEmergencyPause && !NON_TRAPPED_EXIT_ACTIONS.has(action)) {
    return {
      allowed: false,
      mode: policy.mode,
      decision: "BLOCK",
      reasons: ["GLOBAL_EMERGENCY_PAUSE: Operational Risk Desk pause overrides verification state."],
      applicableProofIds: proof ? [proof.id] : [],
    };
  }

  // Permitted exits/settlements/withdrawals are never trapped by stale or missing entry proofs.
  if (NON_TRAPPED_EXIT_ACTIONS.has(action)) {
    return {
      allowed: true,
      mode: policy.mode,
      decision: "ALLOW",
      reasons: [],
      applicableProofIds: proof ? [proof.id] : [],
    };
  }

  if (policy.mode === "OFF") {
    return {
      allowed: true,
      mode: "OFF",
      decision: "ALLOW",
      reasons: [],
      applicableProofIds: proof ? [proof.id] : [],
    };
  }

  const reasons: string[] = [];

  if (policy.pauseVerificationGatedActivation) {
    reasons.push("Risk Desk paused verification-gated activation.");
  }

  if (!proof) {
    reasons.push("No Aristotle proof artifact found for this runtime/agent.");
  } else {
    if (proof.lifecycleStatus === "STALE" && !policy.allowStale) {
      reasons.push(`Aristotle proof ${proof.id} is STALE (${proof.staleReason ?? "context changed"}).`);
    }
    if (proof.resolvedStatus === "REFUTED" && policy.blockActivationOnRefuted) {
      reasons.push(`Aristotle proof ${proof.id} has REFUTED property.`);
    }
    if (proof.resolvedStatus === "ERROR" && policy.blockActivationOnError) {
      reasons.push(`Aristotle proof ${proof.id} ended in provider ERROR.`);
    }
    if (proof.resolvedStatus === "UNRESOLVED" && !policy.allowUnresolved) {
      reasons.push(`Aristotle proof ${proof.id} has UNRESOLVED required property.`);
    }

    for (const reqId of policy.requiredPropertyIds) {
      const prop = proof.properties.find((p) => p.propertyId === reqId);
      if (!prop) {
        reasons.push(`Required property ${reqId} is missing from proof ${proof.id}.`);
      } else if (prop.status === "REFUTED" && policy.blockActivationOnRefuted) {
        reasons.push(`Required property ${reqId} is REFUTED.`);
      } else if (prop.status === "ERROR" && policy.blockActivationOnError) {
        reasons.push(`Required property ${reqId} has provider ERROR.`);
      } else if (prop.status === "UNRESOLVED" && !policy.allowUnresolved) {
        reasons.push(`Required property ${reqId} is UNRESOLVED.`);
      }
    }
  }

  if (policy.requireRuntimeHashMatch && !attestation.matched) {
    reasons.push(`RUNTIME_PROOF_MISMATCH: ${attestation.reason}`);
  }

  if (reasons.length === 0) {
    return {
      allowed: true,
      mode: policy.mode,
      decision: "ALLOW",
      reasons: [],
      applicableProofIds: proof ? [proof.id] : [],
    };
  }

  if (policy.mode === "ADVISORY") {
    return {
      allowed: true,
      mode: "ADVISORY",
      decision: "ALLOW_WITH_WARNING",
      reasons,
      applicableProofIds: proof ? [proof.id] : [],
    };
  }

  return {
    allowed: false,
    mode: "STRICT",
    decision: "BLOCK",
    reasons,
    applicableProofIds: proof ? [proof.id] : [],
  };
}
