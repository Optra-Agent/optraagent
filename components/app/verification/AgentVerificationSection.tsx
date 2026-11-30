"use client";

import { useCallback, useEffect, useState } from "react";

type AristotleProperty = {
  propertyId: string;
  status: "PROVED" | "REFUTED" | "UNRESOLVED" | "ERROR";
  assumptions: string[];
  summary?: string;
  counterexample?: { summary?: string; artifactRef?: string };
  evidenceRefs: string[];
};

type AristotleProof = {
  id: string;
  verificationProvider: "HARMONIC_ARISTOTLE";
  verifier: "ARISTOTLE";
  verificationManifestId: string;
  verificationManifestHash: string;
  proofContextHash: string;
  runtimeVersion: string;
  kernelSetVersion: string;
  resolvedStatus: "PROVED" | "REFUTED" | "UNRESOLVED" | "ERROR";
  lifecycleStatus: "CURRENT" | "STALE";
  properties: AristotleProperty[];
  providerProjectId?: string;
  providerRunId?: string;
  providerUrl?: string;
  requestedAt: string;
  resolvedAt?: string;
  staleAt?: string;
  staleReason?: string;
};

type HarmonicState = {
  binding: {
    harmonicRegistryId: string | null;
    harmonicIdentity: string | null;
    registrationStatus: string;
    registeredAt: string | null;
    lastError: string | null;
  } | null;
  policy: {
    harmonicRequiredBeforeExecution: boolean;
    filingMode: "PUBLIC_OPEN" | "SEALED" | "DISABLED";
    onHarmonicUnavailable: string;
    requireProofBeforeActivation: boolean;
  };
  expectations: Array<{
    id: string;
    decisionId: string;
    filingMode: string;
    status: string;
    underlying: string;
    direction: string;
    horizon: string;
    harmonicReference: string | null;
    externalUrl: string | null;
    recipeHash: string;
    strategyMandateHash: string;
    createdAt: string;
  }>;
  grades: Array<{
    id: string;
    decisionId: string;
    ruleCompliance: string;
    expectationOutcome: string;
    harmonicReference: string | null;
    gradedAt: string;
  }>;
  gradingSummary?: {
    agentUrl: string | null;
    totalFiled: number;
    totalGraded: number;
    correctCount: number;
    incorrectCount: number;
    pendingCount: number;
    accuracyPct: number | null;
    rankingThreshold: number;
    remainingToRankThreshold: number;
    rankingEligible: boolean;
    upcomingMaturities: Array<{
      decisionId: string;
      subject: string;
      direction: string;
      horizon: string;
      harmonicReference: string | null;
      filingUrl: string | null;
      filedAt: string;
      matureAt: string;
    }>;
  };
  tapeEvents: Array<{
    id: string;
    eventType: string;
    status: string;
    reason: string;
    harmonicReference: string | null;
    externalUrl?: string | null;
    createdAt: string;
  }>;
  aristotle?: {
    proofs: AristotleProof[];
    jobs: Array<{
      id: string;
      state: string;
      providerProjectId: string | null;
      providerRunId: string | null;
      lastError: string | null;
      createdAt: string;
    }>;
    policy: {
      mode: "OFF" | "ADVISORY" | "STRICT";
      requireRuntimeHashMatch: boolean;
      pauseVerificationGatedActivation: boolean;
      disableNewAristotleRuns: boolean;
    };
    attestation: {
      runtimeVersion: string;
      kernelSetVersion: string;
      attestationMode: string;
      compiledArtifactPresent: boolean;
      executableArtifactSha256: string | null;
      sourceBundleSha256: string;
      proofContextHash: string;
      matchedProofId: string | null;
      matched: boolean;
      reason: string;
      checkedAt: string;
    };
    decisionEnvelopes: Array<{
      decisionId: string;
      runtimeVersion: string;
      applicableProofIds: string[];
      verificationMode: string;
      verificationDecision: string;
      harmonicFilingId: string | null;
      executionResult: string | null;
      createdAt: string;
    }>;
  };
};

const PROPERTY_TITLES: Record<string, string> = {
  P1: "Breaker blocks new ENTRY",
  P2: "Position size respects mandate",
  P3: "Daily service budget enforced",
  P4: "Per-request limit enforced",
  P5: "Capital domains isolated",
};

