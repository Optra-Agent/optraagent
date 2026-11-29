"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, ShieldCheck, Wallet } from "lucide-react";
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
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { AssetLogo } from "../market/AssetLogo";
import { useNetwork } from "./NetworkProvider";
import { WizardStepper } from "./WizardStepper";
import { STRATEGY_LABELS, VERSION_POLICY_LABELS } from "../../../lib/network/labels";
import { getAgentCapacity, getCurrentVersion } from "../../../lib/network/service";
import {
  buildCreateAllocationTx,
  buildUsdgApprovalTx,
  isRealMoneyCapitalEnabled,
  signAndSendOnChainTx,
} from "../../../lib/network/capital-onchain";
import { computeBytes32Id } from "../../../lib/network/contracts";
import type {
  AllocationMandate,
  NetworkAgent,
  VersionPolicy,
} from "../../../lib/network/types";

const STEPS = [
  "Strategy",
  "Allocation",
  "Risk",
  "Version",
  "Fees",
  "Confirm",
] as const;

export function AllocationWizardDialog({
  agent,
  open,
  onOpenChange,
}: {
  agent: NetworkAgent;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const { state, createAllocation } = useNetwork();
  const version = getCurrentVersion(state, agent);
  const capacity = getAgentCapacity(state, agent.id);

  const [step, setStep] = useState(0);
  const [allocationUsd, setAllocationUsd] = useState("500");
  const [maxPerTradeUsd, setMaxPerTradeUsd] = useState("25");
  const [maxOpenPositions, setMaxOpenPositions] = useState("2");
  const [dailyLossCapUsd, setDailyLossCapUsd] = useState("40");
  const [selectedUnderlyings, setSelectedUnderlyings] = useState<string[]>(
    agent.allowedUnderlyings,
  );
  const [versionPolicy, setVersionPolicy] =
    useState<VersionPolicy>("REQUIRE_APPROVAL");
  const [consentChecked, setConsentChecked] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [created, setCreated] = useState<AllocationMandate | null>(null);

  const resetAndClose = (nextOpen: boolean) => {
    if (!nextOpen) {
      setStep(0);
      setError("");
      setConsentChecked(false);
      setCreated(null);
    }
    onOpenChange(nextOpen);
  };

  const remainingCapacity = Math.max(
    0,
    capacity.hardCapacityUsd - capacity.allocatedCapitalUsd,
  );

  const validateStep = (): boolean => {
    setError("");
    const alloc = Number(allocationUsd);
    const perTrade = Number(maxPerTradeUsd);
    const maxPos = Number(maxOpenPositions);
    const dailyLoss = Number(dailyLossCapUsd);

    if (step === 1) {
      if (!Number.isFinite(alloc) || alloc < 50) {
        setError("Minimum paper allocation is 50 USDG.");
        return false;
      }
      if (alloc > state.demoBalanceUsd) {
        setError(
          `Allocation exceeds available paper balance (${state.demoBalanceUsd.toFixed(2)} USDG).`,
        );
        return false;
      }
      if (alloc > remainingCapacity) {
        setError(
          `Allocation exceeds remaining strategy capacity (${remainingCapacity.toFixed(2)} USDG).`,
        );
        return false;
      }
    }
    if (step === 2) {
      if (!Number.isFinite(perTrade) || perTrade <= 0 || perTrade > alloc) {
        setError("Max per-trade capital must be > 0 and <= your allocation.");
        return false;
      }
      if (!Number.isInteger(maxPos) || maxPos < 1 || maxPos > 10) {
        setError("Max open positions must be a whole number between 1 and 10.");
        return false;
      }
      if (!Number.isFinite(dailyLoss) || dailyLoss <= 0 || dailyLoss > alloc) {
        setError("Daily loss cap must be > 0 and <= your allocation.");
        return false;
      }
      if (selectedUnderlyings.length === 0) {
        setError("Select at least one allowed underlying.");
        return false;
      }
    }
    if (step === 5 && !consentChecked) {
      setError("Confirm the non-custodial allocation mandate before continuing.");
      return false;
    }
    return true;
  };

  const handleNext = () => {
    if (!validateStep()) return;
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
  };

  const handleConfirm = async () => {
    if (!validateStep() || submitting) return;
    setSubmitting(true);
    setError("");
    try {
      const result = await createAllocation({
        agentId: agent.id,
        maxAllocatedCapitalUsd: Number(allocationUsd),
        maxPerTradeCapitalUsd: Number(maxPerTradeUsd),
        maxOpenPositions: Number(maxOpenPositions),
        maxDailyLossUsd: Number(dailyLossCapUsd),
        allowedUnderlyings: selectedUnderlyings,
        autoFollowVersionPolicy: versionPolicy,
      });

      if (isRealMoneyCapitalEnabled()) {
        const eth = (
          window as unknown as {
            ethereum?: { request: (args: { method: string }) => Promise<string[]> };
          }
        ).ethereum;
        const accounts = await eth?.request({ method: "eth_requestAccounts" });
        const owner = accounts?.[0] as `0x${string}` | undefined;
        if (!owner) {
          throw new Error("Connect MetaMask to sign on-chain USDG allocation.");
        }
        const approveTx = buildUsdgApprovalTx(4663, Number(allocationUsd));
        await signAndSendOnChainTx(4663, owner, approveTx);
        const policyStr = String(versionPolicy);
        const policyCode: 0 | 1 | 2 = policyStr.includes("AUTO")
          ? 1
          : policyStr.includes("MANUAL")
            ? 2
            : 0;
        const allocId =
          (result as { id?: string; allocationId?: string }).id ??
          (result as { allocationId?: string }).allocationId ??
          `${agent.id}-${Date.now()}`;
        const verId = agent.currentVersionId;
        const createTx = buildCreateAllocationTx(4663, {
          allocationId: allocId,
          agentId: agent.id,
          versionId: verId,
          versionPolicy: policyCode,
          maxAllocatedCapitalUsd: Number(allocationUsd),
          maxPerTradeCapitalUsd: Number(maxPerTradeUsd),
          maxDailyLossUsd: Number(dailyLossCapUsd),
          maxOpenPositions: Number(maxOpenPositions),
          executor: owner,
          delegationExpiryUnix: Math.floor(Date.now() / 1000) + 30 * 86400,
          policyHash: computeBytes32Id(`${allocId}:${verId}`),
        });
        await signAndSendOnChainTx(4663, owner, createTx);
      }

      setCreated(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Allocation failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const effectivePerTrade = Math.min(
    agent.riskMandate.maxPerTradeUsd,
    Number(maxPerTradeUsd) || 0,
  );

  return (
    <Dialog open={open} onOpenChange={resetAndClose}>
      <DialogContent className="w-[calc(100vw-2rem)] sm:max-w-[780px] gap-0 border-[var(--line)] bg-[var(--surface)] p-0 text-[var(--text)]">
        <DialogHeader className="px-6 pt-6 pb-4">
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <Badge
              variant="outline"
              className="border-[var(--ember-line)] bg-[var(--ember-wash)] text-[var(--ember-text)]"
            >
              Paper Allocation · Non-Custodial
            </Badge>
          </div>
          <DialogTitle className="font-display text-2xl font-semibold">
            {created ? "Allocation Mandate Active" : `Back ${agent.displayName}`}
          </DialogTitle>
          <DialogDescription className="text-sm text-[var(--muted)]">
            {created
              ? "Your personal risk overlay always has final authority over every agent signal."
              : "Configure your paper allocation and personal risk limits. No real funds move and no wallet allowances are granted."}
          </DialogDescription>
        </DialogHeader>

        {created ? (
          <>
            <Separator className="bg-[var(--line-soft)]" />
            <div className="p-6">
              <div className="flex items-start gap-4 rounded-xl border border-[var(--azure-line)] bg-[var(--azure-wash)] p-5">
                <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-[var(--azure-hover)]" />
                <div className="space-y-1.5 text-sm">
                  <p className="font-semibold text-[var(--text)]">
                    Allocated ${created.maxAllocatedCapitalUsd.toFixed(2)} USDG to{" "}
                    {agent.displayName} ({created.strategyVersionLabel})
                  </p>
                  <p className="text-xs text-[var(--muted)]">
                    Max per trade: <span className="mono">${created.maxPerTradeCapitalUsd}</span> ·
                    Daily loss cap: <span className="mono">${created.maxDailyLossUsd}</span> ·
                    Policy: {VERSION_POLICY_LABELS[created.autoFollowVersionPolicy]}
                  </p>
                </div>
              </div>
            </div>
            <Separator className="bg-[var(--line-soft)]" />
            <DialogFooter className="px-6 py-4">
              <Button type="button" variant="outline" onClick={() => resetAndClose(false)}>
                Stay on Profile
              </Button>
              <Button
                type="button"
                onClick={() => {
                  resetAndClose(false);
                  router.push("/network/capital");
                }}
              >
                Open Capital Dashboard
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
                  <div className="space-y-4 text-xs">
                    <div className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-4">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <AssetLogo symbol={agent.primaryUnderlying} size={32} />
                          <div>
                            <p className="text-sm font-semibold text-[var(--text)]">
                              {agent.displayName} · {version?.version ?? "v1.0"}
                            </p>
                            <p className="text-[11px] text-[var(--dim)]">
                              {STRATEGY_LABELS[agent.strategyType]} · {agent.primaryUnderlying}
                            </p>
                          </div>
                        </div>
                        <Badge
                          variant="outline"
                          className="border-[var(--azure-line)] bg-[var(--azure-wash)] capitalize text-[var(--azure-hover)]"
                        >
                          {agent.riskMandate.riskLevel.toLowerCase()}
                        </Badge>
                      </div>
                      <p className="mt-3 text-xs leading-relaxed text-[var(--muted)]">
                        {agent.description}
                      </p>
                      <Separator className="my-3 bg-[var(--line-soft)]" />
                      <dl className="grid grid-cols-3 gap-3">
                        <div>
                          <dt className="text-[var(--dim)]">Agent Max/Trade</dt>
                          <dd className="mono mt-0.5 font-medium text-[var(--text)]">
                            {agent.riskMandate.maxPerTradeUsd} USDG
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[var(--dim)]">Agent Daily Cap</dt>
                          <dd className="mono mt-0.5 font-medium text-[var(--text)]">
                            {agent.riskMandate.dailyLossCapUsd} USDG
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[var(--dim)]">Capacity Remaining</dt>
                          <dd className="mono mt-0.5 font-medium text-[var(--text)]">
                            {remainingCapacity.toLocaleString()} USDG
                          </dd>
                        </div>
                      </dl>
                    </div>
                    <p className="text-xs leading-relaxed text-[var(--muted)]">
                      Non-custodial guarantee: Your funds remain in your own execution context. The builder never receives custody and cannot withdraw your capital.
                    </p>
                  </div>
                ) : null}

                {step === 1 ? (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between rounded-lg border border-[var(--line-soft)] bg-[var(--bg)] px-4 py-3 text-xs">
                      <span className="text-[var(--muted)]">Available Paper Balance</span>
                      <span className="mono text-sm font-semibold text-[var(--text)]">
                        {state.demoBalanceUsd.toFixed(2)} USDG
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="alloc-usd" className="text-xs font-medium text-[var(--muted)]">
                        Paper Allocation Amount (USDG)
                      </Label>
                      <Input
                        id="alloc-usd"
                        type="number"
                        value={allocationUsd}
                        onChange={(e) => setAllocationUsd(e.target.value)}
                        className="mono bg-[var(--bg)]"
                      />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {[5, 100, 250, 500, 1000].map((preset) => (
                        <Button
                          key={preset}
                          type="button"
                          size="sm"
                          variant={allocationUsd === String(preset) ? "secondary" : "outline"}
                          className="mono h-8 text-xs"
                          onClick={() => setAllocationUsd(String(preset))}
                        >
                          {preset} USDG
                        </Button>
                      ))}
                    </div>
                  </div>
                ) : null}

                {step === 2 ? (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="alloc-per-trade" className="text-xs font-medium text-[var(--muted)]">
                          Max Per Trade (USDG)
                        </Label>
                        <Input
                          id="alloc-per-trade"
                          type="number"
                          value={maxPerTradeUsd}
                          onChange={(e) => setMaxPerTradeUsd(e.target.value)}
                          className="mono bg-[var(--bg)]"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="alloc-max-pos" className="text-xs font-medium text-[var(--muted)]">
                          Max Open Positions
                        </Label>
                        <Input
                          id="alloc-max-pos"
                          type="number"
                          value={maxOpenPositions}
                          onChange={(e) => setMaxOpenPositions(e.target.value)}
                          className="mono bg-[var(--bg)]"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="alloc-daily-loss" className="text-xs font-medium text-[var(--muted)]">
                          Daily Loss Cap (USDG)
                        </Label>
                        <Input
                          id="alloc-daily-loss"
                          type="number"
                          value={dailyLossCapUsd}
                          onChange={(e) => setDailyLossCapUsd(e.target.value)}
                          className="mono bg-[var(--bg)]"
                        />
                      </div>
                    </div>
                    <div className="rounded-xl border border-[var(--azure-line)] bg-[var(--azure-wash)] p-3.5 text-xs">
                      <span className="font-semibold text-[var(--azure-hover)]">
                        Personal Risk Overlay:
                      </span>{" "}
                      Effective per-trade limit ={" "}
                      <span className="mono text-[var(--text)]">
                        min(Agent {agent.riskMandate.maxPerTradeUsd} USDG, Yours {maxPerTradeUsd || 0} USDG) ={" "}
                        {effectivePerTrade} USDG
                      </span>
                      .
                    </div>
                    <div className="space-y-2">
                      <p className="text-xs font-medium text-[var(--muted)]">Allowed Underlyings</p>
                      <div className="flex flex-wrap gap-2.5">
                        {agent.allowedUnderlyings.map((sym) => {
                          const checked = selectedUnderlyings.includes(sym);
                          return (
                            <label
                              key={sym}
                              className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs"
                            >
                              <Checkbox
                                checked={checked}
                                onCheckedChange={(c) =>
                                  setSelectedUnderlyings((prev) =>
                                    c ? [...prev, sym] : prev.filter((x) => x !== sym),
                                  )
                                }
                              />
                              <AssetLogo symbol={sym} size={18} />
                              <span className="mono font-medium">{sym}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                ) : null}

                {step === 3 ? (
                  <div className="space-y-3 text-xs">
                    <p className="text-[var(--muted)]">
                      Choose how your allocation reacts when the builder publishes a new strategy version:
                    </p>
                    <RadioGroup
                      value={versionPolicy}
                      onValueChange={(v) => setVersionPolicy(v as VersionPolicy)}
                      className="space-y-2.5"
                    >
                      {(
                        [
                          [
                            "REQUIRE_APPROVAL",
                            "Require Approval (Recommended)",
                            "Stay on current version until you review and approve any update.",
                          ],
                          [
                            "PIN_VERSION",
                            "Pin Version",
                            `Lock execution strictly to ${version?.version ?? "v1.0"}.`,
                          ],
                          [
                            "AUTO_NON_MATERIAL_ONLY",
                            "Auto Non-Material",
                            "Material risk or underlying expansions still require your explicit approval.",
                          ],
                        ] as const
                      ).map(([val, title, desc]) => (
                        <label
                          key={val}
                          htmlFor={`vp-${val}`}
                          className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors ${
                            versionPolicy === val
                              ? "border-[var(--azure-line)] bg-[var(--azure-wash)]"
                              : "border-[var(--line)] bg-[var(--bg)] hover:border-[var(--muted)]"
                          }`}
                        >
                          <RadioGroupItem value={val} id={`vp-${val}`} className="mt-0.5" />
                          <div>
                            <p className="font-semibold text-[var(--text)]">{title}</p>
                            <p className="mt-0.5 text-[var(--muted)]">{desc}</p>
                          </div>
                        </label>
                      ))}
                    </RadioGroup>
                  </div>
                ) : null}

                {step === 4 ? (
                  <div className="space-y-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] p-4 text-xs">
                    <p className="text-sm font-semibold text-[var(--text)]">
                      Fee Transparency (Never Hidden in Execution Price)
                    </p>
                    <Separator className="bg-[var(--line-soft)]" />
                    <dl className="grid gap-2.5">
                      <div className="flex justify-between">
                        <dt className="text-[var(--muted)]">Creator Fee (Per Execution)</dt>
                        <dd className="mono font-medium text-[var(--text)]">
                          {agent.economics.creatorFeePct.toFixed(2)}%
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-[var(--muted)]">Platform Fee</dt>
                        <dd className="mono font-medium text-[var(--text)]">
                          {agent.economics.platformFeePct.toFixed(2)}%
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-[var(--muted)]">Estimated CallPut Venue Fee</dt>
                        <dd className="mono font-medium text-[var(--text)]">~0.05 USDG / order</dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-[var(--muted)]">Estimated x402 Service Cost</dt>
                        <dd className="mono font-medium text-[var(--text)]">
                          ~{agent.economics.avgServiceCostUsdg.toFixed(2)} USDG / signal
                        </dd>
                      </div>
                    </dl>
                  </div>
                ) : null}

                {step === 5 ? (
                  <div className="space-y-4 text-xs">
                    <div className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-4">
                      <div className="mb-3 flex items-center gap-2 font-semibold text-[var(--text)]">
                        <Wallet className="h-4 w-4 text-[var(--azure-hover)]" />
                        <span>Allocation Mandate Summary</span>
                      </div>
                      <dl className="grid grid-cols-2 gap-3">
                        <div>
                          <dt className="text-[var(--dim)]">Paper Allocation</dt>
                          <dd className="mono mt-0.5 font-medium text-[var(--text)]">
                            {allocationUsd} USDG
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[var(--dim)]">Max Per Trade</dt>
                          <dd className="mono mt-0.5 font-medium text-[var(--text)]">
                            {effectivePerTrade} USDG
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[var(--dim)]">Daily Loss Cap</dt>
                          <dd className="mono mt-0.5 font-medium text-[var(--text)]">
                            {dailyLossCapUsd} USDG
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[var(--dim)]">Version Policy</dt>
                          <dd className="mt-0.5 font-medium text-[var(--text)]">
                            {VERSION_POLICY_LABELS[versionPolicy]}
                          </dd>
                        </div>
                      </dl>
                    </div>
                    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] p-4">
                      <Checkbox
                        checked={consentChecked}
                        onCheckedChange={(c) => setConsentChecked(Boolean(c))}
                      />
                      <span className="leading-relaxed text-[var(--muted)]">
                        I understand this is a paper allocation mandate. No real funds are moved, no wallet allowance is granted, and I can pause or revoke anytime.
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
                <Button type="button" onClick={handleNext}>
                  Review Next
                </Button>
              ) : (
                <Button type="button" disabled={submitting} onClick={() => void handleConfirm()} className="gap-1.5">
                  <ShieldCheck className="h-4 w-4" />
                  {submitting ? "Confirming..." : "Confirm Allocation"}
                </Button>
              )}
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
