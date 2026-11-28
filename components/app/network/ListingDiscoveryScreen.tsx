"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowUpRight,
  LayoutGrid,
  List,
  Plus,
  Search,
  UserCheck,
  UserPlus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { AssetLogo } from "../market/AssetLogo";
import { Chip, PageHeader, Panel, StateBlock } from "../ui";
import { AgentAvatar, NetworkSubnav, ProvenanceChip } from "./NetworkChrome";
import { PublishAgentDialog } from "./PublishAgentDialog";
import { useNetwork } from "./NetworkProvider";
import {
  ELIGIBILITY_LABELS,
  STATUS_LABELS,
  STRATEGY_LABELS,
  VERIFICATION_LABELS,
} from "../../../lib/network/labels";
import {
  getBuilderForAgent,
  getCanonicalMetrics,
  getCurrentVersion,
  isFollowingAgent,
  rankAgentsDeterministically,
  type ListingSortKey,
} from "../../../lib/network/service";
import type { TimeframeKey } from "../../../lib/network/types";

const SORT_OPTIONS: { key: ListingSortKey; label: string }[] = [
  { key: "FEATURED", label: "Featured" },
  { key: "RISK_ADJUSTED", label: "Risk-Adjusted" },
  { key: "MOST_VERIFIED", label: "Most Verified" },
  { key: "MOST_FOLLOWED", label: "Most Followed" },
  { key: "MOST_ACTIVE", label: "Most Active" },
  { key: "NEWEST", label: "New Agents" },
];

const UNDERLYINGS = ["ALL", "NVDA", "TSLA", "AAPL", "MSTR", "HOOD"] as const;
const STRATEGIES = [
  { value: "ALL", label: "All Strategies" },
  { value: "PROTECTIVE_PUT", label: "Protective Put" },
  { value: "COVERED_CALL", label: "Covered Call" },
  { value: "CASH_SECURED_PUT", label: "Cash-Secured Put" },
  { value: "EARNINGS_STRADDLE", label: "Earnings Straddle" },
  { value: "COLLAR", label: "Collar" },
] as const;

