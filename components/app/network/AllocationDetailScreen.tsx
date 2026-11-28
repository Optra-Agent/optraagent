"use client";

import Link from "next/link";
import { ArrowLeft, Ban, Pause, Play, Wallet } from "lucide-react";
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
import { Chip, Panel, StateBlock } from "../ui";
import { NetworkSubnav } from "./NetworkChrome";
import { useNetwork } from "./NetworkProvider";
import { VERSION_POLICY_LABELS } from "../../../lib/network/labels";

export function AllocationDetailScreen({ allocationId }: { allocationId: string }) {
  const {
    state,
    pauseAllocation,
    resumeAllocation,
    revokeAllocation,
    withdrawAvailableCapital,
    simulateSignal,
  } = useNetwork();

  const alloc = state.allocations.find((a) => a.allocationId === allocationId);
  if (!alloc) {
    return (
      <main className="page-container">
        <NetworkSubnav />
        <StateBlock
          kind="empty"
          title="Allocation mandate not found"
          action={
            <Link
              href="/network/capital"
              className="inline-flex h-9 items-center rounded-md border border-[var(--line)] px-3 text-xs font-medium"
            >
              Back to Capital Dashboard
            </Link>
          }
        >
          No allocation mandate matched this link.
        </StateBlock>
      </main>
    );
  }

  const agent = state.agents.find((a) => a.id === alloc.networkAgentId);
  const executions = state.executions.filter((e) => e.allocationId === alloc.allocationId);
  const positions = state.positions.filter((p) => p.allocationId === alloc.allocationId);

  return (
    <main className="page-container">
      <NetworkSubnav />
      <Link href="/network/capital" className="back-link inline-flex items-center gap-1.5">
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Capital Dashboard
      </Link>

      <Panel className="mb-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <Chip tone="ember" className="text-[11px]">
                Paper Allocation
              </Chip>
              <Chip
                tone={alloc.revoked ? "loss" : alloc.paused ? "ember" : "gain"}
                className="text-[11px]"
              >
                {alloc.revoked ? "Revoked" : alloc.paused ? "Paused" : "Active"}
              </Chip>
            </div>
            <h1 className="font-display text-2xl font-semibold">
              {agent?.displayName ?? alloc.networkAgentId} · Allocation Mandate
            </h1>
            <p className="text-xs text-[var(--dim)]">
              Version {alloc.strategyVersionLabel} · Policy: {VERSION_POLICY_LABELS[alloc.autoFollowVersionPolicy]}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {!alloc.revoked ? (
              alloc.paused ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => resumeAllocation(alloc.allocationId)}
                >
                  <Play className="mr-1.5 h-3.5 w-3.5" />
                  Resume
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => pauseAllocation(alloc.allocationId)}
                >
                  <Pause className="mr-1.5 h-3.5 w-3.5" />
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
              >
                <Wallet className="mr-1.5 h-3.5 w-3.5" />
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
                    className="text-[var(--loss)]"
                  >
                    <Ban className="mr-1.5 h-3.5 w-3.5" />
                    Revoke
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent className="border-[var(--line)] bg-[var(--surface)] text-[var(--text)]">
                  <AlertDialogHeader>
                    <AlertDialogTitle>Revoke Allocation Mandate?</AlertDialogTitle>
                    <AlertDialogDescription className="text-[var(--muted)]">
                      Revoking stops new copied executions and returns unused paper balance to your account.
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
          </div>
        </div>

        <dl className="kv mt-4 border-t border-[var(--line-soft)] pt-4 text-xs">
          <div>
            <dt>Max Allocated Capital</dt>
            <dd className="mono">${alloc.maxAllocatedCapitalUsd.toFixed(2)}</dd>
          </div>
          <div>
            <dt>Available Capital</dt>
            <dd className="mono">${alloc.availableCapitalUsd.toFixed(2)}</dd>
          </div>
          <div>
            <dt>Your Max Per Trade</dt>
            <dd className="mono">${alloc.maxPerTradeCapitalUsd.toFixed(2)}</dd>
          </div>
          <div>
            <dt>Agent Max Per Trade</dt>
            <dd className="mono">${agent?.riskMandate.maxPerTradeUsd.toFixed(2) ?? "—"}</dd>
          </div>
          <div>
            <dt>Effective Per Trade (min)</dt>
            <dd className="mono text-[var(--azure-hover)]">
              $
              {Math.min(
                alloc.maxPerTradeCapitalUsd,
                agent?.riskMandate.maxPerTradeUsd ?? alloc.maxPerTradeCapitalUsd,
              ).toFixed(2)}
            </dd>
          </div>
          <div>
            <dt>Allowed Underlyings</dt>
            <dd className="mono">{alloc.allowedUnderlyings.join(", ")}</dd>
          </div>
        </dl>

        {!alloc.revoked ? (
          <div className="mt-4 flex flex-wrap gap-2 border-t border-[var(--line-soft)] pt-3">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() =>
                simulateSignal({
                  allocationId: alloc.allocationId,
                  requestedSizeUsd: Math.min(20, alloc.maxPerTradeCapitalUsd),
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
              onClick={() =>
                simulateSignal({
                  allocationId: alloc.allocationId,
                  requestedSizeUsd: alloc.maxPerTradeCapitalUsd + 25,
                  underlying: alloc.allowedUnderlyings[0] ?? "NVDA",
                })
              }
            >
              Evaluate Risk Limit
            </Button>
          </div>
        ) : null}
      </Panel>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Panel className="mb-0">
          <h2 className="mb-3 text-base">Open Positions ({positions.length})</h2>
          {positions.length === 0 ? (
            <p className="text-xs text-[var(--muted)]">No open positions under this mandate.</p>
          ) : (
            <ul className="space-y-2 text-xs">
              {positions.map((p) => (
                <li
                  key={p.id}
                  className="flex items-center justify-between rounded border border-[var(--line-soft)] bg-[var(--bg)] p-2.5"
                >
                  <div>
                    <p className="mono font-medium">{p.optionLabel}</p>
                    <p className="text-[11px] text-[var(--dim)]">
                      Notional ${p.notionalUsd.toFixed(2)}
                    </p>
                  </div>
                  <span
                    className={`mono font-semibold ${
                      p.unrealizedPnlUsd >= 0 ? "pnl-gain" : "pnl-loss"
                    }`}
                  >
                    {p.unrealizedPnlUsd >= 0 ? "+" : ""}${p.unrealizedPnlUsd.toFixed(2)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel className="mb-0">
          <h2 className="mb-3 text-base">Execution Log ({executions.length})</h2>
          {executions.length === 0 ? (
            <p className="text-xs text-[var(--muted)]">No executions recorded yet.</p>
          ) : (
            <ul className="space-y-2 text-xs">
              {executions.map((ex) => (
                <li
                  key={ex.id}
                  className="rounded border border-[var(--line-soft)] bg-[var(--bg)] p-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium">
                      {ex.underlying} · {ex.strategyVersion}
                    </span>
                    <Chip tone={ex.status === "EXECUTED" ? "gain" : "loss"} className="text-[11px]">
                      {ex.status === "EXECUTED" ? "Filled" : "Blocked"}
                    </Chip>
                  </div>
                  <p className="mt-1 text-[var(--muted)]">
                    {ex.rejectionReason ??
                      `Filled $${ex.requestedSizeUsd.toFixed(2)} at $${ex.followerFillUsd.toFixed(2)} (${ex.slippageBps} bp slippage)`}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </main>
  );
}