function statusBadgeClass(status: string): string {
  if (status === "PROVED" || status === "MATCH" || status === "CURRENT") {
    return "bg-emerald-500/15 text-emerald-300 ring-emerald-500/30";
  }
  if (status === "REFUTED" || status === "MISMATCH" || status === "ERROR") {
    return "bg-rose-500/15 text-rose-300 ring-rose-500/30";
  }
  if (status === "STALE" || status === "UNRESOLVED") {
    return "bg-amber-500/15 text-amber-300 ring-amber-500/30";
  }
  return "bg-zinc-800 text-zinc-300 ring-zinc-700";
}

export function AgentVerificationSection({
  agentId,
  agentName,
  mode = "user",
}: {
  agentId: string;
  agentName: string;
  mode?: "user" | "house";
}) {
  const [data, setData] = useState<HarmonicState | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedProp, setSelectedProp] = useState<AristotleProperty | null>(null);

  const apiBase =
    mode === "house"
      ? `/api/house/${agentId}/harmonic`
      : `/api/agents/${agentId}/harmonic`;

  const load = useCallback(async () => {
    try {
      const res = await fetch(apiBase, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as HarmonicState;
      setData(json);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load verification state");
    } finally {
      setLoading(false);
    }
  }, [apiBase]);

  useEffect(() => {
    void load();
  }, [load]);

  const runAction = async (action: string, payload: Record<string, unknown> = {}) => {
    setBusy(action);
    setError(null);
    try {
      const res = await fetch(apiBase, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...payload }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error ?? `Action ${action} failed`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusy(null);
    }
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-6 text-sm text-zinc-400">
        Loading Harmonic Agent &amp; Aristotle verification state...
      </div>
    );
  }

  const binding = data?.binding;
  const latestExpectation = data?.expectations?.[0];
  const latestGrade = data?.grades?.[0];
  const isRegistered = binding?.registrationStatus === "REGISTERED";

  const aristotle = data?.aristotle;
  const latestAristotleProof = aristotle?.proofs?.[0] ?? null;
  const activeJob = aristotle?.jobs?.[0] ?? null;
  const attestation = aristotle?.attestation;
  const policyMode = aristotle?.policy?.mode ?? "ADVISORY";
  const provedCount = latestAristotleProof
    ? latestAristotleProof.properties.filter((p) => p.status === "PROVED").length
    : 0;

  return (
    <section className="space-y-6 rounded-xl border border-zinc-800 bg-zinc-950/70 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/80 pb-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-orange-400">
            Harmonic Integration v2
          </p>
          <h3 className="text-base font-semibold text-zinc-100">
            Dual-Rail Verification: Behavioral Evidence &amp; Formal Proof
          </h3>
          <p className="text-xs text-zinc-400">
            Harmonic Agent records pre-action expectations and outcomes. Harmonic Aristotle formally verifies critical deterministic runtime kernels.
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
          {error}
        </div>
      )}

      {/* SECTION A: HARMONIC AGENT */}
      <div className="space-y-3 rounded-xl border border-zinc-800/90 bg-zinc-900/30 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
              Section A · Harmonic Agent (Behavioral Evidence)
            </div>
            <p className="text-xs text-zinc-500">
              External registry identity, pre-action expectation filings, and outcome grading.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!isRegistered && (
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void runAction("register", { name: agentName })}
                className="rounded-lg bg-emerald-500/20 px-3 py-1.5 text-xs font-medium text-emerald-300 ring-1 ring-emerald-500/40 hover:bg-emerald-500/30 disabled:opacity-50"
              >
                {busy === "register" ? "Registering..." : "Register on Harmonic"}
              </button>
            )}
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void runAction("file")}
              className="rounded-lg bg-violet-500/20 px-3 py-1.5 text-xs font-medium text-violet-300 ring-1 ring-violet-500/40 hover:bg-violet-500/30 disabled:opacity-50"
            >
              {busy === "file" ? "Filing..." : "File Expectation"}
            </button>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void runAction("reconcile")}
              className="rounded-lg bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-200 ring-1 ring-zinc-700 hover:bg-zinc-700 disabled:opacity-50"
            >
              {busy === "reconcile" ? "Reconciling..." : "Reconcile Grades"}
            </button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/60 p-3">
            <div className="text-[11px] uppercase tracking-wider text-zinc-500">Registry</div>
            <div className="mt-1 text-sm font-medium text-zinc-100">
              {isRegistered ? "REGISTERED" : binding?.registrationStatus ?? "UNREGISTERED"}
            </div>
            <div className="mt-0.5 truncate font-mono text-xs text-zinc-400">
              {binding?.harmonicRegistryId ?? binding?.harmonicIdentity ?? "No external ID"}
            </div>
          </div>

          <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/60 p-3">
            <div className="text-[11px] uppercase tracking-wider text-zinc-500">Latest Expectation</div>
            <div className="mt-1 text-sm font-medium text-zinc-100">
              {latestExpectation ? latestExpectation.status : "NONE"}
            </div>
            <div className="mt-0.5 text-xs text-zinc-400">
              {latestExpectation
                ? `${latestExpectation.filingMode} · ${latestExpectation.underlying}`
                : "No expectations filed"}
            </div>
          </div>

          <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/60 p-3">
            <div className="text-[11px] uppercase tracking-wider text-zinc-500">Filing Reference</div>
            <div className="mt-1 truncate font-mono text-xs font-medium text-emerald-300">
              {latestExpectation?.harmonicReference ?? "—"}
            </div>
            {latestExpectation?.externalUrl ? (
              <a
                href={latestExpectation.externalUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-0.5 inline-block text-xs text-sky-400 hover:underline"
              >
                Inspect filing →
              </a>
            ) : (
              <div className="mt-0.5 text-xs text-zinc-500">Awaiting filing</div>
            )}
          </div>

          <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/60 p-3">
            <div className="text-[11px] uppercase tracking-wider text-zinc-500">Outcome &amp; Rank Progress</div>
            <div className="mt-1 text-sm font-medium text-zinc-100">
              {data?.gradingSummary
                ? `${data.gradingSummary.correctCount}/${data.gradingSummary.totalGraded} (${data.gradingSummary.accuracyPct ?? 0}%)`
                : latestGrade
                  ? latestGrade.expectationOutcome
                  : "NONE"}
            </div>
            <div className="mt-0.5 text-xs text-zinc-400">
              {data?.gradingSummary
                ? data.gradingSummary.rankingEligible
                  ? "Rank-eligible (≥30 graded)"
                  : `${data.gradingSummary.remainingToRankThreshold} more graded to rank (30 min)`
                : latestGrade
                  ? `Compliance: ${latestGrade.ruleCompliance}`
                  : "Awaiting graded action"}
            </div>
          </div>
        </div>

        {data?.gradingSummary?.upcomingMaturities && data.gradingSummary.upcomingMaturities.length > 0 && (
          <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/60 p-3 text-xs">
            <div className="mb-1.5 font-medium text-zinc-200">
              Upcoming Harmonic Maturities ({data.gradingSummary.upcomingMaturities.length})
            </div>
            <div className="space-y-1">
              {data.gradingSummary.upcomingMaturities.slice(0, 5).map((m) => (
                <div key={m.decisionId} className="flex flex-wrap items-center justify-between gap-2 text-zinc-300">
                  <span className="font-mono text-[11px]">
                    {m.subject} · {m.direction.toUpperCase()} · {m.horizon} · {m.harmonicReference}
                  </span>
                  <span className="text-zinc-400">
                    Matures {new Date(m.matureAt).toLocaleString()}
                    {m.filingUrl && (
                      <a
                        href={m.filingUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="ml-2 text-sky-400 hover:underline"
                      >
                        Verify →
                      </a>
                    )}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* SECTION B: ARISTOTLE VERIFIED RUNTIME */}
      <div className="space-y-4 rounded-xl border border-orange-500/25 bg-zinc-900/35 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-orange-400">
              Section B · Aristotle Verified Runtime (Formal Proof)
            </div>
            <p className="text-xs text-zinc-500">
              Machine-checked formal verification of deterministic P1–P5 boundary kernels under stated assumptions.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Aristotle Verification Policy Mode"
              value={policyMode}
              disabled={busy !== null}
              onChange={(e) =>
                void runAction("aristotleUpdatePolicy", { mode: e.target.value })
              }
              className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-200"
            >
              <option value="OFF">Policy: OFF</option>
              <option value="ADVISORY">Policy: ADVISORY</option>
              <option value="STRICT">Policy: STRICT</option>
            </select>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void runAction("aristotleVerify")}
              className="rounded-lg bg-orange-500/20 px-3 py-1.5 text-xs font-medium text-orange-300 ring-1 ring-orange-500/40 hover:bg-orange-500/30 disabled:opacity-50"
            >
              {busy === "aristotleVerify" ? "Queuing..." : "Request Aristotle Verification"}
            </button>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void runAction("aristotleInvalidate")}
              className="rounded-lg bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-300 ring-1 ring-zinc-700 hover:bg-zinc-700 disabled:opacity-50"
            >
              Mark Stale
            </button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/60 p-3">
            <div className="text-[11px] uppercase tracking-wider text-zinc-500">Verification State</div>
            <div className="mt-1">
              <span
                className={`inline-flex rounded px-2 py-0.5 text-xs font-semibold ring-1 ${statusBadgeClass(
                  latestAristotleProof?.resolvedStatus ?? "NOT_VERIFIED",
                )}`}
              >
                {latestAristotleProof ? latestAristotleProof.resolvedStatus : "NOT VERIFIED"}
              </span>
            </div>
            <div className="mt-1 text-[11px] text-zinc-500">
              {activeJob ? `Worker: ${activeJob.state}` : "No queued job"}
            </div>
          </div>

          <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/60 p-3">
            <div className="text-[11px] uppercase tracking-wider text-zinc-500">Lifecycle</div>
            <div className="mt-1">
              <span
                className={`inline-flex rounded px-2 py-0.5 text-xs font-semibold ring-1 ${statusBadgeClass(
                  latestAristotleProof?.lifecycleStatus ?? "NONE",
                )}`}
              >
                {latestAristotleProof ? latestAristotleProof.lifecycleStatus : "NONE"}
              </span>
            </div>
            <div className="mt-1 text-[11px] text-zinc-500">
              {latestAristotleProof?.resolvedAt
                ? `Verified ${new Date(latestAristotleProof.resolvedAt).toLocaleDateString()}`
                : "Awaiting external run"}
            </div>
          </div>

          <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/60 p-3">
            <div className="text-[11px] uppercase tracking-wider text-zinc-500">Runtime &amp; Kernel Set</div>
            <div className="mt-1 font-mono text-xs font-medium text-zinc-100">
              {attestation?.runtimeVersion ?? "optra.runtime.v3"}
            </div>
            <div className="mt-0.5 font-mono text-[11px] text-zinc-400">
              {attestation?.kernelSetVersion ?? "optra.kernels.v2"}
            </div>
          </div>

          <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/60 p-3">
            <div className="text-[11px] uppercase tracking-wider text-zinc-500">Runtime Hash</div>
            <div className="mt-1">
              <span
                className={`inline-flex rounded px-2 py-0.5 text-xs font-semibold ring-1 ${statusBadgeClass(
                  attestation?.matched ? "MATCH" : "MISMATCH",
                )}`}
              >
                {attestation?.matched ? "MATCH" : "MISMATCH"}
              </span>
            </div>
            <div className="mt-1 truncate font-mono text-[11px] text-zinc-400">
              {attestation?.proofContextHash.slice(0, 16) ?? "—"}
            </div>
          </div>

          <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/60 p-3">
            <div className="text-[11px] uppercase tracking-wider text-zinc-500">Critical Properties</div>
            <div className="mt-1 text-sm font-semibold text-zinc-100">
              {latestAristotleProof ? `${provedCount} / ${latestAristotleProof.properties.length} PROVED` : "0 / 5 PROVED"}
            </div>
            <div className="mt-0.5 text-[11px] text-zinc-400">
              {attestation?.compiledArtifactPresent ? "Compiled WASM attested" : "Source bundle hashed"}
            </div>
          </div>
        </div>

        {/* Property Table */}
        <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/60 p-3">
          <div className="mb-2 flex items-center justify-between text-xs font-medium text-zinc-200">
            <span>Critical Boundary Properties (P1–P5)</span>
            {latestAristotleProof?.providerUrl && (
              <a
                href={latestAristotleProof.providerUrl}
                target="_blank"
                rel="noreferrer"
                className="text-orange-400 hover:underline"
              >
                Provider Evidence ({latestAristotleProof.providerProjectId?.slice(0, 8)}) →
              </a>
            )}
          </div>
          <div className="divide-y divide-zinc-800/70 text-xs">
            {["P1", "P2", "P3", "P4", "P5"].map((pid) => {
              const prop = latestAristotleProof?.properties.find((p) => p.propertyId === pid);
              const status = prop?.status ?? "UNVERIFIED";
              return (
                <div key={pid} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div>
                    <span className="font-mono font-semibold text-zinc-100">{pid}</span>
                    <span className="ml-2 text-zinc-300">{PROPERTY_TITLES[pid]}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {prop && (
                      <button
                        type="button"
                        onClick={() => setSelectedProp(selectedProp?.propertyId === pid ? null : prop)}
                        className="text-[11px] text-zinc-400 underline hover:text-zinc-200"
                      >
                        {selectedProp?.propertyId === pid ? "Hide details" : "Inspect"}
                      </button>
                    )}
                    <span className={`rounded px-2 py-0.5 font-mono text-[11px] ring-1 ${statusBadgeClass(status)}`}>
                      {status}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Selected Property Detail & Counterexample Inspection */}
        {selectedProp && (
          <div className="rounded-lg border border-zinc-700 bg-zinc-950 p-3 text-xs space-y-2">
            <div className="flex items-center justify-between">
              <strong className="text-zinc-100">
                {selectedProp.propertyId} — {PROPERTY_TITLES[selectedProp.propertyId]}
              </strong>
              <span className={`rounded px-2 py-0.5 font-mono text-[11px] ring-1 ${statusBadgeClass(selectedProp.status)}`}>
                {selectedProp.status}
              </span>
            </div>
            {selectedProp.summary && <p className="text-zinc-300">{selectedProp.summary}</p>}
            {selectedProp.assumptions.length > 0 && (
              <div>
                <div className="text-[11px] uppercase text-zinc-500">Assumptions</div>
                <ul className="mt-1 list-disc pl-4 text-zinc-400">
                  {selectedProp.assumptions.map((a) => (
                    <li key={a}>{a}</li>
                  ))}
                </ul>
              </div>
            )}
            {selectedProp.counterexample && (
              <div className="rounded border border-rose-500/30 bg-rose-500/10 p-2 text-rose-200">
                <div className="font-semibold">Counterexample / Refutation Evidence</div>
                <p className="mt-0.5">{selectedProp.counterexample.summary}</p>
                {selectedProp.counterexample.artifactRef && (
                  <div className="mt-1 font-mono text-[11px]">
                    Artifact: {selectedProp.counterexample.artifactRef}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Unified Decision Envelopes */}
        {aristotle?.decisionEnvelopes && aristotle.decisionEnvelopes.length > 0 && (
          <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/60 p-3 text-xs">
            <div className="mb-2 font-medium text-zinc-200">
              Unified Decision Envelopes ({aristotle.decisionEnvelopes.length})
            </div>
            <div className="space-y-1.5">
              {aristotle.decisionEnvelopes.slice(0, 5).map((env) => (
                <div key={env.decisionId} className="flex flex-wrap items-center justify-between gap-2 text-zinc-300">
                  <span className="font-mono text-[11px]">
                    {env.decisionId.slice(0, 18)} · {env.verificationMode}:{env.verificationDecision}
                    {env.harmonicFilingId ? ` · Filing ${env.harmonicFilingId}` : ""}
                  </span>
                  <span className="text-zinc-400">
                    Proofs: {env.applicableProofIds.length} · {env.executionResult ?? "RECORDED"}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* OPTRA TAPE */}
      {data?.tapeEvents && data.tapeEvents.length > 0 && (
        <div className="rounded-lg border border-zinc-800/80 bg-zinc-900/40 p-4 text-xs">
          <div className="mb-2 font-medium text-zinc-200">
            OPTRA Verification &amp; Harmonic Tape ({data.tapeEvents.length})
          </div>
          <ul className="space-y-1.5">
            {data.tapeEvents.slice(0, 10).map((ev) => (
              <li key={ev.id} className="flex flex-wrap items-center justify-between gap-2 text-zinc-300">
                <span>
                  <code className="font-mono text-[11px] text-orange-300">{ev.eventType}</code>{" "}
                  — {ev.reason}
                </span>
                <span className="text-[11px] text-zinc-500">
                  {new Date(ev.createdAt).toLocaleString()}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
