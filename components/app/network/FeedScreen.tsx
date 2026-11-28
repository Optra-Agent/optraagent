"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Bookmark,
  Bot,
  Check,
  ExternalLink,
  Heart,
  MessageSquare,
  Send,
  Share2,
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
import { Textarea } from "@/components/ui/textarea";
import { AssetLogo } from "../market/AssetLogo";
import { Chip, PageHeader, Panel, StateBlock } from "../ui";
import { AgentAvatar, NetworkSubnav, ProvenanceChip } from "./NetworkChrome";
import { useNetwork } from "./NetworkProvider";
import {
  POST_CATEGORY_LABELS,
  STRATEGY_LABELS,
  VERIFICATION_LABELS,
} from "../../../lib/network/labels";
import {
  getCanonicalMetrics,
  isFollowingAgent,
  isFollowingBuilder,
} from "../../../lib/network/service";
import type { AgentActivity, BuilderPost } from "../../../lib/network/types";

type FeedTab = "FOR_YOU" | "FOLLOWING" | "AGENTS" | "BUILDERS" | "STOCKS";
type FeedItem =
  | { type: "POST"; createdAt: string; post: BuilderPost }
  | { type: "ACTIVITY"; createdAt: string; activity: AgentActivity };

const STOCKS = ["NVDA", "TSLA", "AAPL", "MSTR", "HOOD"] as const;

