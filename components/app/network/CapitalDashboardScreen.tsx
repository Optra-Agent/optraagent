"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  Ban,
  CheckCircle2,
  Pause,
  Play,
  Plus,
  ShieldAlert,
  Wallet,
  Zap,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Chip, PageHeader, Panel, StateBlock } from "../ui";
import { AssetLogo } from "../market/AssetLogo";
import { AllocationWizardDialog } from "./AllocationWizardDialog";
import { AgentAvatar, NetworkSubnav } from "./NetworkChrome";
import { useNetwork } from "./NetworkProvider";
import { VERSION_POLICY_LABELS } from "../../../lib/network/labels";
import {
  fetchUsdgBalanceAndAllowance,
  getAllocationRegistryAddress,
  isRealMoneyCapitalEnabled,
} from "../../../lib/network/capital-onchain";

export function CapitalDashboardScreen() {
  const {
    state,
    pauseAllocation,
    resumeAllocation,
    revokeAllocation,
    withdrawAvailableCapital,
    approvePendingVersion,
    toggleEmergencyStop,
    simulateSignal,
  } = useNetwork();
  const [usdgStatus, setUsdgStatus] = useState<{ balanceUsd: string; allowanceUsd: string } | null>(
    null,
  );
  const realMoneyEnabled = isRealMoneyCapitalEnabled();
  const mainnetRegistry = getAllocationRegistryAddress(4663);

  useEffect(() => {
    const eth = (
      window as unknown as {
        ethereum?: { request: (args: { method: string }) => Promise<string[]> };
      }
    ).ethereum;
    if (!eth) return;
    let cancelled = false;
    eth
      .request({ method: "eth_accounts" })
      .then((accounts) => {
        const addr = accounts?.[0];
        if (!addr || !addr.startsWith("0x")) return null;
        return fetchUsdgBalanceAndAllowance(4663, addr as `0x${string}`);
      })
      .then((res) => {
        if (!cancelled && res) setUsdgStatus(res);
      })
      .catch(() => {
        if (!cancelled) setUsdgStatus(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const [wizardAgentId, setWizardAgentId] = useState<string>(
    state.agents[0]?.id ?? "",
  );
  const [wizardOpen, setWizardOpen] = useState(false);
  const [simSizes, setSimSizes] = useState<Record<string, string>>({});

  const activeAllocations = state.allocations.filter((a) => !a.revoked);
  const totalAllocated = activeAllocations.reduce(
    (sum, a) => sum + a.maxAllocatedCapitalUsd,
    0,
  );
  const totalAvailableInAllocs = activeAllocations.reduce(
    (sum, a) => sum + a.availableCapitalUsd,
    0,
  );
  const totalSimPnl = state.allocations.reduce(
    (sum, a) => sum + a.simulatedPnlUsd,
    0,
  );

  const selectedWizardAgent =
    state.agents.find((a) => a.id === wizardAgentId) ?? state.agents[0];

  return (
    <main className="page-container">
      <NetworkSubnav />
      <PageHeader
        eyebrow="CAPITAL · PAPER ALLOCATION"
        title="Capital Allocations"
        description="Manage non-custodial allocation mandates. Your personal risk limits always take priority over agent signals."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {state.emergencyStopActive ? (
              <Button
                type="button"
                variant="destructive"
                onClick={toggleEmergencyStop}
                className="gap-1.5 text-xs"
              >
                <ShieldAlert className="h-4 w-4" />
                Clear Emergency Stop
              </Button>
            ) : (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button type="button" variant="outline" className="gap-1.5 text-xs">
                    <ShieldAlert className="h-4 w-4" />
                    Emergency Stop All
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent className="border-[var(--line)] bg-[var(--surface)] text-[var(--text)]">
                  <AlertDialogHeader>
                    <AlertDialogTitle>Activate Emergency Stop?</AlertDialogTitle>
                    <AlertDialogDescription className="text-[var(--muted)]">
                      This immediately blocks all new copied executions across your active mandates. Existing positions remain under your control.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={toggleEmergencyStop}>
                      Activate Emergency Stop
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
            {selectedWizardAgent ? (
              <Button
                type="button"
                onClick={() => setWizardOpen(true)}
                className="gap-1.5 text-xs"
              >
                <Plus className="h-4 w-4" />
                New Allocation
              </Button>
            ) : null}
          </div>
        }
      />

      <dl className="metric-row">
        <div className="metric">
          <dt>Paper Allocated</dt>
          <dd className="mono">${totalAllocated.toFixed(2)}</dd>
        </div>
        <div className="metric">
          <dt>Available in Mandates</dt>
          <dd className="mono">${totalAvailableInAllocs.toFixed(2)}</dd>
        </div>
        <div className="metric">
          <dt>Paper Balance</dt>
          <dd className="mono">${state.demoBalanceUsd.toFixed(2)}</dd>
        </div>
        <div className="metric">
          <dt>Simulated PnL</dt>
          <dd className={`mono ${totalSimPnl >= 0 ? "pnl-gain" : "pnl-loss"}`}>
            {totalSimPnl >= 0 ? "+" : ""}${totalSimPnl.toFixed(2)}
          </dd>
        </div>
        <div className="metric">
          <dt>Active Mandates</dt>
          <dd className="mono">{activeAllocations.length}</dd>
        </div>
      </dl>

      {state.agents.length > 0 ? (
        <Panel className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs">
            <p className="font-semibold text-[var(--text)]">Back a Listed Agent</p>
            <p className="text-[var(--muted)]">
              {realMoneyEnabled
                ? "On-chain USDG pilot mode active."
                : "Paper allocation mode — no real funds move and no wallet allowances are granted."}
            </p>
            {usdgStatus ? (
              <p className="mono mt-1 text-[11px] text-[var(--muted)]">
                Wallet USDG: {Number(usdgStatus.balanceUsd).toFixed(2)} USDG · Allowance:{" "}
                {Number(usdgStatus.allowanceUsd).toFixed(2)} USDG
                {mainnetRegistry ? ` · Registry: ${mainnetRegistry.slice(0, 10)}…` : ""}
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={wizardAgentId} onValueChange={setWizardAgentId}>
              <SelectTrigger size="sm" aria-label="Select agent to allocate" className="w-[220px] bg-[var(--bg)] text-xs">
                <SelectValue placeholder="Choose agent" />
              </SelectTrigger>
              <SelectContent className="border-[var(--line)] bg-[var(--raised)]">
                {state.agents
                  .filter((a) => a.status !== "ARCHIVED")
                  .map((a) => (
                    <SelectItem key={a.id} value={a.id} className="text-xs">
                      <span className="inline-flex items-center gap-2">
                        <AssetLogo symbol={a.primaryUnderlying} size={16} />
                        <span>{a.displayName} ({a.primaryUnderlying})</span>
                      </span>
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
            <Button type="button" size="sm" onClick={() => setWizardOpen(true)}>
              Configure Mandate
            </Button>
          </div>
        </Panel>
      ) : null}

      <section className="mb-6 space-y-4">
        <div className="section-heading">
          <h2>Allocation Mandates ({state.allocations.length})</h2>
          <span>Pause, resume, withdraw unused balance, or preview execution risk checks.</span>
        </div>

        {state.allocations.length === 0 ? (
          <StateBlock
            kind="empty"
            title="No active allocation mandates"
            action={
              <Button type="button" size="sm" onClick={() => setWizardOpen(true)}>
                Create Allocation Mandate
              </Button>
            }
          >
            Back a listed agent to configure non-custodial copy-execution limits.
          </StateBlock>
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {state.allocations.map((alloc) => {
              const agent = state.agents.find((a) => a.id === alloc.networkAgentId);
              const simSize = simSizes[alloc.allocationId] ?? "20";
              return (
                <Panel key={alloc.allocationId} className="mb-0 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      {agent ? (
                        <AgentAvatar
                          name={agent.displayName}
                          underlying={agent.primaryUnderlying}
                          strategyType={agent.strategyType}
                        />
                      ) : null}
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Chip
                            tone={
                              alloc.revoked
                                ? "loss"
                                : alloc.paused
                                  ? "ember"
                                  : "gain"
                            }
                            className="text-[11px]"
                          >
                            {alloc.revoked ? "Revoked" : alloc.paused ? "Paused" : "Active"}
                          </Chip>
                          <Chip tone="neutral" className="mono text-[11px]">
                            {alloc.strategyVersionLabel}
                          </Chip>
                          <Chip tone="neutral" className="text-[11px]">
                            {VERSION_POLICY_LABELS[alloc.autoFollowVersionPolicy]}
                          </Chip>
                        </div>
                        <h3 className="mt-1.5 text-lg font-semibold">
                          {agent ? (
                            <Link
                              href={`/network/agents/${agent.slug}`}
                              className="hover:text-[var(--azure-hover)]"
                            >
                              {agent.displayName}
                            </Link>
                          ) : (
                            alloc.networkAgentId
                          )}
                        </h3>
                        <p className="text-xs text-[var(--dim)]">
                          Underlyings: <span className="mono">{alloc.allowedUnderlyings.join(", ")}</span> · Max Open Positions: {alloc.maxOpenPositions}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {!alloc.revoked ? (
                        alloc.paused ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => resumeAllocation(alloc.allocationId)}
                            className="h-8 gap-1 text-xs"
                          >
                            <Play className="h-3.5 w-3.5" />
                            Resume
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => pauseAllocation(alloc.allocationId)}
                            className="h-8 gap-1 text-xs"
                          >
                            <Pause className="h-3.5 w-3.5" />
                            Pause
                          </Button>
                        )
                      ) : null}
                      {!alloc.revoked && alloc.availableCapitalUsd > 0 ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => withdrawAvailableCapital(alloc.allocationId)}
                          className="h-8 gap-1 text-xs"
                        >
                          <Wallet className="h-3.5 w-3.5" />
                          Withdraw Unused
                        </Button>
                      ) : null}
                      {!alloc.revoked ? (
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-8 gap-1 text-xs text-[var(--loss)]"
                            >
                              <Ban className="h-3.5 w-3.5" />
                              Revoke
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent className="border-[var(--line)] bg-[var(--surface)] text-[var(--text)]">
                            <AlertDialogHeader>
                              <AlertDialogTitle>Revoke Allocation Mandate?</AlertDialogTitle>
                              <AlertDialogDescription className="text-[var(--muted)]">
                                Revoking permanently stops copied executions for {agent?.displayName ?? "this agent"} and returns unused paper balance (${alloc.availableCapitalUsd.toFixed(2)} USDG).
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction onClick={() => revokeAllocation(alloc.allocationId)}>
                                Revoke Mandate
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      ) : null}
                      <Link
                        href={`/network/capital/${alloc.allocationId}`}
                        className="inline-flex h-8 items-center gap-1 rounded-md border border-[var(--line)] px-2.5 text-xs font-medium hover:border-[var(--azure-line)]"
                      >
                        Details
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>

                  {alloc.pendingVersionId ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--azure-line)] bg-[var(--azure-wash)] p-3 text-xs">
                      <div className="flex items-center gap-2">
                        <AlertTriangle className="h-4 w-4 text-[var(--azure-hover)]" />
                        <span>
                          Builder published{" "}
                          <strong className="mono">{alloc.pendingVersionLabel}</strong>. Your{" "}
                          {VERSION_POLICY_LABELS[alloc.autoFollowVersionPolicy]} policy requires confirmation before migrating.
                        </span>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        className="h-7 text-xs"
                        onClick={() => approvePendingVersion(alloc.allocationId)}
                      >
                        Approve {alloc.pendingVersionLabel}
                      </Button>
                    </div>
                  ) : null}

                  <dl className="grid grid-cols-2 gap-3 rounded-md border border-[var(--line-soft)] bg-[var(--bg)] p-3 text-xs sm:grid-cols-6">
                    <div>
                      <dt className="text-[var(--dim)]">Allocated</dt>
                      <dd className="mono font-semibold">${alloc.maxAllocatedCapitalUsd.toFixed(2)}</dd>
                    </div>
                    <div>
                      <dt className="text-[var(--dim)]">Available</dt>
                      <dd className="mono">${alloc.availableCapitalUsd.toFixed(2)}</dd>
                    </div>
                    <div>
                      <dt className="text-[var(--dim)]">Max/Trade Cap</dt>
                      <dd className="mono">${alloc.maxPerTradeCapitalUsd.toFixed(2)}</dd>
                    </div>
                    <div>
                      <dt className="text-[var(--dim)]">Daily Loss Cap</dt>
                      <dd className="mono">${alloc.maxDailyLossUsd.toFixed(2)}</dd>
                    </div>
                    <div>
                      <dt className="text-[var(--dim)]">Fees (C / P)</dt>
                      <dd className="mono">
                        {alloc.creatorFeePct.toFixed(2)}% / {alloc.platformFeePct.toFixed(2)}%
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[var(--dim)]">Simulated PnL</dt>
                      <dd
                        className={`mono font-semibold ${
                          alloc.simulatedPnlUsd >= 0 ? "pnl-gain" : "pnl-loss"
                        }`}
                      >
                        {alloc.simulatedPnlUsd >= 0 ? "+" : ""}${alloc.simulatedPnlUsd.toFixed(2)}
                      </dd>
                    </div>
                  </dl>

                  {!alloc.revoked ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line-soft)] pt-3 text-xs">
                      <div className="flex items-center gap-2 text-[var(--muted)]">
                        <Zap className="h-3.5 w-3.5 text-[var(--azure-hover)]" />
                        <span>Execution Preview &amp; Risk Evaluation</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Input
                          aria-label="Order size USDG"
                          type="number"
                          value={simSize}
                          onChange={(e) =>
                            setSimSizes((p) => ({ ...p, [alloc.allocationId]: e.target.value }))
                          }
                          className="mono h-8 w-24 bg-[var(--bg)] text-xs"
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          className="h-8 text-xs"
                          onClick={() =>
                            simulateSignal({
                              allocationId: alloc.allocationId,
                              requestedSizeUsd: Number(simSize) || 20,
                              underlying: alloc.allowedUnderlyings[0] ?? "NVDA",
                            })
                          }
                        >
                          Preview Execution
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-8 text-xs"
                          onClick={() =>
                            simulateSignal({
                              allocationId: alloc.allocationId,
                              requestedSizeUsd: alloc.maxPerTradeCapitalUsd + 25,
                              underlying: alloc.allowedUnderlyings[0] ?? "NVDA",
                            })
                          }
                        >
                          Evaluate Risk Limit ({alloc.maxPerTradeCapitalUsd + 25} USDG)
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </Panel>
              );
            })}
          </div>
        )}
      </section>

      <section className="mb-6 space-y-3">
        <div className="section-heading">
          <h2>Open Positions ({state.positions.length})</h2>
          <span>Positions remain user-controlled even if a mandate is paused or revoked.</span>
        </div>
        <Panel className="overflow-x-auto p-0">
          <Table>
            <TableHeader>
              <TableRow className="border-[var(--line)]">
                <TableHead>Contract</TableHead>
                <TableHead>Side</TableHead>
                <TableHead className="text-right">Notional</TableHead>
                <TableHead className="text-right">Entry</TableHead>
                <TableHead className="text-right">Mark</TableHead>
                <TableHead className="text-right">Unrealized PnL</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {state.positions.map((pos) => (
                <TableRow key={pos.id} className="border-[var(--line-soft)]">
                  <TableCell className="mono text-xs font-medium">
                    <span className="inline-flex items-center gap-2">
                      <AssetLogo symbol={pos.underlying} size={18} />
                      <span>{pos.optionLabel}</span>
                    </span>
                  </TableCell>
                  <TableCell className="text-xs">
                    {pos.side === "LONG_PUT"
                      ? "Long Put"
                      : pos.side === "SHORT_CALL"
                        ? "Short Call"
                        : "Short Put"}
                  </TableCell>
                  <TableCell className="mono text-right text-xs">
                    ${pos.notionalUsd.toFixed(2)}
                  </TableCell>
                  <TableCell className="mono text-right text-xs">
                    ${pos.entryPriceUsd.toFixed(2)}
                  </TableCell>
                  <TableCell className="mono text-right text-xs">
                    ${pos.markPriceUsd.toFixed(2)}
                  </TableCell>
                  <TableCell
                    className={`mono text-right text-xs ${
                      pos.unrealizedPnlUsd >= 0 ? "pnl-gain" : "pnl-loss"
                    }`}
                  >
                    {pos.unrealizedPnlUsd >= 0 ? "+" : ""}${pos.unrealizedPnlUsd.toFixed(2)}
                  </TableCell>
                  <TableCell>
                    <Chip tone="azure" className="text-[11px]">
                      {pos.status === "OPEN" ? "Open" : "Closed"}
                    </Chip>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Panel>
      </section>

      <section className="space-y-3">
        <div className="section-heading">
          <h2>Execution History ({state.executions.length})</h2>
          <span>Copied executions and risk-evaluation blocks with slippage &amp; fee breakdown.</span>
        </div>
        <Panel className="overflow-x-auto p-0">
          <Table>
            <TableHeader>
              <TableRow className="border-[var(--line)]">
                <TableHead>Timestamp</TableHead>
                <TableHead>Order</TableHead>
                <TableHead>Outcome</TableHead>
                <TableHead className="text-right">Requested</TableHead>
                <TableHead className="text-right">Fill Price</TableHead>
                <TableHead className="text-right">Slippage</TableHead>
                <TableHead className="text-right">Fees</TableHead>
                <TableHead>Risk Evaluation</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {state.executions.map((ex) => (
                <TableRow key={ex.id} className="border-[var(--line-soft)]">
                  <TableCell className="mono text-xs text-[var(--dim)]">
                    {ex.occurredAt.slice(0, 16).replace("T", " ")}
                  </TableCell>
                  <TableCell className="text-xs font-medium">
                    <span className="inline-flex items-center gap-2">
                      <AssetLogo symbol={ex.underlying} size={16} />
                      <span>{ex.underlying} · {ex.strategyVersion}</span>
                    </span>
                  </TableCell>
                  <TableCell>
                    {ex.status === "EXECUTED" ? (
                      <Chip tone="gain" className="text-[11px]">
                        <CheckCircle2 className="mr-1 h-3 w-3" />
                        Filled
                      </Chip>
                    ) : (
                      <Chip tone="loss" className="text-[11px]">
                        Blocked
                      </Chip>
                    )}
                  </TableCell>
                  <TableCell className="mono text-right text-xs">
                    ${ex.requestedSizeUsd.toFixed(2)}
                  </TableCell>
                  <TableCell className="mono text-right text-xs">
                    {ex.followerFillUsd > 0 ? `$${ex.followerFillUsd.toFixed(2)}` : "—"}
                  </TableCell>
                  <TableCell className="mono text-right text-xs">
                    {ex.slippageBps > 0 ? `${ex.slippageBps} bp` : "—"}
                  </TableCell>
                  <TableCell className="mono text-right text-xs">
                    ${(ex.creatorFeeUsd + ex.platformFeeUsd + ex.venueFeeUsd).toFixed(2)}
                  </TableCell>
                  <TableCell className="max-w-xs text-xs text-[var(--muted)]">
                    {ex.rejectionReason ?? `Passed personal risk limits (${ex.strategyVersion})`}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Panel>
      </section>

      {selectedWizardAgent ? (
        <AllocationWizardDialog
          agent={selectedWizardAgent}
          open={wizardOpen}
          onOpenChange={setWizardOpen}
        />
      ) : null}
    </main>
  );
}