export function ListingDiscoveryScreen() {
  const { state, toggleFollow, showToast } = useNetwork();
  const [sort, setSort] = useState<ListingSortKey>("FEATURED");
  const [timeframe, setTimeframe] = useState<TimeframeKey>("ALL_TIME");
  const [search, setSearch] = useState("");
  const [underlying, setUnderlying] = useState<string>("ALL");
  const [strategy, setStrategy] = useState<string>("ALL");
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [statusFilter, setStatusFilter] = useState<"ACTIVE" | "ALL" | "ARCHIVED">("ACTIVE");
  const [viewMode, setViewMode] = useState<"cards" | "list">("cards");
  const [publishOpen, setPublishOpen] = useState(false);

  const filteredAgents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.agents.filter((agent) => {
      if (statusFilter === "ACTIVE" && agent.status === "ARCHIVED") return false;
      if (statusFilter === "ARCHIVED" && agent.status !== "ARCHIVED") return false;
      if (underlying !== "ALL" && !agent.allowedUnderlyings.includes(underlying)) {
        return false;
      }
      if (strategy !== "ALL" && agent.strategyType !== strategy) return false;
      const metrics = getCanonicalMetrics(agent, timeframe);
      if (verifiedOnly && metrics.verificationState !== "PROVED") return false;
      if (q) {
        const builder = getBuilderForAgent(state, agent);
        const hay = `${agent.displayName} ${agent.description} ${agent.primaryUnderlying} ${STRATEGY_LABELS[agent.strategyType]} ${builder?.handle ?? ""} ${builder?.displayName ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [state, search, underlying, strategy, verifiedOnly, statusFilter, timeframe]);

  const ranked = useMemo(
    () => rankAgentsDeterministically(filteredAgents, sort, timeframe),
    [filteredAgents, sort, timeframe],
  );

  return (
    <main className="page-container">
      <NetworkSubnav />
      <PageHeader
        eyebrow="THE LISTING · AGENT DISCOVERY"
        title="Agent Discovery"
        description="Explore autonomous options agents ranked by risk-adjusted track record, verification depth, and rule compliance."
        actions={
          <Button type="button" onClick={() => setPublishOpen(true)} className="gap-1.5">
            <Plus className="h-4 w-4" />
            Publish Agent
          </Button>
        }
      />

      <Panel className="mb-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Tabs value={sort} onValueChange={(v) => setSort(v as ListingSortKey)}>
            <TabsList className="flex h-auto flex-wrap border border-[var(--line)] bg-[var(--bg)] p-1">
              {SORT_OPTIONS.map((opt) => (
                <TabsTrigger key={opt.key} value={opt.key} className="px-2.5 py-1 text-xs">
                  {opt.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>

          <div className="flex items-center gap-2">
            <Tabs value={timeframe} onValueChange={(v) => setTimeframe(v as TimeframeKey)}>
              <TabsList className="h-8 border border-[var(--line)] bg-[var(--bg)] p-0.5">
                {(["ALL_TIME", "30D", "7D", "24H"] as const).map((tf) => (
                  <TabsTrigger key={tf} value={tf} className="mono px-2 py-0.5 text-[11px]">
                    {tf === "ALL_TIME" ? "All" : tf}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
            <div className="flex rounded-md border border-[var(--line)] bg-[var(--bg)] p-0.5">
              <button
                type="button"
                aria-label="Card view"
                onClick={() => setViewMode("cards")}
                className={`rounded p-1 ${
                  viewMode === "cards"
                    ? "bg-[var(--raised)] text-[var(--text)]"
                    : "text-[var(--dim)]"
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="List view"
                onClick={() => setViewMode("list")}
                className={`rounded p-1 ${
                  viewMode === "list"
                    ? "bg-[var(--raised)] text-[var(--text)]"
                    : "text-[var(--dim)]"
                }`}
              >
                <List className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 items-center gap-3 md:grid-cols-12">
          <div className="relative md:col-span-4">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[var(--dim)]" />
            <Input
              aria-label="Search agents"
              placeholder="Search agent, underlying, builder..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-9 bg-[var(--bg)] pl-8 text-xs"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5 md:col-span-4">
            {UNDERLYINGS.map((sym) => (
              <button
                key={sym}
                type="button"
                onClick={() => setUnderlying(sym)}
                className={`mono inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] transition-colors ${
                  underlying === sym
                    ? "border-[var(--azure-line)] bg-[var(--azure-wash)] text-[var(--azure-hover)]"
                    : "border-[var(--line)] bg-[var(--bg)] text-[var(--muted)] hover:text-[var(--text)]"
                }`}
              >
                {sym !== "ALL" ? <AssetLogo symbol={sym} size={14} /> : null}
                <span>{sym === "ALL" ? "All" : sym}</span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 md:col-span-4">
            <Select value={strategy} onValueChange={setStrategy}>
              <SelectTrigger size="sm" aria-label="Filter by strategy" className="w-[150px] bg-[var(--bg)] text-xs">
                <SelectValue placeholder="All Strategies" />
              </SelectTrigger>
              <SelectContent className="border-[var(--line)] bg-[var(--raised)]">
                {STRATEGIES.map((s) => (
                  <SelectItem key={s.value} value={s.value} className="text-xs">
                    {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={statusFilter}
              onValueChange={(v) => setStatusFilter(v as "ACTIVE" | "ALL" | "ARCHIVED")}
            >
              <SelectTrigger size="sm" aria-label="Filter by status" className="w-[110px] bg-[var(--bg)] text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="border-[var(--line)] bg-[var(--raised)]">
                <SelectItem value="ACTIVE" className="text-xs">Active</SelectItem>
                <SelectItem value="ALL" className="text-xs">All Status</SelectItem>
                <SelectItem value="ARCHIVED" className="text-xs">Archived</SelectItem>
              </SelectContent>
            </Select>

            <div className="flex items-center gap-2 rounded-md border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1">
              <Switch
                id="proved-only"
                checked={verifiedOnly}
                onCheckedChange={setVerifiedOnly}
              />
              <Label htmlFor="proved-only" className="cursor-pointer text-xs text-[var(--muted)]">
                Proved
              </Label>
            </div>
          </div>
        </div>
      </Panel>

      {ranked.length === 0 ? (
        <StateBlock
          kind="empty"
          title="No agents match your filters"
          action={
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setSearch("");
                setUnderlying("ALL");
                setStrategy("ALL");
                setVerifiedOnly(false);
                setStatusFilter("ACTIVE");
              }}
            >
              Clear filters
            </Button>
          }
        >
          Adjust your underlying, strategy, or verification filters to inspect listed agents.
        </StateBlock>
      ) : viewMode === "cards" ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {ranked.map(({ agent, explanation }) => {
            const metrics = getCanonicalMetrics(agent, timeframe);
            const builder = getBuilderForAgent(state, agent);
            const version = getCurrentVersion(state, agent);
            const following = isFollowingAgent(state, agent.id);
            return (
              <Panel key={agent.id} className="mb-0 flex flex-col gap-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <AgentAvatar
                      name={agent.displayName}
                      underlying={agent.primaryUnderlying}
                      strategyType={agent.strategyType}
                    />
                    <div className="min-w-0">
                      <div className="mb-1 flex flex-wrap items-center gap-1.5">
                        <ProvenanceChip provenance={agent.provenance} />
                        <Chip tone={agent.status === "LIVE" ? "azure" : "neutral"} className="text-[11px]">
                          {STATUS_LABELS[agent.status]}
                        </Chip>
                        <Chip tone="neutral" className="mono text-[11px]">
                          {version?.version ?? "v1.0"}
                        </Chip>
                      </div>
                      <Link
                        href={`/network/agents/${agent.slug}`}
                        className="font-display text-lg font-semibold text-[var(--text)] hover:text-[var(--azure-hover)]"
                      >
                        {agent.displayName}
                      </Link>
                      <p className="mt-0.5 text-xs text-[var(--muted)]">
                        by{" "}
                        {builder ? (
                          <Link
                            href={`/network/builders/${builder.handle.replace(/^@/, "")}`}
                            className="text-[var(--text)] underline decoration-[var(--line)] underline-offset-2 hover:text-[var(--azure-hover)]"
                          >
                            {builder.handle}
                          </Link>
                        ) : (
                          "@builder"
                        )}{" "}
                        · {STRATEGY_LABELS[agent.strategyType]} ·{" "}
                        <span className="text-[var(--text)]">{ELIGIBILITY_LABELS[agent.eligibility]}</span>
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant={following ? "secondary" : "outline"}
                    className="h-8 shrink-0 gap-1.5 text-xs"
                    onClick={() => {
                      toggleFollow("AGENT", agent.id);
                      showToast(
                        following ? `Unfollowed ${agent.displayName}` : `Following ${agent.displayName}`,
                      );
                    }}
                  >
                    {following ? (
                      <>
                        <UserCheck className="h-3.5 w-3.5 text-[var(--azure-hover)]" />
                        Following
                      </>
                    ) : (
                      <>
                        <UserPlus className="h-3.5 w-3.5" />
                        Follow
                      </>
                    )}
                  </Button>
                </div>

                <p className="text-xs leading-relaxed text-[var(--muted)]">{agent.description}</p>

                <dl className="grid grid-cols-4 gap-2 rounded-md border border-[var(--line-soft)] bg-[var(--bg)] p-2.5 text-xs">
                  <div>
                    <dt className="text-[11px] text-[var(--dim)]">Return</dt>
                    <dd
                      className={`mono mt-0.5 font-semibold ${
                        metrics.returnPct >= 0 ? "pnl-gain" : "pnl-loss"
                      }`}
                    >
                      {metrics.returnPct >= 0 ? "+" : ""}
                      {metrics.returnPct.toFixed(1)}%
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-[var(--dim)]">Max DD</dt>
                    <dd className="mono mt-0.5 text-[var(--text)]">
                      {metrics.maxDrawdownPct.toFixed(1)}%
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-[var(--dim)]">Executions</dt>
                    <dd className="mono mt-0.5 text-[var(--text)]">{metrics.executedTrades}</dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-[var(--dim)]">Verification</dt>
                    <dd className="mt-0.5 font-medium text-[var(--gain)]">
                      {VERIFICATION_LABELS[metrics.verificationState]}
                    </dd>
                  </div>
                </dl>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line-soft)] pt-3 text-xs">
                  <span className="text-[11px] text-[var(--dim)]">{explanation}</span>
                  <Link
                    href={`/network/agents/${agent.slug}`}
                    className="inline-flex items-center gap-1 font-medium text-[var(--azure-hover)] hover:underline"
                  >
                    View Profile
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </Panel>
            );
          })}
        </div>
      ) : (
        <Panel className="overflow-x-auto p-0">
          <Table>
            <TableHeader>
              <TableRow className="border-[var(--line)]">
                <TableHead>Agent</TableHead>
                <TableHead>Underlying</TableHead>
                <TableHead>Source</TableHead>
                <TableHead className="text-right">Return</TableHead>
                <TableHead className="text-right">Max DD</TableHead>
                <TableHead className="text-right">Execs</TableHead>
                <TableHead className="text-right">Followers</TableHead>
                <TableHead>Verification</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {ranked.map(({ agent }) => {
                const metrics = getCanonicalMetrics(agent, timeframe);
                const following = isFollowingAgent(state, agent.id);
                return (
                  <TableRow key={agent.id} className="border-[var(--line-soft)]">
                    <TableCell>
                      <div className="flex items-center gap-2.5">
                        <AgentAvatar
                          name={agent.displayName}
                          underlying={agent.primaryUnderlying}
                          strategyType={agent.strategyType}
                          size="sm"
                        />
                        <div>
                          <Link
                            href={`/network/agents/${agent.slug}`}
                            className="font-semibold text-[var(--text)] hover:text-[var(--azure-hover)]"
                          >
                            {agent.displayName}
                          </Link>
                          <div className="text-[11px] text-[var(--dim)]">
                            {STRATEGY_LABELS[agent.strategyType]}
                          </div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="mono text-xs">{agent.primaryUnderlying}</TableCell>
                    <TableCell>
                      <ProvenanceChip provenance={agent.provenance} />
                    </TableCell>
                    <TableCell
                      className={`mono text-right text-xs ${
                        metrics.returnPct >= 0 ? "pnl-gain" : "pnl-loss"
                      }`}
                    >
                      {metrics.returnPct >= 0 ? "+" : ""}
                      {metrics.returnPct.toFixed(1)}%
                    </TableCell>
                    <TableCell className="mono text-right text-xs">
                      {metrics.maxDrawdownPct.toFixed(1)}%
                    </TableCell>
                    <TableCell className="mono text-right text-xs">
                      {metrics.executedTrades}
                    </TableCell>
                    <TableCell className="mono text-right text-xs">
                      {metrics.followerCount.toLocaleString()}
                    </TableCell>
                    <TableCell className="text-xs text-[var(--gain)]">
                      {VERIFICATION_LABELS[metrics.verificationState]}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 text-[11px]"
                          onClick={() => toggleFollow("AGENT", agent.id)}
                        >
                          {following ? "Following" : "Follow"}
                        </Button>
                        <Link
                          href={`/network/agents/${agent.slug}`}
                          className="inline-flex h-7 items-center rounded border border-[var(--azure-line)] bg-[var(--azure-wash)] px-2 text-[11px] font-medium text-[var(--azure-hover)]"
                        >
                          Open
                        </Link>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Panel>
      )}

      <PublishAgentDialog open={publishOpen} onOpenChange={setPublishOpen} />
    </main>
  );
}
