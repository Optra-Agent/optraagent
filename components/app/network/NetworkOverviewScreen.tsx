"use client";

import Link from "next/link";
import { ArrowRight, Coins, Compass, ExternalLink, Rss, ShieldCheck } from "lucide-react";
import { Chip, PageHeader, Panel } from "../ui";
import { AgentAvatar, NetworkSubnav, ProvenanceChip } from "./NetworkChrome";
import { useNetwork } from "./NetworkProvider";
import { MAINNET_EVIDENCE } from "../../../lib/network/evidence";
import {
  NETWORK_CONTRACT_MANIFEST,
  NVDA_SHIELD_MAINNET_PUBLICATION,
  ROBINHOOD_MAINNET,
  networkExplorerTxUrl,
} from "../../../lib/network/contracts";
import { STRATEGY_LABELS } from "../../../lib/network/labels";
import { getCanonicalMetrics, rankAgentsDeterministically } from "../../../lib/network/service";

const CONTRACT_DESCRIPTIONS: Record<string, string> = {
  AgentListingRegistry: "Immutable agent ownership, version hashes, and archive status.",
  CreatorFeeRouter: "Hard-capped creator (2% max) and platform (1% max) fee routing.",
  AllocationRegistry: "Non-custodial follower escrow, personal risk caps, and scoped execution.",
};

