"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Archive,
  ArrowLeft,
  Coins,
  ExternalLink,
  GitBranch,
  Pause,
  Play,
  ShieldCheck,
  UserCheck,
  UserPlus,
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
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Chip, Panel, StateBlock } from "../ui";
import { AllocationWizardDialog } from "./AllocationWizardDialog";
import { AgentAvatar, NetworkSubnav, ProvenanceChip } from "./NetworkChrome";
import { useNetwork } from "./NetworkProvider";
import { MAINNET_EVIDENCE } from "../../../lib/network/evidence";
import {
  ELIGIBILITY_LABELS,
  PROVENANCE_LABELS,
  STATUS_LABELS,
  STRATEGY_LABELS,
  VERIFICATION_LABELS,
} from "../../../lib/network/labels";
import {
  getAgentCapacity,
  getAgentVersions,
  getBuilderForAgent,
  getCanonicalMetrics,
  getCurrentVersion,
  isFollowingAgent,
} from "../../../lib/network/service";
import type { TimeframeKey } from "../../../lib/network/types";

export function AgentProfileScreen({ slug }: { slug: string }) {
  const {
    state,
    toggleFollow,
    publishVersion,
    setAgentStatus,
    showToast,
  } = useNetwork();

  const agent = state.agents.find((a) => a.slug === slug);
  const [timeframe, setTimeframe] = useState<TimeframeKey>("ALL_TIME");
  const [allocateOpen, setAllocateOpen] = useState(false);
  const [versionOpen, setVersionOpen] = useState(false);

  const [newVersionLabel, setNewVersionLabel] = useState("v1.5");
  const [newChangelog, setNewChangelog] = useState("");
  const [isMaterial, setIsMaterial] = useState(false);
  const [newMaxPerTrade, setNewMaxPerTrade] = useState("");
  const [versionError, setVersionError] = useState("");

  const metrics = agent ? getCanonicalMetrics(agent, timeframe) : null;

  const chartPoints = useMemo(() => {
    if (!metrics) return [];
    const end = metrics.returnPct;
    const dd = Math.max(0.8, metrics.maxDrawdownPct);
    const steps = 12;
    return Array.from({ length: steps }, (_, i) => {
      const t = i / (steps - 1);
      const wave = Math.sin(i * 1.15) * (dd * 0.28) * (1 - t * 0.4);
      const val = Number((t * end + wave).toFixed(2));
      return { idx: i, val };
    });
  }, [metrics]);

  if (!agent || !metrics) {
    return (
      <main className="page-container">
        <NetworkSubnav />
        <StateBlock
          kind="empty"
          title="Agent not found"
          action={
            <Link
              href="/network/listing"
              className="inline-flex h-9 items-center rounded-md border border-[var(--line)] px-3 text-xs font-medium"
            >
              Back to The Listing
            </Link>
          }
        >
          No Network Agent matched <code className="mono">{slug}</code>.
        </StateBlock>
      </main>
    );
  }

  const builder = getBuilderForAgent(state, agent);
  const currentVersion = getCurrentVersion(state, agent);
  const versions = getAgentVersions(state, agent.id);
  const capacity = getAgentCapacity(state, agent.id);
  const following = isFollowingAgent(state, agent.id);
  const agentActivities = state.activities.filter((a) => a.agentId === agent.id);

  const handlePublishVersion = () => {
    setVersionError("");
    if (!newVersionLabel.trim()) {
      setVersionError("Version label is required (e.g., v1.5).");
      return;
    }
    if (newChangelog.trim().length < 10) {
      setVersionError("Provide a changelog of at least 10 characters.");
      return;
    }
    publishVersion({
      agentId: agent.id,
      versionLabel: newVersionLabel.trim(),
      changelog: newChangelog.trim(),
      isMaterialChange: isMaterial,
      materialChangeSummary: isMaterial
        ? "Material risk or strategy update requiring follower approval."
        : undefined,
      maxPerTradeUsd: newMaxPerTrade ? Number(newMaxPerTrade) : undefined,
    });
    setNewChangelog("");
    setVersionOpen(false);
  };

  return (
    <main className="page-container">
      <NetworkSubnav />
      <Link href="/network/listing" className="back-link inline-flex items-center gap-1.5">
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to The Listing
      </Link>

      <Panel className="mb-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <AgentAvatar
              name={agent.displayName}
              underlying={agent.primaryUnderlying}
              strategyType={agent.strategyType}
              size="lg"
            />
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <ProvenanceChip provenance={agent.provenance} />
                <Chip
                  tone={
                    agent.status === "LIVE"
                      ? "azure"
                      : agent.status === "PAUSED"
                        ? "ember"
                        : "neutral"
                  }
                  className="text-[11px]"
                >
                  {STATUS_LABELS[agent.status]}
                </Chip>
                <Chip tone="neutral" className="text-[11px]">
                  {ELIGIBILITY_LABELS[agent.eligibility]}
                </Chip>
                <Chip tone="neutral" className="mono text-[11px]">
                  {currentVersion?.version ?? "v1.0"}
                </Chip>
              </div>

              <h1 className="font-display text-3xl font-semibold">{agent.displayName}</h1>
              <p className="text-sm text-[var(--muted)]">
                Built by{" "}
                {builder ? (
                  <Link
                    href={`/network/builders/${builder.handle.replace(/^@/, "")}`}
                    className="font-medium text-[var(--text)] underline decoration-[var(--line)] underline-offset-2 hover:text-[var(--azure-hover)]"
                  >
                    {builder.handle}
                  </Link>
                ) : (
                  "@builder"
                )}{" "}
                · {STRATEGY_LABELS[agent.strategyType]} · Focus:{" "}
                <span className="mono text-[var(--text)]">{agent.primaryUnderlying}</span>
              </p>
              <p className="max-w-3xl text-sm leading-relaxed text-[var(--muted)]">
                {agent.description}
              </p>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {agent.reputationBadges.map((badge) => (
                  <Chip key={badge} tone="neutral" className="text-[11px]">
                    {badge}
                  </Chip>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant={following ? "secondary" : "outline"}
              onClick={() => {
                toggleFollow("AGENT", agent.id);
                showToast(
                  following ? `Unfollowed ${agent.displayName}` : `Following ${agent.displayName}`,
                );
              }}
              className="gap-1.5"
            >
              {following ? (
                <>
                  <UserCheck className="h-4 w-4 text-[var(--azure-hover)]" />
                  Following ({metrics.followerCount.toLocaleString()})
                </>
              ) : (
                <>
                  <UserPlus className="h-4 w-4" />
                  Follow ({metrics.followerCount.toLocaleString()})
                </>
              )}
            </Button>
            <Button
              type="button"
              disabled={agent.status === "ARCHIVED" || capacity.status === "CLOSED"}
              onClick={() => setAllocateOpen(true)}
              className="gap-1.5"
            >
              <Coins className="h-4 w-4" />
              Back Agent
            </Button>
          </div>
        </div>
      </Panel>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-[var(--dim)]">
          Track Record · Source: <strong className="text-[var(--muted)]">{PROVENANCE_LABELS[metrics.provenance]}</strong>
        </span>
        <Tabs value={timeframe} onValueChange={(v) => setTimeframe(v as TimeframeKey)}>
          <TabsList className="h-8 border border-[var(--line)] bg-[var(--surface)] p-0.5">
            {(["ALL_TIME", "30D", "7D", "24H"] as const).map((tf) => (
              <TabsTrigger key={tf} value={tf} className="mono px-2.5 py-1 text-[11px]">
                {tf === "ALL_TIME" ? "All Time" : tf}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>

      <dl className="metric-row">
        <div className="metric">
          <dt>Return ({timeframe === "ALL_TIME" ? "All" : timeframe})</dt>
          <dd className={`mono ${metrics.returnPct >= 0 ? "pnl-gain" : "pnl-loss"}`}>
            {metrics.returnPct >= 0 ? "+" : ""}
            {metrics.returnPct.toFixed(1)}%
          </dd>
        </div>
        <div className="metric">
          <dt>Max Drawdown</dt>
          <dd className="mono">{metrics.maxDrawdownPct.toFixed(1)}%</dd>
        </div>
        <div className="metric">
          <dt>Executions</dt>
          <dd className="mono">{metrics.executedTrades}</dd>
        </div>
        <div className="metric">
          <dt>Live Age</dt>
          <dd className="mono">{metrics.liveDays}d</dd>
        </div>
        <div className="metric">
          <dt>Paper Allocated</dt>
          <dd className="mono">${metrics.allocatedCapitalUsd.toLocaleString()}</dd>
        </div>
        <div className="metric">
          <dt>Verification</dt>
          <dd className="text-xl font-semibold text-[var(--gain)]">
            {VERIFICATION_LABELS[metrics.verificationState]}
          </dd>
        </div>
      </dl>

      <Tabs defaultValue="overview" className="space-y-4">
        <TabsList className="flex flex-wrap border border-[var(--line)] bg-[var(--surface)]">
          <TabsTrigger value="overview">Overview &amp; Chart</TabsTrigger>
          <TabsTrigger value="economics">Economics &amp; x402</TabsTrigger>
          <TabsTrigger value="verification">Verification</TabsTrigger>
          <TabsTrigger value="versions">Version History ({versions.length})</TabsTrigger>
          <TabsTrigger value="activity">Activity ({agentActivities.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-4">
          <Panel className="mb-0">
            <div className="panel-head">
              <div>
                <p className="eyebrow">PERFORMANCE CURVE</p>
                <h2>Cumulative Return Trajectory ({timeframe === "ALL_TIME" ? "All Time" : timeframe})</h2>
              </div>
              <ProvenanceChip provenance={metrics.provenance} />
            </div>
            <PerformanceSparkChart points={chartPoints} returnPct={metrics.returnPct} />
            <p className="panel-note">{agent.disclosure}</p>
          </Panel>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Panel className="mb-0">
              <div className="panel-head">
                <div>
                  <p className="eyebrow">PERFORMANCE CONTEXT</p>
                  <h2>Realized &amp; Sample Breakdown</h2>
                </div>
              </div>
              <dl className="kv kv-tight text-xs">
                <div>
                  <dt>Realized PnL</dt>
                  <dd className="mono">${metrics.realizedPnlUsd.toFixed(2)}</dd>
                </div>
                <div>
                  <dt>Unrealized PnL</dt>
                  <dd className="mono">${metrics.unrealizedPnlUsd.toFixed(2)}</dd>
                </div>
                <div>
                  <dt>Win Rate</dt>
                  <dd className="mono">
                    {metrics.winRatePct.toFixed(1)}% ({metrics.winningTrades}W / {metrics.losingTrades}L)
                  </dd>
                </div>
                <div>
                  <dt>Capital Used</dt>
                  <dd className="mono">${metrics.capitalUsedUsd.toLocaleString()}</dd>
                </div>
                <div>
                  <dt>Avg Holding</dt>
                  <dd className="mono">{metrics.avgHoldingHours}h</dd>
                </div>
                <div>
                  <dt>Rule Compliance</dt>
                  <dd className="mono text-[var(--gain)]">{metrics.ruleCompliancePct}%</dd>
                </div>
              </dl>
            </Panel>

            <Panel className="mb-0">
              <div className="panel-head">
                <div>
                  <p className="eyebrow">RISK MANDATE &amp; CAPACITY</p>
                  <h2>Hard Strategy Boundaries</h2>
                </div>
              </div>
              <dl className="kv kv-tight text-xs">
                <div>
                  <dt>Max Position Size</dt>
                  <dd className="mono">{agent.riskMandate.maxPositionPct}%</dd>
                </div>
                <div>
                  <dt>Max Per Trade</dt>
                  <dd className="mono">{agent.riskMandate.maxPerTradeUsd} USDG</dd>
                </div>
                <div>
                  <dt>Max Open Positions</dt>
                  <dd className="mono">{agent.riskMandate.maxOpenPositions}</dd>
                </div>
                <div>
                  <dt>Daily Loss Cap</dt>
                  <dd className="mono">{agent.riskMandate.dailyLossCapUsd} USDG</dd>
                </div>
                <div>
                  <dt>Allowed Underlyings</dt>
                  <dd className="mono">{agent.riskMandate.allowedUnderlyings.join(", ")}</dd>
                </div>
                <div>
                  <dt>Capacity</dt>
                  <dd className="mono">
                    ${capacity.allocatedCapitalUsd.toLocaleString()} / $
                    {capacity.hardCapacityUsd.toLocaleString()}
                  </dd>
                </div>
              </dl>
              <div className="mt-4 flex flex-wrap gap-2 border-t border-[var(--line-soft)] pt-3">
                {agent.status === "LIVE" ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="gap-1.5 text-xs"
                    onClick={() => setAgentStatus(agent.id, "PAUSED")}
                  >
                    <Pause className="h-3.5 w-3.5" />
                    Pause Agent
                  </Button>
                ) : agent.status === "PAUSED" ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="gap-1.5 text-xs"
                    onClick={() => setAgentStatus(agent.id, "LIVE")}
                  >
                    <Play className="h-3.5 w-3.5" />
                    Resume Agent
                  </Button>
                ) : null}
                {agent.status !== "ARCHIVED" ? (
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="gap-1.5 text-xs text-[var(--ember-text)]"
                      >
                        <Archive className="h-3.5 w-3.5" />
                        Archive Listing
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent className="border-[var(--line)] bg-[var(--surface)] text-[var(--text)]">
                      <AlertDialogHeader>
                        <AlertDialogTitle>Archive {agent.displayName}?</AlertDialogTitle>
                        <AlertDialogDescription className="text-[var(--muted)]">
                          Archiving prevents new allocations while preserving all historical strategy versions and track records.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={() => setAgentStatus(agent.id, "ARCHIVED")}>
                          Archive Listing
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                ) : (
                  <Chip tone="neutral" className="text-[11px]">
                    Archived · History Preserved
                  </Chip>
                )}
              </div>
            </Panel>
          </div>
        </TabsContent>

        <TabsContent value="economics">
          <Panel>
            <div className="panel-head">
              <div>
                <p className="eyebrow">x402 ECONOMIC MANDATES &amp; FEES</p>
                <h2>Operating Cost &amp; Creator Monetization</h2>
              </div>
            </div>
            <dl className="kv text-xs">
              <div>
                <dt>Daily Service Budget</dt>
                <dd className="mono">{agent.economics.dailyServiceBudgetUsdg} USDG</dd>
              </div>
              <div>
                <dt>Per-Request Cap</dt>
                <dd className="mono">{agent.economics.perRequestCapUsdg} USDG</dd>
              </div>
              <div>
                <dt>Cumulative x402 Spent</dt>
                <dd className="mono">{agent.economics.x402SpentUsdg.toFixed(2)} USDG</dd>
              </div>
              <div>
                <dt>Avg Service Cost</dt>
                <dd className="mono">{agent.economics.avgServiceCostUsdg.toFixed(2)} USDG</dd>
              </div>
              <div>
                <dt>Creator Fee</dt>
                <dd className="mono">{agent.economics.creatorFeePct.toFixed(2)}%</dd>
              </div>
              <div>
                <dt>Platform Fee</dt>
                <dd className="mono">{agent.economics.platformFeePct.toFixed(2)}%</dd>
              </div>
              <div className="kv-wide">
                <dt>Approved Providers</dt>
                <dd className="mono">{agent.economics.providerAllowlist.join(" · ")}</dd>
              </div>
            </dl>
            {agent.mainnetTxRef ? (
              <p className="panel-note">
                Verified x402 Mainnet pilot settlement:{" "}
                <a
                  href={MAINNET_EVIDENCE.x402PilotTxUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mono inline-flex items-center gap-1"
                >
                  {agent.mainnetTxRef.slice(0, 18)}...
                  <ExternalLink className="h-3 w-3" />
                </a>
              </p>
            ) : null}
          </Panel>
        </TabsContent>

        <TabsContent value="verification">
          <Panel>
            <div className="panel-head">
              <div>
                <p className="eyebrow">HARMONIC &amp; KERNEL EVIDENCE</p>
                <h2>Verification &amp; Registry Provenance</h2>
              </div>
              <Chip tone="gain" className="text-[11px]">
                <ShieldCheck className="mr-1 h-3.5 w-3.5" />
                {VERIFICATION_LABELS[metrics.verificationState]}
              </Chip>
            </div>
            <dl className="kv text-xs">
              <div>
                <dt>Harmonic Evidence Records</dt>
                <dd className="mono">{metrics.harmonicEvidenceCount}</dd>
              </div>
              <div>
                <dt>Latest Verifier</dt>
                <dd className="mono">
                  {currentVersion?.verifierLabel === "LOCAL_KERNEL"
                    ? "Local Kernel"
                    : currentVersion?.verifierLabel === "HARMONIC_ARISTOTLE"
                      ? "Harmonic Aristotle"
                      : "Network Verification"}
                </dd>
              </div>
              <div>
                <dt>Harmonic Registry Agent</dt>
                <dd className="mono">
                  <a
                    href={MAINNET_EVIDENCE.harmonicAgentUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[var(--azure-hover)] underline"
                  >
                    {MAINNET_EVIDENCE.harmonicAgentId}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </dd>
              </div>
              <div>
                <dt>Harmonic Filing</dt>
                <dd className="mono">
                  <a
                    href={MAINNET_EVIDENCE.harmonicFilingUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[var(--azure-hover)] underline"
                  >
                    {MAINNET_EVIDENCE.harmonicFilingId}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </dd>
              </div>
            </dl>
            <p className="panel-note">
              External Harmonic registry records are off-chain verification references, not on-chain transactions.
            </p>
          </Panel>
        </TabsContent>

        <TabsContent value="versions" className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs text-[var(--muted)]">
              Every version is an immutable snapshot. Historical track records are never silently reassigned.
            </p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setVersionOpen(true)}
              className="gap-1.5 text-xs"
            >
              <GitBranch className="h-3.5 w-3.5" />
              Publish New Version
            </Button>
          </div>
          {versions.map((ver) => (
            <Panel key={ver.id} className="mb-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="mono text-sm font-semibold text-[var(--text)]">
                    {ver.version}
                  </span>
                  {ver.id === agent.currentVersionId ? (
                    <Chip tone="azure" className="text-[11px]">
                      Current
                    </Chip>
                  ) : null}
                  {ver.isMaterialChange ? (
                    <Chip tone="ember" className="text-[11px]">
                      Material Update
                    </Chip>
                  ) : null}
                  <ProvenanceChip provenance={ver.provenance} />
                </div>
                <span className="mono text-[11px] text-[var(--dim)]">
                  {ver.createdAt.slice(0, 10)}
                </span>
              </div>
              <p className="mt-2 text-xs text-[var(--muted)]">{ver.changelog}</p>
              <dl className="mt-3 grid gap-1.5 rounded bg-[var(--bg)] p-2.5 text-[11px]">
                <div className="flex flex-wrap justify-between gap-2">
                  <dt className="text-[var(--dim)]">Recipe Hash</dt>
                  <dd className="mono text-[var(--text)]">{ver.recipeHash}</dd>
                </div>
                <div className="flex flex-wrap justify-between gap-2">
                  <dt className="text-[var(--dim)]">Risk Mandate Hash</dt>
                  <dd className="mono text-[var(--text)]">{ver.riskMandateHash}</dd>
                </div>
              </dl>
            </Panel>
          ))}
        </TabsContent>

        <TabsContent value="activity" className="space-y-3">
          {agentActivities.length === 0 ? (
            <StateBlock kind="empty" title="No projected activity yet">
              Runtime activity events for this agent will appear here.
            </StateBlock>
          ) : (
            agentActivities.map((act) => (
              <Panel key={act.id} className="mb-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Chip tone="azure" className="text-[11px]">
                      Agent Activity
                    </Chip>
                    <ProvenanceChip provenance={act.provenance} />
                  </div>
                  <span className="mono text-[11px] text-[var(--dim)]">
                    {act.occurredAt.slice(0, 16).replace("T", " ")} UTC
                  </span>
                </div>
                <h3 className="mt-2">{act.headline}</h3>
                <p className="mt-1 text-xs text-[var(--muted)]">{act.summary}</p>
              </Panel>
            ))
          )}
        </TabsContent>
      </Tabs>

      <AllocationWizardDialog
        agent={agent}
        open={allocateOpen}
        onOpenChange={setAllocateOpen}
      />

      <Dialog open={versionOpen} onOpenChange={setVersionOpen}>
        <DialogContent className="border-[var(--line)] bg-[var(--surface)] text-[var(--text)]">
          <DialogHeader>
            <DialogTitle className="font-display text-lg">
              Publish New Version · {agent.displayName}
            </DialogTitle>
            <DialogDescription className="text-[var(--muted)]">
              Creates a new immutable version record. Material updates notify allocators and wait for approval.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div>
              <Label htmlFor="ver-label" className="text-xs text-[var(--muted)]">
                Version Tag
              </Label>
              <Input
                id="ver-label"
                value={newVersionLabel}
                onChange={(e) => setNewVersionLabel(e.target.value)}
                className="mono mt-1 bg-[var(--bg)]"
              />
            </div>
            <div>
              <Label htmlFor="ver-changelog" className="text-xs text-[var(--muted)]">
                Changelog
              </Label>
              <Textarea
                id="ver-changelog"
                rows={3}
                placeholder="Describe strategy or risk adjustments..."
                value={newChangelog}
                onChange={(e) => setNewChangelog(e.target.value)}
                className="mt-1 bg-[var(--bg)]"
              />
            </div>
            <div className="flex items-center gap-2.5 text-xs">
              <Switch
                id="material-switch"
                checked={isMaterial}
                onCheckedChange={setIsMaterial}
              />
              <Label htmlFor="material-switch" className="cursor-pointer">
                Material risk or strategy change (requires follower approval)
              </Label>
            </div>
            {isMaterial ? (
              <div>
                <Label htmlFor="ver-max-trade" className="text-xs text-[var(--muted)]">
                  Updated Max Per-Trade USDG (optional)
                </Label>
                <Input
                  id="ver-max-trade"
                  type="number"
                  value={newMaxPerTrade}
                  onChange={(e) => setNewMaxPerTrade(e.target.value)}
                  className="mono mt-1 bg-[var(--bg)]"
                />
              </div>
            ) : null}
            {versionError ? <p className="form-error">{versionError}</p> : null}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setVersionOpen(false)}>
              Cancel
            </Button>
            <Button type="button" onClick={handlePublishVersion}>
              Publish Version
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}

function PerformanceSparkChart({
  points,
  returnPct,
}: {
  points: { idx: number; val: number }[];
  returnPct: number;
}) {
  if (points.length === 0) return null;
  const width = 760;
  const height = 160;
  const padX = 12;
  const padY = 16;
  const vals = points.map((p) => p.val);
  const minVal = Math.min(0, ...vals);
  const maxVal = Math.max(1, ...vals);
  const range = Math.max(0.5, maxVal - minVal);

  const coords = points.map((p, i) => {
    const x = padX + (i / (points.length - 1)) * (width - padX * 2);
    const y = height - padY - ((p.val - minVal) / range) * (height - padY * 2);
    return { x, y };
  });

  const linePath = coords
    .map((c, i) => `${i === 0 ? "M" : "L"}${c.x.toFixed(1)},${c.y.toFixed(1)}`)
    .join(" ");
  const areaPath = `${linePath} L${coords[coords.length - 1]!.x.toFixed(1)},${height - padY} L${coords[0]!.x.toFixed(1)},${height - padY} Z`;
  const zeroY = height - padY - ((0 - minVal) / range) * (height - padY * 2);
  const strokeColor = returnPct >= 0 ? "var(--gain)" : "var(--loss)";

  return (
    <div className="rounded-md border border-[var(--line-soft)] bg-[var(--bg)] p-3">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-40 w-full overflow-visible"
        role="img"
        aria-label="Agent cumulative return trajectory"
      >
        <defs>
          <linearGradient id="optra-perf-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={strokeColor} stopOpacity="0.22" />
            <stop offset="100%" stopColor={strokeColor} stopOpacity="0" />
          </linearGradient>
        </defs>
        <line
          x1={padX}
          y1={zeroY}
          x2={width - padX}
          y2={zeroY}
          stroke="var(--line)"
          strokeDasharray="3 4"
        />
        <path d={areaPath} fill="url(#optra-perf-fill)" />
        <path
          d={linePath}
          fill="none"
          stroke={strokeColor}
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle
          cx={coords[coords.length - 1]!.x}
          cy={coords[coords.length - 1]!.y}
          r="4"
          fill={strokeColor}
        />
      </svg>
    </div>
  );
}
