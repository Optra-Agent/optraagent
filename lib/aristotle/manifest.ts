import { createHash, randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { hashCanonical } from "../harmonic/crypto";
import type {
  DeterministicProofContext,
  KernelFileDigest,
  VerificationManifest,
  VerificationPropertySpec,
} from "./types";

export const OPTRA_RUNTIME_VERSION = "optra.runtime.v3";
export const OPTRA_KERNEL_SET_VERSION = "optra.kernels.v2";
export const OPTRA_COMPILER_TARGET = "rust-2021-wasm32-unknown-unknown";
export const OPTRA_WASM_ARTIFACT_REL_PATH = "verification-kernels/artifacts/optra_kernels.wasm";

export const CORE_PROPERTIES: readonly VerificationPropertySpec[] = [
  {
    propertyId: "P1",
    title: "Breaker Enforcement",
    requirement: "When breaker_active = true or emergency_pause = true, authorize_breaker_action(OPEN) never returns Allow; permitted exits/settlements are not trapped.",
    severity: "CRITICAL",
    requiredForActivation: true,
    kernelId: "breaker",
  },
  {
    propertyId: "P2",
    title: "Position Size Boundary",
    requirement: "Authorized position notional never exceeds RiskMandate.maxPositionNotional or remaining capacity, with checked u64 arithmetic.",
    severity: "CRITICAL",
    requiredForActivation: true,
    kernelId: "position_sizing",
  },
  {
    propertyId: "P3",
    title: "Daily Service Budget",
    requirement: "spent_today_atomic + requested_payment_atomic <= daily_service_budget_atomic and <= service_balance_atomic with checked u64 arithmetic.",
    severity: "CRITICAL",
    requiredForActivation: true,
    kernelId: "service_budget",
  },
  {
    propertyId: "P4",
    title: "Per-Request Spending Limit",
    requirement: "0 < requested_payment_atomic <= per_request_limit_atomic before any machine-service payment authorization.",
    severity: "CRITICAL",
    requiredForActivation: true,
    kernelId: "per_request_limit",
  },
  {
    propertyId: "P5",
    title: "Capital Separation",
    requirement: "Machine-service x402 payments can only be funded by ServiceBudget account IDs and routed to X402Facilitator, never Trading Capital.",
    severity: "CRITICAL",
    requiredForActivation: true,
    kernelId: "capital_isolation",
  },
] as const;

const KERNEL_FILE_DEFS: ReadonlyArray<{
  kernelId: string;
  kernelName: string;
  sourcePath: string;
  specPath: string;
}> = [
  {
    kernelId: "breaker",
    kernelName: "OPTRA-BREAKER-001",
    sourcePath: "verification-kernels/src/breaker.rs",
    specPath: "verification-specs/breaker.md",
  },
  {
    kernelId: "position_sizing",
    kernelName: "OPTRA-POSITION-001",
    sourcePath: "verification-kernels/src/position_sizing.rs",
    specPath: "verification-specs/position-sizing.md",
  },
  {
    kernelId: "service_budget",
    kernelName: "OPTRA-BUDGET-001",
    sourcePath: "verification-kernels/src/service_budget.rs",
    specPath: "verification-specs/daily-service-budget.md",
  },
  {
    kernelId: "per_request_limit",
    kernelName: "OPTRA-LIMIT-001",
    sourcePath: "verification-kernels/src/per_request_limit.rs",
    specPath: "verification-specs/per-request-limit.md",
  },
  {
    kernelId: "capital_isolation",
    kernelName: "OPTRA-ISOLATION-001",
    sourcePath: "verification-kernels/src/capital_isolation.rs",
    specPath: "verification-specs/capital-isolation.md",
  },
];

export function sha256File(absPath: string): string {
  const bytes = readFileSync(absPath);
  return `0x${createHash("sha256").update(bytes).digest("hex")}`;
}

export function sha256OptionalFile(absPath: string): string | null {
  if (!existsSync(absPath)) return null;
  return sha256File(absPath);
}

export function computeKernelDigests(repoRoot: string = process.cwd()): KernelFileDigest[] {
  return KERNEL_FILE_DEFS.map((def) => ({
    kernelId: def.kernelId,
    kernelName: def.kernelName,
    language: "RUST",
    sourcePath: def.sourcePath,
    sourceSha256: sha256File(resolve(repoRoot, def.sourcePath)),
    specPath: def.specPath,
    specSha256: sha256File(resolve(repoRoot, def.specPath)),
    semanticVersion: "2.0.0",
  }));
}

export function buildDeterministicProofContext(
  input: {
    recipeHash?: string | null;
    strategyMandateHash?: string | null;
    riskMandateHash?: string | null;
    economicMandateHash?: string | null;
    assumptions?: string[];
    propertyIds?: string[];
  },
  repoRoot: string = process.cwd(),
): DeterministicProofContext {
  const cargoSha = sha256File(resolve(repoRoot, "verification-kernels/Cargo.toml"));
  const libSha = sha256File(resolve(repoRoot, "verification-kernels/src/lib.rs"));
  const tomlSha = sha256File(resolve(repoRoot, "aristotle.toml"));
  const wasmSha = sha256OptionalFile(resolve(repoRoot, OPTRA_WASM_ARTIFACT_REL_PATH));

  const selectedProps = input.propertyIds?.length
    ? CORE_PROPERTIES.filter((p) => input.propertyIds!.includes(p.propertyId))
    : [...CORE_PROPERTIES];

  return {
    runtimeVersion: OPTRA_RUNTIME_VERSION,
    kernelSetVersion: OPTRA_KERNEL_SET_VERSION,
    compilerTarget: OPTRA_COMPILER_TARGET,
    compilerConfigHash: hashCanonical({ cargoSha, libSha }),
    aristotleTomlSha256: tomlSha,
    executableArtifactSha256: wasmSha,
    kernels: computeKernelDigests(repoRoot),
    properties: selectedProps,
    assumptions: input.assumptions ?? [
      "6-decimal fixed-point u64 atomic arithmetic",
      "Caller supplies reconciled database balances and exposure",
      "Venue settlement and oracle truth are outside kernel scope",
    ],
    recipeHash: input.recipeHash ?? null,
    strategyMandateHash: input.strategyMandateHash ?? null,
    riskMandateHash: input.riskMandateHash ?? null,
    economicMandateHash: input.economicMandateHash ?? null,
    provider: "HARMONIC_ARISTOTLE",
  };
}

/**
 * Generates an immutable VerificationManifest with two distinct hashes:
 * 1. `proofContextHash`: deterministic hash excluding random IDs and timestamps (for cache & invalidation).
 * 2. `manifestRecordHash`: audit identity hash including `id`, `createdAt`, `agentId`, and `agentVersion`.
 */
export function createVerificationManifest(
  input: {
    id?: string;
    agentId?: string;
    agentVersion?: string;
    recipeHash?: string | null;
    strategyMandateHash?: string | null;
    riskMandateHash?: string | null;
    economicMandateHash?: string | null;
    assumptions?: string[];
    propertyIds?: string[];
    createdAt?: string;
  },
  repoRoot: string = process.cwd(),
): VerificationManifest {
  const id = input.id ?? `manifest-${randomUUID()}`;
  const createdAt = input.createdAt ?? new Date().toISOString();
  const context = buildDeterministicProofContext(input, repoRoot);
  const proofContextHash = hashCanonical(context);
  const manifestRecordHash = hashCanonical({
    id,
    agentId: input.agentId ?? null,
    agentVersion: input.agentVersion ?? null,
    createdAt,
    proofContextHash,
  });

  return {
    ...context,
    id,
    agentId: input.agentId,
    agentVersion: input.agentVersion,
    proofContextHash,
    manifestRecordHash,
    createdAt,
  };
}