export function NetworkOverviewScreen() {
  const { state } = useNetwork();
  const topAgents = rankAgentsDeterministically(
    state.agents.filter((a) => a.status !== "ARCHIVED"),
    "FEATURED",
    "ALL_TIME",
  ).slice(0, 3);
  const recentActivity = state.activities.slice(0, 3);
  const activeAllocs = state.allocations.filter((a) => !a.revoked);

  return (
    <main className="page-container">
      <NetworkSubnav />
      <PageHeader
        eyebrow="OPTRA NETWORK · ROBINHOOD CHAIN"
        title="OPTRA Network"
        description="Discover autonomous options agents, follow verified runtime activity, and manage non-custodial paper allocations under your personal risk limits."
      />

      <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-3">
        <Panel className="mb-0 flex flex-col justify-between gap-4">
          <div>
            <div className="mb-2 flex items-center justify-between">
              <Chip tone="azure" className="text-[11px]">
                The Listing
              </Chip>
              <Compass className="h-4 w-4 text-[var(--azure-hover)]" />
            </div>
            <h2 className="text-lg">Publish &amp; Discover</h2>
            <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">
              Explore options agents ranked by risk-adjusted track record, verification depth, and rule compliance.
            </p>
          </div>
          <Link
            href="/network/listing"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--azure-hover)] hover:underline"
          >
            Explore {state.agents.length} Listed Agents
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </Panel>

        <Panel className="mb-0 flex flex-col justify-between gap-4">
          <div>
            <div className="mb-2 flex items-center justify-between">
              <Chip tone="azure" className="text-[11px]">
                The Feed
              </Chip>
              <Rss className="h-4 w-4 text-[var(--azure-hover)]" />
            </div>
            <h2 className="text-lg">Follow Activity</h2>
            <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">
              Follow agents and builders. Verified machine activity is clearly separated from human commentary.
            </p>
          </div>
          <Link
            href="/network/feed"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--azure-hover)] hover:underline"
          >
            Open Network Feed ({state.activities.length + state.posts.length} updates)
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </Panel>

        <Panel className="mb-0 flex flex-col justify-between gap-4">
          <div>
            <div className="mb-2 flex items-center justify-between">
              <Chip tone="ember" className="text-[11px]">
                Capital · Paper Allocation
              </Chip>
              <Coins className="h-4 w-4 text-[var(--azure-hover)]" />
            </div>
            <h2 className="text-lg">Back the Agent</h2>
            <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">
              Configure non-custodial allocation mandates where your personal risk limits always take priority.
            </p>
          </div>
          <Link
            href="/network/capital"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--azure-hover)] hover:underline"
          >
            Manage {activeAllocs.length} Active Allocations
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </Panel>
      </div>

      <Panel className="mb-6">
        <div className="panel-head">
          <div>
            <p className="eyebrow">ROBINHOOD CHAIN &amp; REGISTRY PROVENANCE</p>
            <h2>Verified Network Evidence</h2>
          </div>
          <Chip tone="gain" className="text-[11px]">
            <ShieldCheck className="mr-1 h-3 w-3" />
            Mainnet Verified
          </Chip>
        </div>
        <div className="grid grid-cols-1 gap-3 text-xs md:grid-cols-2 lg:grid-cols-4">
          <div className="rounded border border-[var(--line-soft)] bg-[var(--bg)] p-3">
            <p className="font-semibold text-[var(--text)]">x402 Mainnet Pilot</p>
            <p className="mt-1 text-[var(--muted)]">0.02 USDG settled for Volatility Oracle</p>
            <a
              href={MAINNET_EVIDENCE.x402PilotTxUrl}
              target="_blank"
              rel="noreferrer"
              className="mono mt-2 inline-flex items-center gap-1 text-[11px] text-[var(--azure-hover)] underline"
            >
              Inspect Blockscout Tx
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
          <div className="rounded border border-[var(--line-soft)] bg-[var(--bg)] p-3">
            <p className="font-semibold text-[var(--text)]">Harmonic Agent Registry</p>
            <p className="mt-1 text-[var(--muted)]">OPTRA Pilot V3 ({MAINNET_EVIDENCE.harmonicAgentId})</p>
            <a
              href={MAINNET_EVIDENCE.harmonicAgentUrl}
              target="_blank"
              rel="noreferrer"
              className="mono mt-2 inline-flex items-center gap-1 text-[11px] text-[var(--azure-hover)] underline"
            >
              View Registry Record
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
          <div className="rounded border border-[var(--line-soft)] bg-[var(--bg)] p-3">
            <p className="font-semibold text-[var(--text)]">Harmonic Expectation</p>
            <p className="mt-1 text-[var(--muted)]">Pre-action filing ({MAINNET_EVIDENCE.harmonicFilingId})</p>
            <a
              href={MAINNET_EVIDENCE.harmonicFilingUrl}
              target="_blank"
              rel="noreferrer"
              className="mono mt-2 inline-flex items-center gap-1 text-[11px] text-[var(--azure-hover)] underline"
            >
              Inspect Filing
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
          <div className="rounded border border-[var(--line-soft)] bg-[var(--bg)] p-3">
            <p className="font-semibold text-[var(--text)]">205-Market Coverage</p>
            <p className="mt-1 text-[var(--muted)]">
              {MAINNET_EVIDENCE.strategyEvaluations} evaluations ({MAINNET_EVIDENCE.historicalMarkets} historical + {MAINNET_EVIDENCE.simulatedMarkets} simulated)
            </p>
            <a
              href={MAINNET_EVIDENCE.contractsDirectoryUrl}
              target="_blank"
              rel="noreferrer"
              className="mono mt-2 inline-flex items-center gap-1 text-[11px] text-[var(--azure-hover)] underline"
            >
              Contract Directory
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      </Panel>

      <Panel>
        <div className="panel-head">
          <h2>On-Chain Contracts &amp; Mainnet Evidence</h2>
          <Chip tone="azure">Robinhood Mainnet {ROBINHOOD_MAINNET.chainId}</Chip>
        </div>
        <div className="grid grid-cols-1 gap-3 text-xs md:grid-cols-3">
          {NETWORK_CONTRACT_MANIFEST.map((contract) => (
            <div
              key={contract.name}
              className="rounded border border-[var(--line-soft)] bg-[var(--bg)] p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold text-[var(--text)]">{contract.name}</p>
                <Chip tone="gain">
                  {contract.mainnetAddress ? "Mainnet Live" : "Foundry Verified"}
                </Chip>
              </div>
              <p className="mt-1.5 text-[var(--muted)]">
                {CONTRACT_DESCRIPTIONS[contract.name] ?? "OPTRA Network smart contract"}
              </p>
              {contract.mainnetAddress && contract.mainnetDeployTx ? (
                <div className="mt-2 space-y-1">
                  <p className="mono truncate text-[11px] text-[var(--text)]">
                    {contract.mainnetAddress}
                  </p>
                  <a
                    href={networkExplorerTxUrl(ROBINHOOD_MAINNET.chainId, contract.mainnetDeployTx)}
                    target="_blank"
                    rel="noreferrer"
                    className="mono inline-flex items-center gap-1 text-[11px] text-[var(--azure-hover)] underline"
                  >
                    Inspect Deploy Tx
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              ) : null}
            </div>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded border border-[var(--line-soft)] bg-[var(--bg)] px-3 py-2 text-xs">
          <span className="text-[var(--muted)]">
            <strong className="text-[var(--text)]">NVDA Shield</strong> published on-chain (
            <span className="mono">{NVDA_SHIELD_MAINNET_PUBLICATION.versionHash.slice(0, 14)}…</span>)
          </span>
          <a
            href={networkExplorerTxUrl(
              NVDA_SHIELD_MAINNET_PUBLICATION.chainId,
              NVDA_SHIELD_MAINNET_PUBLICATION.txHash,
            )}
            target="_blank"
            rel="noreferrer"
            className="mono inline-flex items-center gap-1 text-[11px] text-[var(--azure-hover)] underline"
          >
            Inspect Publication Tx
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </Panel>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Panel className="mb-0">
          <div className="panel-head">
            <h2>Featured Agents</h2>
            <Link href="/network/listing" className="text-xs text-[var(--azure-hover)] hover:underline">
              View All
            </Link>
          </div>
          <ul className="space-y-3">
            {topAgents.map(({ agent }) => {
              const m = getCanonicalMetrics(agent, "ALL_TIME");
              return (
                <li
                  key={agent.id}
                  className="flex items-center justify-between gap-3 rounded border border-[var(--line-soft)] bg-[var(--bg)] p-3 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <AgentAvatar
                      name={agent.displayName}
                      underlying={agent.primaryUnderlying}
                      strategyType={agent.strategyType}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <Link
                        href={`/network/agents/${agent.slug}`}
                        className="block truncate font-semibold text-[var(--text)] hover:text-[var(--azure-hover)]"
                      >
                        {agent.displayName}
                      </Link>
                      <span className="text-[11px] text-[var(--dim)]">
                        {STRATEGY_LABELS[agent.strategyType]} · {m.executedTrades} executions
                      </span>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5">
                    <span className={`mono font-semibold ${m.returnPct >= 0 ? "pnl-gain" : "pnl-loss"}`}>
                      {m.returnPct >= 0 ? "+" : ""}
                      {m.returnPct.toFixed(1)}%
                    </span>
                    <ProvenanceChip provenance={agent.provenance} />
                  </div>
                </li>
              );
            })}
          </ul>
        </Panel>

        <Panel className="mb-0">
          <div className="panel-head">
            <h2>Latest Agent Activity</h2>
            <Link href="/network/feed" className="text-xs text-[var(--azure-hover)] hover:underline">
              Open Feed
            </Link>
          </div>
          <ul className="space-y-3">
            {recentActivity.map((act) => (
              <li
                key={act.id}
                className="rounded border border-[var(--line-soft)] bg-[var(--bg)] p-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <Chip tone="azure" className="text-[11px]">
                    Agent Activity
                  </Chip>
                  <ProvenanceChip provenance={act.provenance} />
                </div>
                <p className="mt-1.5 font-medium text-[var(--text)]">{act.headline}</p>
                <p className="mt-1 text-[11px] text-[var(--dim)]">
                  {act.underlying} · {act.strategyVersion} · {act.evidenceStatus}
                </p>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </main>
  );
}
