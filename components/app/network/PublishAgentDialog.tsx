"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Lock, ShieldCheck, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { AssetLogo } from "../market/AssetLogo";
import { useNetwork } from "./NetworkProvider";
import { WizardStepper } from "./WizardStepper";
import { STRATEGY_LABELS } from "../../../lib/network/labels";
import type { DraftAgentCandidate, NetworkAgent } from "../../../lib/network/types";

const STEPS = [
  "Agent",
  "Profile",
  "Visibility",
  "Strategy",
  "Review",
  "Publish",
] as const;

export function PublishAgentDialog({
  open,
  onOpenChange,
  onPublished,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPublished?: (agent: NetworkAgent) => void;
}) {
  const router = useRouter();
  const { state, publishAgent } = useNetwork();
  const candidates = state.draftCandidates;

  const [step, setStep] = useState(0);
  const [selectedId, setSelectedId] = useState<string>(candidates[0]?.id ?? "");
  const selectedCandidate: DraftAgentCandidate | undefined =
    candidates.find((c) => c.id === selectedId) ?? candidates[0];

  const [displayName, setDisplayName] = useState(selectedCandidate?.displayName ?? "");
  const [description, setDescription] = useState(selectedCandidate?.description ?? "");
  const [disclosure, setDisclosure] = useState(
    "Paper & simulation track record. Past modeled performance does not guarantee future results.",
  );
  const [publicFields, setPublicFields] = useState<NetworkAgent["publicFields"]>({
    showPerformance: true,
    showRiskMandate: true,
    showEconomics: true,
    showVerification: true,
    showActivity: true,
  });
  const [maxPerTradeUsd, setMaxPerTradeUsd] = useState("350");
  const [dailyLossCapUsd, setDailyLossCapUsd] = useState("250");
  const [creatorFeePct, setCreatorFeePct] = useState("0.25");
  const [consentChecked, setConsentChecked] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [publishedAgent, setPublishedAgent] = useState<NetworkAgent | null>(null);

  const handleSelectCandidate = (candidate: DraftAgentCandidate) => {
    setSelectedId(candidate.id);
    setDisplayName(candidate.displayName);
    setDescription(candidate.description);
    setError("");
  };

  const resetAndClose = (nextOpen: boolean) => {
    if (!nextOpen) {
      setStep(0);
      setConsentChecked(false);
      setError("");
      setPublishedAgent(null);
    }
    onOpenChange(nextOpen);
  };

  const validateCurrentStep = (): boolean => {
    setError("");
    if (step === 0) {
      if (!selectedCandidate) {
        setError("No eligible private draft agents are available to publish.");
        return false;
      }
      if (!displayName) {
        setDisplayName(selectedCandidate.displayName);
        setDescription(selectedCandidate.description);
      }
    }
    if (step === 1) {
      if (displayName.trim().length < 3) {
        setError("Agent display name must be at least 3 characters.");
        return false;
      }
      if (description.trim().length < 15) {
        setError("Provide a clear strategy summary (at least 15 characters).");
        return false;
      }
    }
    if (step === 3) {
      const perTrade = Number(maxPerTradeUsd);
      const dailyLoss = Number(dailyLossCapUsd);
      const fee = Number(creatorFeePct);
      if (!Number.isFinite(perTrade) || perTrade <= 0) {
        setError("Max per-trade capital must be greater than 0 USDG.");
        return false;
      }
      if (!Number.isFinite(dailyLoss) || dailyLoss <= 0) {
        setError("Daily loss cap must be greater than 0 USDG.");
        return false;
      }
      if (!Number.isFinite(fee) || fee < 0 || fee > 2) {
        setError("Creator fee must be between 0% and 2.00%.");
        return false;
      }
    }
    if (step === 5 && !consentChecked) {
      setError("Explicitly confirm publication before continuing.");
      return false;
    }
    return true;
  };

  const handleNext = () => {
    if (!validateCurrentStep()) return;
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
  };

  const handleConfirmPublish = async () => {
    if (!validateCurrentStep() || !selectedCandidate || submitting) return;
    setSubmitting(true);
    setError("");
    try {
      const created = await publishAgent({
        candidate: selectedCandidate,
        displayName: displayName.trim(),
        description: description.trim(),
        disclosure: disclosure.trim(),
        publicFields,
        maxPerTradeUsd: Number(maxPerTradeUsd),
        dailyLossCapUsd: Number(dailyLossCapUsd),
        creatorFeePct: Number(creatorFeePct),
      });
      setPublishedAgent(created);
      onPublished?.(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Publication failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={resetAndClose}>
      <DialogContent className="w-[calc(100vw-2rem)] sm:max-w-[780px] gap-0 border-[var(--line)] bg-[var(--surface)] p-0 text-[var(--text)]">
        <DialogHeader className="px-6 pt-6 pb-4">
          <div className="mb-1 flex items-center gap-2">
            <Badge
              variant="outline"
              className="border-[var(--azure-line)] bg-[var(--azure-wash)] text-[var(--azure-hover)]"
            >
              The Listing · Publish Agent
            </Badge>
          </div>
          <DialogTitle className="font-display text-2xl font-semibold">
            {publishedAgent ? "Agent Published to OPTRA Network" : "Publish Agent to OPTRA Network"}
          </DialogTitle>
          <DialogDescription className="text-sm text-[var(--muted)]">
            {publishedAgent
              ? "An immutable v1.0 strategy snapshot has been recorded."
              : "Private agents are never auto-published. Review disclosures, risk limits, and immutable version hashes."}
          </DialogDescription>
        </DialogHeader>

        {publishedAgent ? (
          <>
            <Separator className="bg-[var(--line-soft)]" />
            <div className="p-6">
              <div className="flex items-start gap-4 rounded-xl border border-[var(--azure-line)] bg-[var(--azure-wash)] p-5">
                <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-[var(--azure-hover)]" />
                <div className="space-y-1.5 text-sm">
                  <p className="font-semibold text-[var(--text)]">
                    {publishedAgent.displayName} is now listed as Experimental
                  </p>
                  <p className="text-xs text-[var(--muted)]">
                    Version <span className="mono">v1.0</span> · Reputation builds automatically from recorded executions.
                  </p>
                </div>
              </div>
            </div>
            <Separator className="bg-[var(--line-soft)]" />
            <DialogFooter className="px-6 py-4">
              <Button type="button" variant="outline" onClick={() => resetAndClose(false)}>
                Stay in Discovery
              </Button>
              <Button
                type="button"
                onClick={() => {
                  const slug = publishedAgent.slug;
                  resetAndClose(false);
                  router.push(`/network/agents/${slug}`);
                }}
              >
                Open Public Agent Profile
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <div className="px-6">
              <WizardStepper steps={STEPS} currentStep={step} />
            </div>

            <ScrollArea className="max-h-[54vh]">
              <div className="space-y-4 px-6 py-5">
                {step === 0 ? (
                  candidates.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[var(--line)] p-8 text-center text-sm text-[var(--muted)]">
                      All eligible Forge draft agents have already been published. Build a new custom strategy in Forge to list another agent.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <p className="text-xs text-[var(--muted)]">
                        Select a private custom agent to publish to OPTRA Network:
                      </p>
                      {candidates.map((cand) => {
                        const active = selectedCandidate?.id === cand.id;
                        return (
                          <button
                            key={cand.id}
                            type="button"
                            onClick={() => handleSelectCandidate(cand)}
                            className={`flex w-full items-start gap-4 rounded-xl border p-4 text-left transition-colors ${
                              active
                                ? "border-[var(--azure-line)] bg-[var(--azure-wash)]"
                                : "border-[var(--line)] bg-[var(--bg)] hover:border-[var(--muted)]"
                            }`}
                          >
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--surface)] p-1">
                              <AssetLogo symbol={cand.primaryUnderlying} size={32} />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-semibold text-[var(--text)]">
                                  {cand.displayName}
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <Badge variant="outline" className="mono text-[11px]">
                                    {cand.primaryUnderlying}
                                  </Badge>
                                  <Badge
                                    variant="outline"
                                    className="border-[var(--azure-line)] bg-[var(--azure-wash)] text-[11px] text-[var(--azure-hover)]"
                                  >
                                    {STRATEGY_LABELS[cand.strategyType]}
                                  </Badge>
                                </div>
                              </div>
                              <p className="mt-1.5 text-xs leading-relaxed text-[var(--muted)]">
                                {cand.description}
                              </p>
                              <p className="mt-2 text-[11px] text-[var(--dim)]">
                                {cand.sourceLabel} · {cand.paperExecutions} paper executions
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )
                ) : null}

                {step === 1 && selectedCandidate ? (
                  <div className="space-y-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="pub-name" className="text-xs font-medium text-[var(--muted)]">
                        Public Display Name
                      </Label>
                      <Input
                        id="pub-name"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        className="bg-[var(--bg)]"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="pub-desc" className="text-xs font-medium text-[var(--muted)]">
                        Strategy Description
                      </Label>
                      <Textarea
                        id="pub-desc"
                        rows={3}
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        className="bg-[var(--bg)]"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="pub-disc" className="text-xs font-medium text-[var(--muted)]">
                        Required Risk Disclosure
                      </Label>
                      <Textarea
                        id="pub-disc"
                        rows={2}
                        value={disclosure}
                        onChange={(e) => setDisclosure(e.target.value)}
                        className="bg-[var(--bg)]"
                      />
                    </div>
                  </div>
                ) : null}

                {step === 2 ? (
                  <div className="space-y-3">
                    <p className="text-xs text-[var(--muted)]">
                      Choose which public sections appear on the Network Agent Profile:
                    </p>
                    {(
                      [
                        ["showPerformance", "Performance & Sample Context", "Realized PnL, drawdown, and execution counts"],
                        ["showRiskMandate", "Risk Mandate & Boundaries", "Per-trade caps, open position limits, and circuit breakers"],
                        ["showEconomics", "x402 Budget & Creator Fee", "Service budget and transparent creator fee rate"],
                        ["showVerification", "Harmonic & Kernel Evidence", "Pre-action expectations and rule compliance"],
                        ["showActivity", "Projected Agent Activity", "Public runtime event stream"],
                      ] as const
                    ).map(([key, title, desc]) => (
                      <div
                        key={key}
                        className="flex items-center justify-between gap-4 rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3.5"
                      >
                        <div>
                          <Label htmlFor={`vis-${key}`} className="cursor-pointer text-sm font-medium text-[var(--text)]">
                            {title}
                          </Label>
                          <p className="text-xs text-[var(--dim)]">{desc}</p>
                        </div>
                        <Switch
                          id={`vis-${key}`}
                          checked={publicFields[key]}
                          onCheckedChange={(checked) =>
                            setPublicFields((prev) => ({ ...prev, [key]: checked }))
                          }
                        />
                      </div>
                    ))}
                  </div>
                ) : null}

                {step === 3 && selectedCandidate ? (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 gap-2 rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3.5 text-xs sm:grid-cols-3">
                      <div className="flex items-center gap-2 text-[var(--gain)]">
                        <ShieldCheck className="h-4 w-4 shrink-0" />
                        <span>Strategy Mandate Valid</span>
                      </div>
                      <div className="flex items-center gap-2 text-[var(--gain)]">
                        <ShieldCheck className="h-4 w-4 shrink-0" />
                        <span>Risk Mandate Valid</span>
                      </div>
                      <div className="flex items-center gap-2 text-[var(--gain)]">
                        <Lock className="h-4 w-4 shrink-0" />
                        <span>No Naked Shorts</span>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="pub-max-trade" className="text-xs font-medium text-[var(--muted)]">
                          Max Per-Trade (USDG)
                        </Label>
                        <Input
                          id="pub-max-trade"
                          type="number"
                          value={maxPerTradeUsd}
                          onChange={(e) => setMaxPerTradeUsd(e.target.value)}
                          className="mono bg-[var(--bg)]"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="pub-daily-loss" className="text-xs font-medium text-[var(--muted)]">
                          Daily Loss Cap (USDG)
                        </Label>
                        <Input
                          id="pub-daily-loss"
                          type="number"
                          value={dailyLossCapUsd}
                          onChange={(e) => setDailyLossCapUsd(e.target.value)}
                          className="mono bg-[var(--bg)]"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="pub-fee" className="text-xs font-medium text-[var(--muted)]">
                          Creator Fee (%)
                        </Label>
                        <Input
                          id="pub-fee"
                          type="number"
                          step="0.05"
                          value={creatorFeePct}
                          onChange={(e) => setCreatorFeePct(e.target.value)}
                          className="mono bg-[var(--bg)]"
                        />
                      </div>
                    </div>
                  </div>
                ) : null}

                {step === 4 && selectedCandidate ? (
                  <div className="space-y-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] p-4 text-xs">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <AssetLogo symbol={selectedCandidate.primaryUnderlying} size={24} />
                        <span className="text-sm font-semibold text-[var(--text)]">
                          {displayName} · v1.0 Snapshot
                        </span>
                      </div>
                      <Badge
                        variant="outline"
                        className="border-[var(--azure-line)] bg-[var(--azure-wash)] text-[var(--azure-hover)]"
                      >
                        Experimental
                      </Badge>
                    </div>
                    <Separator className="bg-[var(--line-soft)]" />
                    <dl className="grid gap-2.5">
                      <div>
                        <dt className="text-[var(--dim)]">Recipe Hash</dt>
                        <dd className="mono break-all text-[var(--text)]">{selectedCandidate.recipeHash}</dd>
                      </div>
                      <div>
                        <dt className="text-[var(--dim)]">Strategy Mandate Hash</dt>
                        <dd className="mono break-all text-[var(--text)]">
                          {selectedCandidate.strategyMandateHash}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[var(--dim)]">Risk Mandate Hash</dt>
                        <dd className="mono break-all text-[var(--text)]">
                          {selectedCandidate.riskMandateHash}
                        </dd>
                      </div>
                    </dl>
                  </div>
                ) : null}

                {step === 5 && selectedCandidate ? (
                  <div className="space-y-4">
                    <div className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-4 text-xs text-[var(--muted)]">
                      <p className="text-sm font-semibold text-[var(--text)]">
                        Publication Authorization
                      </p>
                      <p className="mt-1.5 leading-relaxed">
                        Publishing creates an immutable v1.0 record on OPTRA Network. Historical performance always remains tied to the exact strategy version that generated it.
                      </p>
                    </div>
                    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] p-4 text-xs">
                      <Checkbox
                        checked={consentChecked}
                        onCheckedChange={(checked) => setConsentChecked(Boolean(checked))}
                      />
                      <span className="leading-relaxed text-[var(--muted)]">
                        I explicitly authorize publishing{" "}
                        <strong className="text-[var(--text)]">{displayName}</strong> (v1.0) to OPTRA Network as an Experimental listing.
                      </span>
                    </label>
                  </div>
                ) : null}

                {error ? <p className="form-error">{error}</p> : null}
              </div>
            </ScrollArea>

            <Separator className="bg-[var(--line-soft)]" />
            <DialogFooter className="flex items-center justify-between px-6 py-4 sm:justify-between">
              <Button
                type="button"
                variant="outline"
                disabled={step === 0}
                onClick={() => {
                  setError("");
                  setStep((s) => Math.max(0, s - 1));
                }}
              >
                Back
              </Button>
              {step < STEPS.length - 1 ? (
                <Button
                  type="button"
                  disabled={candidates.length === 0}
                  onClick={handleNext}
                >
                  Continue
                </Button>
              ) : (
                <Button type="button" disabled={submitting} onClick={() => void handleConfirmPublish()} className="gap-1.5">
                  <Sparkles className="h-4 w-4" />
                  {submitting ? "Publishing..." : "Confirm Publication"}
                </Button>
              )}
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
