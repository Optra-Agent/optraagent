"use client";

import { useCallback, useEffect, useState } from "react";
import { Toaster, toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { AssetLogo } from "../market/AssetLogo";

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
  };
};

const PROPERTY_META: Record<string, { title: string; kernel: string }> = {
  P1: { title: "Breaker blocks new ENTRY", kernel: "verification-kernels/src/breaker.rs" },
  P2: { title: "Position size respects mandate", kernel: "verification-kernels/src/position_sizing.rs" },
  P3: { title: "Daily service budget enforced", kernel: "verification-kernels/src/service_budget.rs" },
  P4: { title: "Per-request limit enforced", kernel: "verification-kernels/src/per_request_limit.rs" },
  P5: { title: "Capital domains isolated", kernel: "verification-kernels/src/capital_isolation.rs" },
};

function badgeVariant(status: string): "default" | "secondary" | "destructive" | "outline" {
  if (status === "PROVED" || status === "MATCH" || status === "CURRENT" || status === "CORRECT") {
    return "default";
  }
  if (status === "REFUTED" || status === "MISMATCH" || status === "ERROR" || status === "INCORRECT") {
    return "destructive";
  }
  return "secondary";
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
  const [selectedProp, setSelectedProp] = useState<AristotleProperty | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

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
      setNowMs(Date.now());
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load verification state");
    } finally {
      setLoading(false);
    }
  }, [apiBase]);

  useEffect(() => {
    let active = true;
    fetch(apiBase, { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return (await res.json()) as HarmonicState;
      })
      .then((json) => {
        if (!active) return;
        setData(json);
        setNowMs(Date.now());
      })
      .catch((err) => {
        if (!active) return;
        toast.error(err instanceof Error ? err.message : "Failed to load verification state");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [apiBase]);

  const runAction = async (action: string, payload: Record<string, unknown> = {}, successMsg?: string) => {
    setBusy(action);
    try {
      const res = await fetch(apiBase, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...payload }),
      });
      const json = (await res.json()) as { error?: string; reconciled?: { checked: number; graded: number } };
      if (!res.ok) throw new Error(json.error ?? `Action ${action} failed`);
      await load();
      if (action === "reconcile" && json.reconciled) {
        toast.success(`Reconciled ${json.reconciled.checked} filings (${json.reconciled.graded} newly graded)`);
      } else {
        toast.success(successMsg ?? `${action} completed`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusy(null);
    }
  };

  if (loading) {
    return (
      <Card className="border-zinc-800 bg-zinc-950/70">
        <CardHeader>
          <Skeleton className="h-5 w-64" />
          <Skeleton className="h-4 w-96" />
        </CardHeader>
        <CardContent className="space-y-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-32 w-full" />
        </CardContent>
      </Card>
    );
  }

  const binding = data?.binding;
  const isRegistered = binding?.registrationStatus === "REGISTERED";
  const summary = data?.gradingSummary;
  const gradeByDecision = new Map((data?.grades ?? []).map((g) => [g.decisionId, g]));

  const upcomingMaturities = (summary?.upcomingMaturities ?? []).filter(
    (m) => new Date(m.matureAt).getTime() > nowMs,
  );
  const overdueMaturities = (summary?.upcomingMaturities ?? []).filter(
    (m) => new Date(m.matureAt).getTime() <= nowMs,
  );

  const aristotle = data?.aristotle;
  const currentProof =
    aristotle?.proofs.find((p) => p.lifecycleStatus === "CURRENT" && p.resolvedStatus === "PROVED") ??
    aristotle?.proofs[0] ??
    null;
  const refutationProof =
    aristotle?.proofs.find((p) => p.resolvedStatus === "REFUTED") ?? null;
  const attestation = aristotle?.attestation;
  const policyMode = aristotle?.policy?.mode ?? "ADVISORY";
  const provedCount = currentProof
    ? currentProof.properties.filter((p) => p.status === "PROVED").length
    : 0;
  const hashDisplay = !currentProof
    ? "NOT VERIFIED"
    : attestation?.matched
      ? "MATCH"
      : "MISMATCH";

  return (
    <TooltipProvider>
      <Toaster theme="dark" position="bottom-right" />
      <Card className="border-zinc-800 bg-zinc-950/70">
        <CardHeader className="border-b border-zinc-800/80 pb-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-orange-400">
                Harmonic Integration v2
              </p>
              <CardTitle className="text-base text-zinc-100">
                Dual-Rail Verification: Behavioral Evidence &amp; Formal Proof
              </CardTitle>
              <CardDescription className="text-xs text-zinc-400">
                Harmonic Agent records pre-action expectations &amp; outcomes. Harmonic Aristotle formally proves P1–P5 runtime kernels.
              </CardDescription>
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm">
                  Actions
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {!isRegistered && (
                  <DropdownMenuItem onClick={() => void runAction("register", { name: agentName }, "Registered on Harmonic")}>
                    Register on Harmonic
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onClick={() => void runAction("reconcile")}>
                  Reconcile Harmonic Grades
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => void runAction("aristotleVerify", {}, "Aristotle verification queued")}>
                  Queue Aristotle Verification
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => void runAction("aristotleInvalidate", {}, "Proof marked STALE")}>
                  Mark Current Proof Stale
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </CardHeader>

        <CardContent className="pt-4">
          <Tabs defaultValue="aristotle" className="space-y-4">
            <TabsList>
              <TabsTrigger value="aristotle" id="aristotle">
                Aristotle Verified Runtime
              </TabsTrigger>
              <TabsTrigger value="harmonic" id="harmonic">
                Harmonic Outcome Grading
              </TabsTrigger>
            </TabsList>

            {/* SECTION B: ARISTOTLE VERIFIED RUNTIME */}
            <TabsContent value="aristotle" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={badgeVariant(currentProof?.resolvedStatus ?? "NONE")}>
                    {currentProof ? `${provedCount}/5 ${currentProof.resolvedStatus}` : "NOT VERIFIED"}
                  </Badge>
                  <Badge variant={badgeVariant(currentProof?.lifecycleStatus ?? "NONE")}>
                    {currentProof ? currentProof.lifecycleStatus : "NO PROOF"}
                  </Badge>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Badge variant={badgeVariant(hashDisplay)}>
                        Runtime Hash: {hashDisplay}
                      </Badge>
                    </TooltipTrigger>
                    <TooltipContent>
                      <p className="max-w-xs text-xs">
                        {attestation?.compiledArtifactPresent
                          ? `Compiled WASM attested (${attestation.executableArtifactSha256?.slice(0, 18)}...)`
                          : "Source bundle hashed; WASM artifact not loaded"}
                      </p>
                    </TooltipContent>
                  </Tooltip>
                  <Badge variant={policyMode === "STRICT" ? "default" : "secondary"}>
                    Policy: {policyMode}
                  </Badge>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Select
                    value={policyMode}
                    disabled={busy !== null}
                    onValueChange={(val) =>
                      void runAction("aristotleUpdatePolicy", { mode: val }, `Policy updated to ${val}`)
                    }
                  >
                    <SelectTrigger className="w-[165px]">
                      <SelectValue placeholder="Policy Mode" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="OFF">Policy: OFF</SelectItem>
                      <SelectItem value="ADVISORY">Policy: ADVISORY</SelectItem>
                      <SelectItem value="STRICT">Policy: STRICT</SelectItem>
                    </SelectContent>
                  </Select>
                  {currentProof?.providerUrl && (
                    <Button variant="outline" size="sm" asChild>
                      <a href={currentProof.providerUrl} target="_blank" rel="noreferrer">
                        Official Aristotle Evidence →
                      </a>
                    </Button>
                  )}
                </div>
              </div>

              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Property</TableHead>
                    <TableHead>Boundary</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Details</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {["P1", "P2", "P3", "P4", "P5"].map((pid) => {
                    const prop = currentProof?.properties.find((p) => p.propertyId === pid);
                    const status = prop?.status ?? "UNVERIFIED";
                    return (
                      <TableRow key={pid}>
                        <TableCell className="font-mono font-semibold">{pid}</TableCell>
                        <TableCell>{PROPERTY_META[pid]?.title}</TableCell>
                        <TableCell>
                          <Badge variant={badgeVariant(status)}>{status}</Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          {prop ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setSelectedProp(prop)}
                            >
                              Inspect
                            </Button>
                          ) : (
                            <span className="text-xs text-zinc-500">—</span>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>

              {refutationProof && (
                <Card className="border-amber-500/30 bg-amber-950/10">
                  <CardHeader className="py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <CardTitle className="text-sm text-amber-300">
                          Mandatory V3 Negative Verification Test (Isolated Fixture)
                        </CardTitle>
                        <CardDescription className="text-xs text-zinc-400">
                          Intentionally broken staging breaker fixture confirmed REFUTED with counterexample; kept separate from CURRENT runtime proofs.
                        </CardDescription>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant="destructive">REFUTED</Badge>
                        {refutationProof.providerUrl && (
                          <Button variant="outline" size="sm" asChild>
                            <a href={refutationProof.providerUrl} target="_blank" rel="noreferrer">
                              Refutation Evidence →
                            </a>
                          </Button>
                        )}
                      </div>
                    </div>
                  </CardHeader>
                </Card>
              )}
            </TabsContent>

            {/* SECTION A: HARMONIC OUTCOME GRADING */}
            <TabsContent value="harmonic" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={isRegistered ? "default" : "secondary"}>
                    {isRegistered ? "REGISTERED" : binding?.registrationStatus ?? "UNREGISTERED"}
                  </Badge>
                  {binding?.harmonicRegistryId && (
                    <span className="font-mono text-xs text-zinc-400">
                      {binding.harmonicRegistryId}
                      {binding.harmonicIdentity ? ` (${binding.harmonicIdentity})` : ""}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy !== null}
                    onClick={() => void runAction("reconcile")}
                  >
                    {busy === "reconcile" ? "Reconciling..." : "Reconcile Grades"}
                  </Button>
                  {summary?.agentUrl && (
                    <Button variant="outline" size="sm" asChild>
                      <a href={summary.agentUrl} target="_blank" rel="noreferrer">
                        Registry Profile →
                      </a>
                    </Button>
                  )}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Card className="border-zinc-800 bg-zinc-900/40">
                  <CardHeader className="p-3 pb-1">
                    <CardDescription className="text-[11px] uppercase">Filings &amp; Graded</CardDescription>
                    <CardTitle className="text-lg">
                      {summary?.totalFiled ?? 0} filed · {summary?.totalGraded ?? 0} graded
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-3 pt-0 text-xs text-zinc-400">
                    {summary?.pendingCount ?? 0} pending
                  </CardContent>
                </Card>

                <Card className="border-zinc-800 bg-zinc-900/40">
                  <CardHeader className="p-3 pb-1">
                    <CardDescription className="text-[11px] uppercase">Accuracy (Separate from Rank)</CardDescription>
                    <CardTitle className="text-lg">
                      {summary?.accuracyPct !== null && summary?.accuracyPct !== undefined
                        ? `${summary.accuracyPct}%`
                        : "n/a"}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-3 pt-0 text-xs text-zinc-400">
                    {summary?.correctCount ?? 0} correct · {summary?.incorrectCount ?? 0} incorrect
                  </CardContent>
                </Card>

                <Card className="border-zinc-800 bg-zinc-900/40 sm:col-span-2">
                  <CardHeader className="p-3 pb-1">
                    <CardDescription className="text-[11px] uppercase">
                      Ranking Progress ({summary?.totalGraded ?? 0} / {summary?.rankingThreshold ?? 30} Graded)
                    </CardDescription>
                    <CardTitle className="text-sm">
                      {summary?.rankingEligible
                        ? "Rank-eligible on Harmonic Registry"
                        : `${summary?.remainingToRankThreshold ?? 30} more graded filings needed for ranking`}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-3 pt-1">
                    <Progress
                      value={Math.min(
                        100,
                        ((summary?.totalGraded ?? 0) / (summary?.rankingThreshold ?? 30)) * 100,
                      )}
                    />
                  </CardContent>
                </Card>
              </div>

              {overdueMaturities.length > 0 && (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                  <strong>Overdue Outcomes Awaiting Reconciliation ({overdueMaturities.length}):</strong>{" "}
                  {overdueMaturities.map((m) => `${m.subject} (${m.harmonicReference})`).join(", ")}
                </div>
              )}

              {upcomingMaturities.length > 0 && (
                <div className="rounded-lg border border-zinc-800 bg-zinc-900/40 p-3 text-xs">
                  <div className="mb-1.5 font-medium text-zinc-200">
                    Upcoming Maturities ({upcomingMaturities.length})
                  </div>
                  <div className="space-y-1">
                    {upcomingMaturities.map((m) => (
                      <div key={m.decisionId} className="flex flex-wrap items-center justify-between gap-2 text-zinc-300">
                        <span className="font-mono">
                          {m.subject} · {m.direction.toUpperCase()} · {m.horizon} · {m.harmonicReference}
                        </span>
                        <span className="text-zinc-400">
                          Matures {new Date(m.matureAt).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Asset</TableHead>
                    <TableHead>Prediction</TableHead>
                    <TableHead>Horizon</TableHead>
                    <TableHead>Outcome</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Official Evidence</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(data?.expectations ?? []).length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center text-xs text-zinc-500">
                        No Harmonic filings recorded for this agent yet.
                      </TableCell>
                    </TableRow>
                  ) : (
                    (data?.expectations ?? []).map((exp) => {
                      const grade = gradeByDecision.get(exp.decisionId);
                      const outcome = grade?.expectationOutcome ?? "PENDING";
                      const filingUrl = exp.harmonicReference
                        ? `https://harmonicagent.solutions/api/registry/filings/${exp.harmonicReference}`
                        : exp.externalUrl;
                      return (
                        <TableRow key={exp.id}>
                          <TableCell>
                            <div className="flex items-center gap-2 font-medium">
                              <AssetLogo symbol={exp.underlying} size={18} />
                              <span>{exp.underlying}</span>
                            </div>
                          </TableCell>
                          <TableCell className="font-mono uppercase">{exp.direction}</TableCell>
                          <TableCell className="font-mono">{exp.horizon}</TableCell>
                          <TableCell>
                            <Badge variant={badgeVariant(outcome)}>{outcome}</Badge>
                          </TableCell>
                          <TableCell className="font-mono text-xs text-zinc-400">{exp.status}</TableCell>
                          <TableCell className="text-right">
                            {filingUrl ? (
                              <a
                                href={filingUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="font-mono text-xs text-orange-400 hover:underline"
                              >
                                {exp.harmonicReference ?? "Inspect"} →
                              </a>
                            ) : (
                              <span className="text-xs text-zinc-500">—</span>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      {/* Property Inspect Dialog */}
      <Dialog open={selectedProp !== null} onOpenChange={(open) => !open && setSelectedProp(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {selectedProp?.propertyId} — {selectedProp ? PROPERTY_META[selectedProp.propertyId]?.title : ""}
            </DialogTitle>
            <DialogDescription>
              Kernel: {selectedProp ? PROPERTY_META[selectedProp.propertyId]?.kernel : ""}
            </DialogDescription>
          </DialogHeader>
          {selectedProp && (
            <div className="space-y-3 text-xs">
              <div className="flex items-center gap-2">
                <Badge variant={badgeVariant(selectedProp.status)}>{selectedProp.status}</Badge>
                <span className="text-zinc-400">Externally proved on native Rust crate; WASM attested at runtime</span>
              </div>
              {selectedProp.summary && <p className="text-zinc-200">{selectedProp.summary}</p>}
              {selectedProp.assumptions.length > 0 && (
                <div>
                  <div className="font-semibold uppercase text-zinc-400">Assumptions</div>
                  <ul className="mt-1 list-disc pl-4 text-zinc-300">
                    {selectedProp.assumptions.map((a) => (
                      <li key={a}>{a}</li>
                    ))}
                  </ul>
                </div>
              )}
              {selectedProp.evidenceRefs[0] && (
                <Button variant="outline" size="sm" asChild>
                  <a href={selectedProp.evidenceRefs[0]} target="_blank" rel="noreferrer">
                    Open Official Aristotle Evidence →
                  </a>
                </Button>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </TooltipProvider>
  );
}
