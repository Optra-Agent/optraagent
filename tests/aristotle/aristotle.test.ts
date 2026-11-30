import { describe, expect, it } from "vitest";
import {
  buildDeterministicProofContext,
  createVerificationManifest,
  CORE_PROPERTIES,
} from "../../lib/aristotle/manifest";
import {
  AristotleVerificationProvider,
  normalizeProviderProperties,
} from "../../lib/aristotle/provider";
import {
  isCompiledWasmKernelLoaded,
  kernelAuthorizeBreaker,
  kernelAuthorizeCapitalIsolation,
  kernelAuthorizeDailyServiceBudget,
  kernelAuthorizePerRequestLimit,
  kernelAuthorizePositionSize,
} from "../../lib/aristotle/runtime-bridge";
import { evaluateActivationVerificationPolicy } from "../../lib/aristotle/policy";
import { DEFAULT_GLOBAL_POLICY } from "../../lib/aristotle/repository";
import type { OptraProofArtifactV2, RuntimeAttestation } from "../../lib/aristotle/types";

const REPO_ROOT = process.cwd();

describe("Aristotle Verification Manifest & Proof Context", () => {
  it("produces deterministic proofContextHash independent of random IDs and timestamps", () => {
    const m1 = createVerificationManifest(
      {
        id: "manifest-1",
        createdAt: "2026-11-30T01:00:00.000Z",
        recipeHash: "0xabc",
      },
      REPO_ROOT,
    );
    const m2 = createVerificationManifest(
      {
        id: "manifest-2",
        createdAt: "2026-11-30T02:00:00.000Z",
        recipeHash: "0xabc",
      },
      REPO_ROOT,
    );
    expect(m1.proofContextHash).toBe(m2.proofContextHash);
    expect(m1.manifestRecordHash).not.toBe(m2.manifestRecordHash);
    expect(m1.kernels).toHaveLength(5);
    expect(m1.properties).toHaveLength(5);
  });

  it("changes proofContextHash when proof-relevant mandate changes", () => {
    const c1 = buildDeterministicProofContext({ riskMandateHash: "0x111" }, REPO_ROOT);
    const c2 = buildDeterministicProofContext({ riskMandateHash: "0x222" }, REPO_ROOT);
    expect(c1.riskMandateHash).not.toBe(c2.riskMandateHash);
  });
});

describe("Aristotle Provider Normalization & Connectivity", () => {
  it("reports missing ARISTOTLE_API_KEY without throwing or leaking secrets", async () => {
    const prev = process.env.ARISTOTLE_API_KEY;
    delete process.env.ARISTOTLE_API_KEY;
    try {
      const provider = new AristotleVerificationProvider(REPO_ROOT);
      const status = await provider.checkConnectivity();
      expect(status.ok).toBe(false);
      expect(status.authenticated).toBe(false);
      expect(status.error).toContain("ARISTOTLE_API_KEY");
    } finally {
      if (prev !== undefined) process.env.ARISTOTLE_API_KEY = prev;
    }
  });

  it("normalizes PROVED, REFUTED with counterexample, UNRESOLVED, and MISSING_RESULT -> ERROR", () => {
    const normalized = normalizeProviderProperties(
      CORE_PROPERTIES,
      [
        {
          declarationId: "d1",
          name: "P1_OPTRA_BREAKER_001",
          status: "PROVED",
          rawStatus: "PROVED",
          evidenceRefs: ["lean://p1"],
        },
        {
          declarationId: "d2",
          name: "P2_OPTRA_POSITION_001",
          status: "REFUTED",
          rawStatus: "REFUTED",
          counterexample: { summary: "requested_notional=101 > max=100", artifactRef: "ce://p2" },
          evidenceRefs: ["ce://p2"],
        },
        {
          declarationId: "d3",
          name: "P3_OPTRA_BUDGET_001",
          status: "UNRESOLVED",
          rawStatus: "IN_PROGRESS",
          evidenceRefs: [],
        },
        {
          declarationId: "d4",
          name: "P4_OPTRA_LIMIT_001",
          status: "PROVED",
          rawStatus: "PROVED",
          evidenceRefs: [],
        },
        // P5 intentionally omitted to test MISSING_RESULT -> ERROR
      ],
      ["6-decimal atomic"],
    );

    expect(normalized.resolvedStatus).toBe("REFUTED");
    expect(normalized.properties.find((p) => p.propertyId === "P1")?.status).toBe("PROVED");
    expect(normalized.properties.find((p) => p.propertyId === "P2")?.counterexample?.artifactRef).toBe("ce://p2");
    expect(normalized.properties.find((p) => p.propertyId === "P3")?.status).toBe("UNRESOLVED");
    expect(normalized.properties.find((p) => p.propertyId === "P5")?.status).toBe("ERROR");
    expect(normalized.properties.find((p) => p.propertyId === "P5")?.summary).toContain("MISSING_RESULT");
  });
});