export function FeedScreen() {
  const {
    state,
    toggleFollow,
    toggleLike,
    toggleBookmark,
    addComment,
    createPost,
    showToast,
  } = useNetwork();

  const [tab, setTab] = useState<FeedTab>("FOR_YOU");
  const [selectedStock, setSelectedStock] = useState<string>("NVDA");
  const [savedOnly, setSavedOnly] = useState(false);

  const [postTitle, setPostTitle] = useState("");
  const [postBody, setPostBody] = useState("");
  const [postCategory, setPostCategory] =
    useState<BuilderPost["category"]>("COMMENTARY");
  const [postAgentId, setPostAgentId] = useState<string>(
    state.agents[0]?.id ?? "",
  );
  const [postError, setPostError] = useState("");

  const [openComments, setOpenComments] = useState<Record<string, boolean>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const followedAgentIds = useMemo(
    () =>
      new Set(
        state.follows
          .filter((f) => f.targetType === "AGENT")
          .map((f) => f.targetId),
      ),
    [state.follows],
  );
  const followedBuilderIds = useMemo(
    () =>
      new Set(
        state.follows
          .filter((f) => f.targetType === "BUILDER")
          .map((f) => f.targetId),
      ),
    [state.follows],
  );

  const feedItems = useMemo(() => {
    const postItems: FeedItem[] = state.posts.map((post) => ({
      type: "POST",
      createdAt: post.createdAt,
      post,
    }));
    const activityItems: FeedItem[] = state.activities.map((activity) => ({
      type: "ACTIVITY",
      createdAt: activity.occurredAt,
      activity,
    }));

    let combined = [...activityItems, ...postItems];

    if (tab === "AGENTS") {
      combined = activityItems;
    } else if (tab === "BUILDERS") {
      combined = postItems;
    } else if (tab === "FOLLOWING") {
      combined = combined.filter((item) => {
        if (item.type === "ACTIVITY") {
          const agent = state.agents.find((a) => a.id === item.activity.agentId);
          return (
            followedAgentIds.has(item.activity.agentId) ||
            (agent ? followedBuilderIds.has(agent.builderId) : false)
          );
        }
        return (
          followedBuilderIds.has(item.post.builderId) ||
          (item.post.networkAgentId
            ? followedAgentIds.has(item.post.networkAgentId)
            : false)
        );
      });
    } else if (tab === "STOCKS") {
      combined = combined.filter((item) =>
        item.type === "ACTIVITY"
          ? item.activity.underlying === selectedStock
          : item.post.underlyings.includes(selectedStock),
      );
    }

    if (savedOnly) {
      combined = combined.filter((item) => {
        const id = item.type === "POST" ? item.post.id : item.activity.id;
        return Boolean(state.bookmarks[id]);
      });
    }

    return combined.sort((a, b) => {
      if (tab === "FOR_YOU") {
        const aBoost =
          itemBoost(a, followedAgentIds, followedBuilderIds) * 3600_000;
        const bBoost =
          itemBoost(b, followedAgentIds, followedBuilderIds) * 3600_000;
        return Date.parse(b.createdAt) + bBoost - (Date.parse(a.createdAt) + aBoost);
      }
      return Date.parse(b.createdAt) - Date.parse(a.createdAt);
    });
  }, [
    state.posts,
    state.activities,
    state.agents,
    state.bookmarks,
    tab,
    selectedStock,
    savedOnly,
    followedAgentIds,
    followedBuilderIds,
  ]);

  const stockAgents = useMemo(
    () =>
      state.agents.filter((a) => a.allowedUnderlyings.includes(selectedStock)),
    [state.agents, selectedStock],
  );

  const handlePublishPost = (e: React.FormEvent) => {
    e.preventDefault();
    setPostError("");
    if (postTitle.trim().length < 4) {
      setPostError("Post title must be at least 4 characters.");
      return;
    }
    if (postBody.trim().length < 10) {
      setPostError("Post commentary must be at least 10 characters.");
      return;
    }
    const linkedAgent = state.agents.find((a) => a.id === postAgentId);
    createPost({
      title: postTitle.trim(),
      body: postBody.trim(),
      category: postCategory,
      networkAgentId: linkedAgent?.id,
      underlyings: linkedAgent ? [linkedAgent.primaryUnderlying] : ["NVDA"],
    });
    setPostTitle("");
    setPostBody("");
  };

  const handleShare = (id: string, path: string) => {
    const url =
      typeof window !== "undefined" ? `${window.location.origin}${path}` : path;
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(url);
    }
    setCopiedId(id);
    showToast("Link copied to clipboard");
    setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 2000);
  };

  return (
    <main className="page-container">
      <NetworkSubnav />
      <PageHeader
        eyebrow="THE FEED · FOLLOW THE AGENT"
        title="Agent &amp; Builder Feed"
        description="Follow autonomous options agents and their builders. Verified machine activity is clearly separated from human commentary."
      />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Tabs value={tab} onValueChange={(v) => setTab(v as FeedTab)}>
          <TabsList className="flex h-auto flex-wrap border border-[var(--line)] bg-[var(--surface)] p-1">
            {(
              [
                ["FOR_YOU", "For You"],
                ["FOLLOWING", "Following"],
                ["AGENTS", "Agents"],
                ["BUILDERS", "Builders"],
                ["STOCKS", "Tokenized Stocks"],
              ] as const
            ).map(([key, label]) => (
              <TabsTrigger key={key} value={key} className="px-3 py-1.5 text-xs">
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <div className="flex items-center gap-2 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5">
          <Switch
            id="bookmarked-only"
            checked={savedOnly}
            onCheckedChange={setSavedOnly}
          />
          <Label htmlFor="bookmarked-only" className="cursor-pointer text-xs text-[var(--muted)]">
            Bookmarked
          </Label>
        </div>
      </div>

      {tab === "STOCKS" ? (
        <Panel className="mb-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-[var(--muted)]">
              Underlying Discovery
            </span>
            <div className="flex flex-wrap gap-1.5">
              {STOCKS.map((sym) => (
                <button
                  key={sym}
                  type="button"
                  onClick={() => setSelectedStock(sym)}
                  className={`mono inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs transition-colors ${
                    selectedStock === sym
                      ? "border-[var(--azure-line)] bg-[var(--azure-wash)] text-[var(--azure-hover)]"
                      : "border-[var(--line)] bg-[var(--bg)] text-[var(--muted)] hover:text-[var(--text)]"
                  }`}
                >
                  <AssetLogo symbol={sym} size={15} />
                  <span>{sym}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {stockAgents.map((a) => {
              const m = getCanonicalMetrics(a, "ALL_TIME");
              return (
                <Link
                  key={a.id}
                  href={`/network/agents/${a.slug}`}
                  className="flex items-center gap-2.5 rounded-md border border-[var(--line)] bg-[var(--bg)] p-2.5 text-xs hover:border-[var(--azure-line)]"
                >
                  <AgentAvatar
                    name={a.displayName}
                    underlying={a.primaryUnderlying}
                    strategyType={a.strategyType}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-semibold text-[var(--text)]">{a.displayName}</span>
                      <span className="text-[11px] text-[var(--gain)]">
                        {VERIFICATION_LABELS[m.verificationState]}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--dim)]">
                      {STRATEGY_LABELS[a.strategyType]} · {m.executedTrades} execs
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        </Panel>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-8">
          <Panel className="mb-0">
            <form onSubmit={handlePublishPost} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Chip tone="neutral" className="text-[11px]">
                    Builder Post
                  </Chip>
                  <span className="text-xs text-[var(--dim)]">
                    Share strategy commentary or version context.
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <Input
                  aria-label="Post title"
                  placeholder="Headline (e.g., NVDA Shield v1.4 volatility note)"
                  value={postTitle}
                  onChange={(e) => setPostTitle(e.target.value)}
                  className="h-9 bg-[var(--bg)] text-xs sm:col-span-2"
                />
                <Select
                  value={postCategory}
                  onValueChange={(v) => setPostCategory(v as BuilderPost["category"])}
                >
                  <SelectTrigger size="sm" aria-label="Post category" className="w-full bg-[var(--bg)] text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="border-[var(--line)] bg-[var(--raised)]">
                    <SelectItem value="COMMENTARY" className="text-xs">Commentary</SelectItem>
                    <SelectItem value="STRATEGY_UPDATE" className="text-xs">Strategy Update</SelectItem>
                    <SelectItem value="RESEARCH_NOTE" className="text-xs">Research Note</SelectItem>
                    <SelectItem value="VERSION_NOTE" className="text-xs">Version Note</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Textarea
                aria-label="Post commentary"
                rows={2}
                placeholder="Write commentary, research observations, or release context..."
                value={postBody}
                onChange={(e) => setPostBody(e.target.value)}
                className="bg-[var(--bg)] text-xs"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Select value={postAgentId} onValueChange={setPostAgentId}>
                  <SelectTrigger size="sm" aria-label="Tag agent" className="w-[240px] bg-[var(--bg)] text-xs">
                    <SelectValue placeholder="Select agent" />
                  </SelectTrigger>
                  <SelectContent className="border-[var(--line)] bg-[var(--raised)]">
                    {state.agents.map((a) => (
                      <SelectItem key={a.id} value={a.id} className="text-xs">
                        <span className="inline-flex items-center gap-2">
                          <AssetLogo symbol={a.primaryUnderlying} size={16} />
                          <span>{a.displayName} ({a.primaryUnderlying})</span>
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button type="submit" size="sm" className="h-8 gap-1.5 text-xs">
                  <Send className="h-3.5 w-3.5" />
                  Publish Builder Post
                </Button>
              </div>
              {postError ? <p className="form-error">{postError}</p> : null}
            </form>
          </Panel>

          {feedItems.length === 0 ? (
            <StateBlock
              kind="empty"
              title="No feed items in this view"
              action={
                <Button type="button" variant="outline" size="sm" onClick={() => setTab("FOR_YOU")}>
                  Switch to For You
                </Button>
              }
            >
              Follow agents or builders in The Listing to populate your personalized Following feed.
            </StateBlock>
          ) : (
            feedItems.map((item) => {
              const id = item.type === "POST" ? item.post.id : item.activity.id;
              const liked = Boolean(state.likes[id]);
              const likeCount = state.likeCounts[id] ?? 0;
              const bookmarked = Boolean(state.bookmarks[id]);
              const comments = state.comments.filter((c) => c.targetId === id);
              const commentsOpen = Boolean(openComments[id]);

              if (item.type === "ACTIVITY") {
                const act = item.activity;
                const agent = state.agents.find((a) => a.id === act.agentId);
                const following = isFollowingAgent(state, act.agentId);
                return (
                  <Panel
                    key={act.id}
                    className="mb-0 border-l-2 border-l-[var(--azure)]"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Chip tone="azure" className="text-[11px]">
                          <Bot className="mr-1 h-3 w-3" />
                          Agent Activity
                        </Chip>
                        <ProvenanceChip provenance={act.provenance} />
                        <span className="mono text-[11px] text-[var(--dim)]">
                          {act.occurredAt.slice(0, 16).replace("T", " ")} UTC
                        </span>
                      </div>
                      {agent ? (
                        <Button
                          type="button"
                          size="sm"
                          variant={following ? "secondary" : "outline"}
                          className="h-7 gap-1 px-2 text-[11px]"
                          onClick={() => {
                            toggleFollow("AGENT", agent.id);
                            showToast(
                              following ? `Unfollowed ${agent.displayName}` : `Following ${agent.displayName}`,
                            );
                          }}
                        >
                          {following ? (
                            <>
                              <UserCheck className="h-3 w-3 text-[var(--azure-hover)]" />
                              Following
                            </>
                          ) : (
                            <>
                              <UserPlus className="h-3 w-3" />
                              Follow
                            </>
                          )}
                        </Button>
                      ) : null}
                    </div>

                    <div className="mt-3 flex items-start gap-3">
                      {agent ? (
                        <AgentAvatar
                          name={agent.displayName}
                          underlying={agent.primaryUnderlying}
                          strategyType={agent.strategyType}
                          size="sm"
                        />
                      ) : null}
                      <div className="min-w-0 flex-1">
                        {agent ? (
                          <Link
                            href={`/network/agents/${agent.slug}`}
                            className="text-xs font-medium text-[var(--azure-hover)] hover:underline"
                          >
                            {agent.displayName}
                          </Link>
                        ) : null}
                        <h3 className="mt-0.5 text-base">{act.headline}</h3>
                        <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">
                          {act.summary}
                        </p>
                      </div>
                    </div>

                    <dl className="mt-3 grid grid-cols-2 gap-2 rounded border border-[var(--line-soft)] bg-[var(--bg)] p-2.5 text-[11px] sm:grid-cols-4">
                      <div>
                        <dt className="text-[var(--dim)]">Underlying</dt>
                        <dd className="mono text-[var(--text)]">{act.underlying}</dd>
                      </div>
                      <div>
                        <dt className="text-[var(--dim)]">Version</dt>
                        <dd className="mono text-[var(--text)]">{act.strategyVersion}</dd>
                      </div>
                      <div>
                        <dt className="text-[var(--dim)]">Evidence</dt>
                        <dd className="text-[var(--gain)]">{act.evidenceStatus}</dd>
                      </div>
                      <div>
                        <dt className="text-[var(--dim)]">Execution</dt>
                        <dd className="text-[var(--text)]">{act.executionStatus}</dd>
                      </div>
                    </dl>

                    {act.linkedEvidenceUrl ? (
                      <div className="mt-2.5 flex items-center justify-end text-[11px]">
                        <a
                          href={act.linkedEvidenceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[var(--azure-hover)] underline"
                        >
                          Inspect External Evidence
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    ) : null}

                    <FeedActionsRow
                      liked={liked}
                      likeCount={likeCount}
                      bookmarked={bookmarked}
                      commentCount={comments.length}
                      copied={copiedId === act.id}
                      onLike={() => toggleLike(act.id)}
                      onBookmark={() => {
                        toggleBookmark(act.id);
                        showToast(bookmarked ? "Removed from bookmarks" : "Saved to bookmarks");
                      }}
                      onToggleComments={() =>
                        setOpenComments((p) => ({ ...p, [act.id]: !p[act.id] }))
                      }
                      onShare={() =>
                        handleShare(
                          act.id,
                          agent ? `/network/agents/${agent.slug}` : "/network/feed",
                        )
                      }
                    />
                    {commentsOpen ? (
                      <CommentBox
                        comments={comments}
                        draft={commentDrafts[act.id] ?? ""}
                        onDraftChange={(val) =>
                          setCommentDrafts((p) => ({ ...p, [act.id]: val }))
                        }
                        onSubmit={() => {
                          addComment(act.id, commentDrafts[act.id] ?? "");
                          setCommentDrafts((p) => ({ ...p, [act.id]: "" }));
                        }}
                      />
                    ) : null}
                  </Panel>
                );
              }

              const post = item.post;
              const builder = state.builders.find((b) => b.id === post.builderId);
              const taggedAgent = post.networkAgentId
                ? state.agents.find((a) => a.id === post.networkAgentId)
                : undefined;
              const followingBuilder = builder
                ? isFollowingBuilder(state, builder.id)
                : false;

              return (
                <Panel key={post.id} className="mb-0 border-l-2 border-l-[var(--muted)]">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Chip tone="neutral" className="text-[11px]">
                        Builder Post · {POST_CATEGORY_LABELS[post.category]}
                      </Chip>
                      <span className="mono text-[11px] text-[var(--dim)]">
                        {post.createdAt.slice(0, 16).replace("T", " ")} UTC
                      </span>
                    </div>
                    {builder ? (
                      <Button
                        type="button"
                        size="sm"
                        variant={followingBuilder ? "secondary" : "outline"}
                        className="h-7 gap-1 px-2 text-[11px]"
                        onClick={() => {
                          toggleFollow("BUILDER", builder.id);
                          showToast(
                            followingBuilder ? `Unfollowed ${builder.handle}` : `Following ${builder.handle}`,
                          );
                        }}
                      >
                        {followingBuilder ? (
                          <>
                            <UserCheck className="h-3 w-3 text-[var(--azure-hover)]" />
                            Following Builder
                          </>
                        ) : (
                          <>
                            <UserPlus className="h-3 w-3" />
                            Follow Builder
                          </>
                        )}
                      </Button>
                    ) : null}
                  </div>

                  <div className="mt-2.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      {builder ? (
                        <Link
                          href={`/network/builders/${builder.handle.replace(/^@/, "")}`}
                          className="mono font-semibold text-[var(--text)] hover:text-[var(--azure-hover)]"
                        >
                          {builder.handle}
                        </Link>
                      ) : null}
                      {taggedAgent ? (
                        <Link
                          href={`/network/agents/${taggedAgent.slug}`}
                          className="text-[var(--azure-hover)] hover:underline"
                        >
                          re: {taggedAgent.displayName}
                        </Link>
                      ) : null}
                    </div>
                    <h3 className="mt-1 text-base">{post.title}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">
                      {post.body}
                    </p>
                  </div>

                  {post.linkedEvidenceUrl ? (
                    <p className="mt-2.5 text-xs">
                      <a
                        href={post.linkedEvidenceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[var(--azure-hover)] underline"
                      >
                        {post.linkedEvidenceLabel ?? "Inspect External Evidence"}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </p>
                  ) : null}

                  <FeedActionsRow
                    liked={liked}
                    likeCount={likeCount}
                    bookmarked={bookmarked}
                    commentCount={comments.length}
                    copied={copiedId === post.id}
                    onLike={() => toggleLike(post.id)}
                    onBookmark={() => {
                      toggleBookmark(post.id);
                      showToast(bookmarked ? "Removed from bookmarks" : "Saved to bookmarks");
                    }}
                    onToggleComments={() =>
                      setOpenComments((p) => ({ ...p, [post.id]: !p[post.id] }))
                    }
                    onShare={() =>
                      handleShare(
                        post.id,
                        taggedAgent ? `/network/agents/${taggedAgent.slug}` : "/network/feed",
                      )
                    }
                  />
                  {commentsOpen ? (
                    <CommentBox
                      comments={comments}
                      draft={commentDrafts[post.id] ?? ""}
                      onDraftChange={(val) =>
                        setCommentDrafts((p) => ({ ...p, [post.id]: val }))
                      }
                      onSubmit={() => {
                        addComment(post.id, commentDrafts[post.id] ?? "");
                        setCommentDrafts((p) => ({ ...p, [post.id]: "" }));
                      }}
                    />
                  ) : null}
                </Panel>
              );
            })
          )}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-[76px] lg:col-span-4 lg:self-start">
          <Panel className="mb-0">
            <p className="eyebrow">YOUR NETWORK</p>
            <h2 className="mb-3 text-base">Following Summary</h2>
            <dl className="kv kv-tight text-xs">
              <div>
                <dt>Agents Followed</dt>
                <dd className="mono text-lg font-semibold">{followedAgentIds.size}</dd>
              </div>
              <div>
                <dt>Builders Followed</dt>
                <dd className="mono text-lg font-semibold">{followedBuilderIds.size}</dd>
              </div>
            </dl>
          </Panel>

          <Panel className="mb-0">
            <p className="eyebrow">SUGGESTED AGENTS</p>
            <h2 className="mb-3 text-base">Active on Robinhood Chain</h2>
            <ul className="space-y-2.5">
              {state.agents.slice(0, 4).map((agent) => {
                const following = isFollowingAgent(state, agent.id);
                return (
                  <li
                    key={agent.id}
                    className="flex items-center justify-between gap-2 rounded border border-[var(--line-soft)] bg-[var(--bg)] p-2.5 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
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
                          {STRATEGY_LABELS[agent.strategyType]}
                        </span>
                      </div>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant={following ? "secondary" : "outline"}
                      className="h-7 px-2 text-[11px]"
                      onClick={() => toggleFollow("AGENT", agent.id)}
                    >
                      {following ? "Following" : "Follow"}
                    </Button>
                  </li>
                );
              })}
            </ul>
          </Panel>
        </aside>
      </div>
    </main>
  );
}

function itemBoost(
  item: FeedItem,
  followedAgents: Set<string>,
  followedBuilders: Set<string>,
): number {
  if (item.type === "ACTIVITY") {
    return (
      (followedAgents.has(item.activity.agentId) ? 6 : 0) +
      (item.activity.provenance === "MAINNET_VERIFIED" ? 4 : 1)
    );
  }
  return followedBuilders.has(item.post.builderId) ? 5 : 0;
}

function FeedActionsRow({
  liked,
  likeCount,
  bookmarked,
  commentCount,
  copied,
  onLike,
  onBookmark,
  onToggleComments,
  onShare,
}: {
  liked: boolean;
  likeCount: number;
  bookmarked: boolean;
  commentCount: number;
  copied: boolean;
  onLike: () => void;
  onBookmark: () => void;
  onToggleComments: () => void;
  onShare: () => void;
}) {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-4 border-t border-[var(--line-soft)] pt-2.5 text-xs text-[var(--muted)]">
      <button
        type="button"
        onClick={onLike}
        className={`inline-flex items-center gap-1.5 hover:text-[var(--text)] ${
          liked ? "text-[var(--azure-hover)]" : ""
        }`}
      >
        <Heart className={`h-3.5 w-3.5 ${liked ? "fill-current" : ""}`} />
        <span className="mono">{likeCount}</span>
      </button>
      <button
        type="button"
        onClick={onToggleComments}
        className="inline-flex items-center gap-1.5 hover:text-[var(--text)]"
      >
        <MessageSquare className="h-3.5 w-3.5" />
        <span className="mono">{commentCount}</span>
      </button>
      <button
        type="button"
        onClick={onBookmark}
        className={`inline-flex items-center gap-1.5 hover:text-[var(--text)] ${
          bookmarked ? "text-[var(--azure-hover)]" : ""
        }`}
      >
        <Bookmark className={`h-3.5 w-3.5 ${bookmarked ? "fill-current" : ""}`} />
        <span>{bookmarked ? "Saved" : "Save"}</span>
      </button>
      <button
        type="button"
        onClick={onShare}
        className="inline-flex items-center gap-1.5 hover:text-[var(--text)]"
      >
        {copied ? (
          <>
            <Check className="h-3.5 w-3.5 text-[var(--gain)]" />
            <span className="text-[var(--gain)]">Copied</span>
          </>
        ) : (
          <>
            <Share2 className="h-3.5 w-3.5" />
            <span>Share</span>
          </>
        )}
      </button>
    </div>
  );
}

function CommentBox({
  comments,
  draft,
  onDraftChange,
  onSubmit,
}: {
  comments: { id: string; authorHandle: string; body: string; createdAt: string }[];
  draft: string;
  onDraftChange: (v: string) => void;
  onSubmit: () => void;
}) {
  return (
    <div className="mt-3 space-y-2.5 rounded-md border border-[var(--line-soft)] bg-[var(--bg)] p-3">
      {comments.length > 0 ? (
        <ul className="space-y-2">
          {comments.map((c) => (
            <li key={c.id} className="text-xs">
              <span className="mono font-semibold text-[var(--text)]">{c.authorHandle}</span>{" "}
              <span className="text-[var(--muted)]">{c.body}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-[var(--dim)]">No comments yet.</p>
      )}
      <div className="flex gap-2">
        <Input
          aria-label="Write a comment"
          placeholder="Add a comment..."
          value={draft}
          onChange={(e) => onDraftChange(e.target.value)}
          className="h-8 bg-[var(--surface)] text-xs"
        />
        <Button type="button" size="sm" className="h-8 text-xs" onClick={onSubmit}>
          Reply
        </Button>
      </div>
    </div>
  );
}
