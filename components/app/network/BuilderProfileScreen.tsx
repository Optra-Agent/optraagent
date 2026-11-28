"use client";

import Link from "next/link";
import { ArrowLeft, ExternalLink, UserCheck, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Chip, Panel, StateBlock } from "../ui";
import { AgentAvatar, NetworkSubnav, ProvenanceChip } from "./NetworkChrome";
import { useNetwork } from "./NetworkProvider";
import { POST_CATEGORY_LABELS, STRATEGY_LABELS } from "../../../lib/network/labels";
import { getCanonicalMetrics, isFollowingBuilder } from "../../../lib/network/service";

export function BuilderProfileScreen({ handle }: { handle: string }) {
  const { state, toggleFollow, showToast } = useNetwork();
  const normalized = handle.replace(/^@/, "").toLowerCase();
  const builder = state.builders.find(
    (b) => b.handle.replace(/^@/, "").toLowerCase() === normalized,
  );

  if (!builder) {
    return (
      <main className="page-container">
        <NetworkSubnav />
        <StateBlock
          kind="empty"
          title="Builder not found"
          action={
            <Link
              href="/network/listing"
              className="inline-flex h-9 items-center rounded-md border border-[var(--line)] px-3 text-xs font-medium"
            >
              Back to The Listing
            </Link>
          }
        >
          No builder profile matched <code className="mono">@{normalized}</code>.
        </StateBlock>
      </main>
    );
  }

  const builderAgents = state.agents.filter((a) => a.builderId === builder.id);
  const builderPosts = state.posts.filter((p) => p.builderId === builder.id);
  const following = isFollowingBuilder(state, builder.id);

  return (
    <main className="page-container">
      <NetworkSubnav />
      <Link href="/network/listing" className="back-link inline-flex items-center gap-1.5">
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to The Listing
      </Link>

      <Panel className="mb-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <ProvenanceChip provenance={builder.provenance} />
              <span className="mono text-xs text-[var(--dim)]">{builder.walletAddress}</span>
            </div>
            <h1 className="font-display text-3xl font-semibold">{builder.displayName}</h1>
            <p className="mono text-sm text-[var(--azure-hover)]">{builder.handle}</p>
            <p className="max-w-2xl text-sm text-[var(--muted)]">{builder.bio}</p>
            {builder.verifiedLinks.length > 0 ? (
              <div className="flex flex-wrap gap-3 pt-1 text-xs">
                {builder.verifiedLinks.map((url) => (
                  <a
                    key={url}
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[var(--azure-hover)] underline"
                  >
                    {url.replace(/^https?:\/\//, "").slice(0, 42)}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                ))}
              </div>
            ) : null}
          </div>
          <Button
            type="button"
            variant={following ? "secondary" : "outline"}
            onClick={() => {
              toggleFollow("BUILDER", builder.id);
              showToast(
                following ? `Unfollowed ${builder.handle}` : `Following ${builder.handle}`,
              );
            }}
            className="gap-1.5"
          >
            {following ? (
              <>
                <UserCheck className="h-4 w-4 text-[var(--azure-hover)]" />
                Following Builder
              </>
            ) : (
              <>
                <UserPlus className="h-4 w-4" />
                Follow Builder
              </>
            )}
          </Button>
        </div>
      </Panel>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="space-y-3">
          <h2 className="font-display text-lg">Published Agents ({builderAgents.length})</h2>
          {builderAgents.map((agent) => {
            const m = getCanonicalMetrics(agent, "ALL_TIME");
            return (
              <Panel key={agent.id} className="mb-0">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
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
                      <p className="text-[11px] text-[var(--dim)]">
                        {STRATEGY_LABELS[agent.strategyType]}
                      </p>
                    </div>
                  </div>
                  <ProvenanceChip provenance={agent.provenance} />
                </div>
                <p className="mt-2 text-xs text-[var(--muted)]">{agent.description}</p>
                <div className="mono mt-3 flex flex-wrap gap-4 text-xs text-[var(--dim)]">
                  <span>{agent.primaryUnderlying}</span>
                  <span>Return: {m.returnPct.toFixed(1)}%</span>
                  <span>Max DD: {m.maxDrawdownPct.toFixed(1)}%</span>
                  <span>{m.executedTrades} execs</span>
                </div>
              </Panel>
            );
          })}
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-lg">Builder Posts ({builderPosts.length})</h2>
          {builderPosts.length === 0 ? (
            <StateBlock kind="empty" title="No builder posts yet">
              Commentary and version notes from {builder.handle} will appear here.
            </StateBlock>
          ) : (
            builderPosts.map((post) => (
              <Panel key={post.id} className="mb-0">
                <div className="flex items-center justify-between gap-2">
                  <Chip tone="neutral" className="text-[11px]">
                    Builder Post · {POST_CATEGORY_LABELS[post.category]}
                  </Chip>
                  <span className="mono text-[11px] text-[var(--dim)]">
                    {post.createdAt.slice(0, 10)}
                  </span>
                </div>
                <h3 className="mt-2">{post.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">{post.body}</p>
              </Panel>
            ))
          )}
        </section>
      </div>
    </main>
  );
}