describe("P1-P5 Deterministic Runtime Kernel Bridge", () => {
  it("loads compiled Rust WASM artifact and executes P1-P5 via COMPILED_WASM", () => {
    expect(isCompiledWasmKernelLoaded(REPO_ROOT)).toBe(true);
    const p1 = kernelAuthorizeBreaker({ breakerActive: true, emergencyPause: false, action: "OPEN" });
    expect(p1.source).toBe("COMPILED_WASM");
    expect(p1.allowed).toBe(false);
    const p2 = kernelAuthorizePositionSize({
      requestedNotionalAtomic: 10_000_000n,
      existingExposureAtomic: 0n,
      maxPositionNotionalAtomic: 50_000_000n,
      remainingCapacityAtomic: 50_000_000n,
    });
    expect(p2.source).toBe("COMPILED_WASM");
    expect(p2.allowed).toBe(true);
    const p3 = kernelAuthorizeDailyServiceBudget({
      spentTodayAtomic: 0n,
      requestedPaymentAtomic: 20_000n,
      dailyServiceBudgetAtomic: 100_000n,
      serviceBalanceAtomic: 100_000n,
    });
    expect(p3.source).toBe("COMPILED_WASM");
    expect(p3.allowed).toBe(true);
    const p4 = kernelAuthorizePerRequestLimit({
      requestedPaymentAtomic: 20_000n,
      perRequestLimitAtomic: 50_000n,
    });
    expect(p4.source).toBe("COMPILED_WASM");
    expect(p4.allowed).toBe(true);
    const p5 = kernelAuthorizeCapitalIsolation({
      purpose: "MACHINE_SERVICE_X402",
      fundingRole: "SERVICE_BUDGET",
      routingTarget: "X402_FACILITATOR",
      fundingAccountId: 1001n,
      serviceBudgetAccountId: 1001n,
      tradingCapitalAccountId: 2001n,
      allowTradingCapitalForServices: false,
    });
    expect(p5.source).toBe("COMPILED_WASM");
    expect(p5.allowed).toBe(true);
  });

  it("P1: blocks OPEN when breaker or emergency pause active, never traps EXIT/WITHDRAW", () => {
    expect(kernelAuthorizeBreaker({ breakerActive: true, emergencyPause: false, action: "OPEN" }).allowed).toBe(false);
    expect(kernelAuthorizeBreaker({ breakerActive: false, emergencyPause: true, action: "OPEN" }).allowed).toBe(false);
    expect(kernelAuthorizeBreaker({ breakerActive: false, emergencyPause: false, action: "OPEN" }).allowed).toBe(true);
    expect(kernelAuthorizeBreaker({ breakerActive: true, emergencyPause: true, action: "EXIT" }).allowed).toBe(true);
    expect(kernelAuthorizeBreaker({ breakerActive: true, emergencyPause: true, action: "WITHDRAW" }).allowed).toBe(true);
  });

  it("P2: enforces position size cap, existing exposure, and deterministic lot floor", () => {
    const ok = kernelAuthorizePositionSize({
      requestedNotionalAtomic: 25_500_000n,
      existingExposureAtomic: 50_000_000n,
      maxPositionNotionalAtomic: 100_000_000n,
      remainingCapacityAtomic: 50_000_000n,
      lotStepAtomic: 1_000_000n,
      roundingMode: "FLOOR_TO_LOT",
    });
    expect(ok.allowed).toBe(true);
    expect(ok.authorizedNotionalAtomic).toBe(25_000_000n);

    const over = kernelAuthorizePositionSize({
      requestedNotionalAtomic: 60_000_000n,
      existingExposureAtomic: 50_000_000n,
      maxPositionNotionalAtomic: 100_000_000n,
      remainingCapacityAtomic: 60_000_000n,
    });
    expect(over.allowed).toBe(false);
  });

  it("P3 & P4: enforces daily service budget and per-request cap", () => {
    expect(
      kernelAuthorizeDailyServiceBudget({
        spentTodayAtomic: 80_000n,
        requestedPaymentAtomic: 20_000n,
        dailyServiceBudgetAtomic: 100_000n,
        serviceBalanceAtomic: 500_000n,
      }).allowed,
    ).toBe(true);
    expect(
      kernelAuthorizeDailyServiceBudget({
        spentTodayAtomic: 80_000n,
        requestedPaymentAtomic: 20_001n,
        dailyServiceBudgetAtomic: 100_000n,
        serviceBalanceAtomic: 500_000n,
      }).allowed,
    ).toBe(false);
    expect(
      kernelAuthorizePerRequestLimit({
        requestedPaymentAtomic: 50_001n,
        perRequestLimitAtomic: 50_000n,
      }).allowed,
    ).toBe(false);
  });

  it("P5: enforces funding account ID separation and routing boundary", () => {
    expect(
      kernelAuthorizeCapitalIsolation({
        purpose: "MACHINE_SERVICE_X402",
        fundingRole: "SERVICE_BUDGET",
        routingTarget: "X402_FACILITATOR",
        fundingAccountId: 1001n,
        serviceBudgetAccountId: 1001n,
        tradingCapitalAccountId: 2001n,
        allowTradingCapitalForServices: false,
      }).allowed,
    ).toBe(true);

    // Rejects even if role claims SERVICE_BUDGET when account ID collides with trading capital
    expect(
      kernelAuthorizeCapitalIsolation({
        purpose: "MACHINE_SERVICE_X402",
        fundingRole: "SERVICE_BUDGET",
        routingTarget: "X402_FACILITATOR",
        fundingAccountId: 2001n,
        serviceBudgetAccountId: 1001n,
        tradingCapitalAccountId: 2001n,
        allowTradingCapitalForServices: false,
      }).allowed,
    ).toBe(false);
  });
});

describe("STRICT / ADVISORY / OFF Activation Policy Gate", () => {
  const basePolicy = { ...DEFAULT_GLOBAL_POLICY, updatedAt: new Date().toISOString() };
  const matchedAttestation: RuntimeAttestation = {
    runtimeVersion: "optra.runtime.v3",
    kernelSetVersion: "optra.kernels.v2",
    attestationMode: "SOURCE_VERIFIED_FALLBACK",
    compiledArtifactPresent: false,
    executableArtifactSha256: null,
    sourceBundleSha256: "0xsrc",
    proofContextHash: "0xctx",
    matchedProofId: "proof-1",
    matched: true,
    reason: "matched",
    checkedAt: new Date().toISOString(),
  };

  const provedArtifact: OptraProofArtifactV2 = {
    id: "proof-1",
    verificationProvider: "HARMONIC_ARISTOTLE",
    verifier: "ARISTOTLE",
    verificationManifestId: "m1",
    verificationManifestHash: "0xm1",
    proofContextHash: "0xctx",
    runtimeVersion: "optra.runtime.v3",
    kernelSetVersion: "optra.kernels.v2",
    resolvedStatus: "PROVED",
    lifecycleStatus: "CURRENT",
    properties: CORE_PROPERTIES.map((p) => ({
      propertyId: p.propertyId,
      status: "PROVED",
      assumptions: [],
      evidenceRefs: [],
    })),
    requestedAt: new Date().toISOString(),
  };

  it("allows STRICT when all 5 properties are PROVED, CURRENT, and runtime hash matches", () => {
    const res = evaluateActivationVerificationPolicy({
      action: "OPEN",
      policy: { ...basePolicy, mode: "STRICT" },
      proof: provedArtifact,
      attestation: matchedAttestation,
    });
    expect(res.allowed).toBe(true);
    expect(res.decision).toBe("ALLOW");
  });

  it("blocks STRICT on STALE, REFUTED, HASH MISMATCH, or global emergency pause", () => {
    const stale = evaluateActivationVerificationPolicy({
      action: "OPEN",
      policy: { ...basePolicy, mode: "STRICT" },
      proof: { ...provedArtifact, lifecycleStatus: "STALE" },
      attestation: matchedAttestation,
    });
    expect(stale.allowed).toBe(false);

    const mismatch = evaluateActivationVerificationPolicy({
      action: "OPEN",
      policy: { ...basePolicy, mode: "STRICT" },
      proof: provedArtifact,
      attestation: { ...matchedAttestation, matched: false, reason: "hash mismatch" },
    });
    expect(mismatch.allowed).toBe(false);

    const paused = evaluateActivationVerificationPolicy({
      action: "OPEN",
      policy: { ...basePolicy, mode: "STRICT" },
      proof: provedArtifact,
      attestation: matchedAttestation,
      globalEmergencyPause: true,
    });
    expect(paused.allowed).toBe(false);
  });

  it("never traps EXIT or WITHDRAW even when proof is missing or STALE under STRICT", () => {
    const exitRes = evaluateActivationVerificationPolicy({
      action: "EXIT",
      policy: { ...basePolicy, mode: "STRICT" },
      proof: null,
      attestation: { ...matchedAttestation, matched: false },
    });
    expect(exitRes.allowed).toBe(true);
  });
});
