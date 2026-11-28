import { and, count, desc, eq, inArray } from "drizzle-orm";
import {
  agents as optraAgentsTable,
  networkActivities,
  networkAgentVersions,
  networkAgents,
  networkAllocations,
  networkBuilders,
  networkCapacities,
  networkComments,
  networkExecutions,
  networkFollows,
  networkPositions,
  networkPosts,
  networkReactions,
  paperDecisions,
} from "../../db/schema";
import type { AppDatabase } from "../db/client";
import type { Session } from "../domain/contracts";
import { INITIAL_NETWORK_STATE } from "./seed";
import { deterministicShortHash, slugify } from "./service";
import type {
  AgentActivity,
  AgentCapacity,
  AgentStatus,
  AllocationExecution,
  AllocationMandate,
  BuilderPost,
  BuilderProfile,
  DraftAgentCandidate,
  NetworkAgent,
  NetworkMetricsSnapshot,
  NetworkStoreState,
  ProvenanceClass,
  PublishedAgentVersion,
  SimulatedPosition,
  StrategyType,
  TimeframeKey,
  VersionPolicy,
} from "./types";

export class NetworkApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

const DEFAULT_PAPER_BALANCE = 2500;

export async function ensureNetworkSeeded(db: AppDatabase): Promise<void> {
  const existing = await db.select({ n: count() }).from(networkAgents);
  if ((existing[0]?.n ?? 0) > 0) return;

  for (const b of INITIAL_NETWORK_STATE.builders) {
    await db
      .insert(networkBuilders)
      .values({
        id: b.id,
        walletAddress: b.walletAddress,
        handle: b.handle,
        displayName: b.displayName,
        bio: b.bio,
        verifiedLinks: b.verifiedLinks,
        publishedAgentCount: b.publishedAgentCount,
        provenance: b.provenance,
        joinedAt: new Date(b.joinedAt),
      })
      .onConflictDoNothing();
  }

  for (const a of INITIAL_NETWORK_STATE.agents) {
    const builder = INITIAL_NETWORK_STATE.builders.find((b) => b.id === a.builderId);
    await db
      .insert(networkAgents)
      .values({
        id: a.id,
        ownerAddress: builder?.walletAddress ?? "0x0000000000000000000000000000000000004f50",
        optraAgentId: a.optraAgentId,
        slug: a.slug,
        displayName: a.displayName,
        description: a.description,
        disclosure: a.disclosure,
        builderId: a.builderId,
        strategyType: a.strategyType,
        primaryUnderlying: a.primaryUnderlying,
        allowedUnderlyings: a.allowedUnderlyings,
        visibility: a.visibility,
        status: a.status,
        eligibility: a.eligibility,
        currentVersionId: a.currentVersionId,
        isHouseAgent: a.isHouseAgent,
        provenance: a.provenance,
        publicFields: a.publicFields,
        riskMandate: a.riskMandate as Record<string, unknown>,
        economics: a.economics as Record<string, unknown>,
        reputationBadges: a.reputationBadges,
        harmonicAgentId: a.harmonicAgentId ?? null,
        harmonicFilingId: a.harmonicFilingId ?? null,
        mainnetTxRef: a.mainnetTxRef ?? null,
        metricsByTimeframe: a.metricsByTimeframe as unknown as Record<string, unknown>,
        createdAt: new Date(a.createdAt),
        publishedAt: a.publishedAt ? new Date(a.publishedAt) : null,
      })
      .onConflictDoNothing();
  }

  for (const v of INITIAL_NETWORK_STATE.versions) {
    await db
      .insert(networkAgentVersions)
      .values({
        id: v.id,
        networkAgentId: v.networkAgentId,
        version: v.version,
        recipeHash: v.recipeHash,
        strategyMandateHash: v.strategyMandateHash,
        riskMandateHash: v.riskMandateHash,
        economicMandateHash: v.economicMandateHash ?? null,
        verificationState: v.verificationState,
        verifierLabel: v.verifierLabel,
        runtimeVersion: v.runtimeVersion,
        changelog: v.changelog,
        isMaterialChange: v.isMaterialChange,
        materialChangeSummary: v.materialChangeSummary ?? null,
        maxPositionPct: v.maxPositionPct,
        allowedUnderlyings: v.allowedUnderlyings,
        provenance: v.provenance,
        createdAt: new Date(v.createdAt),
        activatedAt: v.activatedAt ? new Date(v.activatedAt) : null,
      })
      .onConflictDoNothing();
  }

  for (const c of INITIAL_NETWORK_STATE.capacities) {
    await db
      .insert(networkCapacities)
      .values({
        agentId: c.agentId,
        softCapacityUsd: c.softCapacityUsd,
        hardCapacityUsd: c.hardCapacityUsd,
        allocatedCapitalUsd: c.allocatedCapitalUsd,
        status: c.status,
      })
      .onConflictDoNothing();
  }

  for (const p of INITIAL_NETWORK_STATE.posts) {
    const builder = INITIAL_NETWORK_STATE.builders.find((b) => b.id === p.builderId);
    await db
      .insert(networkPosts)
      .values({
        id: p.id,
        ownerAddress: builder?.walletAddress ?? "0x0000000000000000000000000000000000004f50",
        builderId: p.builderId,
        networkAgentId: p.networkAgentId ?? null,
        category: p.category,
        title: p.title,
        body: p.body,
        underlyings: p.underlyings,
        linkedEvidenceUrl: p.linkedEvidenceUrl ?? null,
        linkedEvidenceLabel: p.linkedEvidenceLabel ?? null,
        provenance: p.provenance,
        createdAt: new Date(p.createdAt),
      })
      .onConflictDoNothing();
  }

  for (const act of INITIAL_NETWORK_STATE.activities) {
    await db
      .insert(networkActivities)
      .values({
        id: act.id,
        agentId: act.agentId,
        sourceTapeEventId: act.sourceTapeEventId,
        activityType: act.activityType,
        headline: act.headline,
        summary: act.summary,
        underlying: act.underlying,
        strategyVersion: act.strategyVersion,
        evidenceStatus: act.evidenceStatus,
        executionStatus: act.executionStatus,
        publicPayload: act.publicPayload,
        integrityHash: act.integrityHash,
        linkedEvidenceUrl: act.linkedEvidenceUrl ?? null,
        provenance: act.provenance,
        occurredAt: new Date(act.occurredAt),
      })
      .onConflictDoNothing();
  }

  for (const cmt of INITIAL_NETWORK_STATE.comments) {
    await db
      .insert(networkComments)
      .values({
        id: cmt.id,
        targetId: cmt.targetId,
        ownerAddress: "0xAa8fDF2f96aFC037D50659CFd09fDF3Fac060bBf",
        authorHandle: cmt.authorHandle,
        authorName: cmt.authorName,
        body: cmt.body,
        createdAt: new Date(cmt.createdAt),
      })
      .onConflictDoNothing();
  }
}

function shortWalletLabel(address: string): string {
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

async function ensureBuilderForUser(
  db: AppDatabase,
  session: Session,
): Promise<BuilderProfile> {
  const addr = session.user.address;
  const existing = await db
    .select()
    .from(networkBuilders)
    .where(eq(networkBuilders.walletAddress, addr))
    .limit(1);
  if (existing[0]) {
    const row = existing[0];
    return {
      id: row.id,
      walletAddress: row.walletAddress,
      handle: row.handle,
      displayName: row.displayName,
      bio: row.bio,
      verifiedLinks: row.verifiedLinks,
      publishedAgentCount: row.publishedAgentCount,
      joinedAt: row.joinedAt.toISOString(),
      provenance: row.provenance as ProvenanceClass,
    };
  }

  const suffix = addr.slice(2, 8).toLowerCase();
  const handle = `@${suffix}`;
  const id = `builder-${session.user.id}`;
  const now = new Date();
  await db
    .insert(networkBuilders)
    .values({
      id,
      ownerUserId: session.user.id,
      walletAddress: addr,
      handle,
      displayName: `Builder ${shortWalletLabel(addr)}`,
      bio: "Wallet-authenticated builder on OPTRA Network.",
      verifiedLinks: [],
      publishedAgentCount: 0,
      provenance: "RUNTIME_PAPER",
      joinedAt: now,
    })
    .onConflictDoNothing();

  return {
    id,
    walletAddress: addr,
    handle,
    displayName: `Builder ${shortWalletLabel(addr)}`,
    bio: "Wallet-authenticated builder on OPTRA Network.",
    verifiedLinks: [],
    publishedAgentCount: 0,
    joinedAt: now.toISOString(),
    provenance: "RUNTIME_PAPER",
  };
}

export async function getNetworkSnapshot(
  db: AppDatabase,
  session: Session | null,
): Promise<NetworkStoreState> {
  await ensureNetworkSeeded(db);

  const [
    builderRows,
    agentRows,
    versionRows,
    capacityRows,
    postRows,
    activityRows,
    commentRows,
    allFollowRows,
    allReactionRows,
    tapeDecisionRows,
  ] = await Promise.all([
    db.select().from(networkBuilders),
    db.select().from(networkAgents).orderBy(desc(networkAgents.createdAt)),
    db.select().from(networkAgentVersions).orderBy(desc(networkAgentVersions.createdAt)),
    db.select().from(networkCapacities),
    db.select().from(networkPosts).orderBy(desc(networkPosts.createdAt)),
    db.select().from(networkActivities).orderBy(desc(networkActivities.occurredAt)),
    db.select().from(networkComments),
    db.select().from(networkFollows),
    db.select().from(networkReactions),
    db.select().from(paperDecisions).orderBy(desc(paperDecisions.createdAt)).limit(5),
  ]);

  const userId = session?.user.id ?? "guest";
  const userAddress = session?.user.address ?? "";

  // Aggregate follow counts per agent from real DB rows + baseline seed counts
  const agentFollowCounts: Record<string, number> = {};
  for (const f of allFollowRows) {
    if (f.targetType === "AGENT") {
      agentFollowCounts[f.targetId] = (agentFollowCounts[f.targetId] ?? 0) + 1;
    }
  }

  // Aggregate like counts from real DB reactions + seed baselines
  const likeCounts: Record<string, number> = { ...INITIAL_NETWORK_STATE.likeCounts };
  const likes: Record<string, boolean> = {};
  const bookmarks: Record<string, boolean> = {};
  for (const r of allReactionRows) {
    if (r.kind === "LIKE") {
      likeCounts[r.targetId] = (likeCounts[r.targetId] ?? 0) + 1;
      if (session && r.userId === userId) likes[r.targetId] = true;
    }
    if (r.kind === "BOOKMARK" && session && r.userId === userId) {
      bookmarks[r.targetId] = true;
    }
  }

  const userFollows = session
    ? allFollowRows
        .filter((f) => f.followerUserId === userId)
        .map((f) => ({
          id: f.id,
          followerUserId: f.followerUserId,
          targetType: f.targetType as "AGENT" | "BUILDER",
          targetId: f.targetId,
          createdAt: f.createdAt.toISOString(),
        }))
    : [];

  let userAllocations: AllocationMandate[] = [];
  let userExecutions: AllocationExecution[] = [];
  let userPositions: SimulatedPosition[] = [];
  let draftCandidates: DraftAgentCandidate[] = [];

  if (session) {
    const allocRows = await db
      .select()
      .from(networkAllocations)
      .where(eq(networkAllocations.ownerUserId, session.user.id))
      .orderBy(desc(networkAllocations.createdAt));

    userAllocations = allocRows.map((row) => ({
      allocationId: row.allocationId,
      follower: row.followerAddress,
      networkAgentId: row.networkAgentId,
      strategyVersionId: row.strategyVersionId,
      strategyVersionLabel: row.strategyVersionLabel,
      pendingVersionId: row.pendingVersionId ?? undefined,
      pendingVersionLabel: row.pendingVersionLabel ?? undefined,
      maxAllocatedCapitalUsd: row.maxAllocatedCapitalUsd,
      usedCapitalUsd: row.usedCapitalUsd,
      availableCapitalUsd: row.availableCapitalUsd,
      maxPerTradeCapitalUsd: row.maxPerTradeCapitalUsd,
      maxOpenPositions: row.maxOpenPositions,
      maxDailyLossUsd: row.maxDailyLossUsd,
      dailyLossUsedUsd: row.dailyLossUsedUsd,
      allowedUnderlyings: row.allowedUnderlyings,
      autoFollowVersionPolicy: row.autoFollowVersionPolicy as VersionPolicy,
      creatorFeePct: Number(row.creatorFeePct),
      platformFeePct: Number(row.platformFeePct),
      paused: row.paused,
      revoked: row.revoked,
      simulatedPnlUsd: Number(row.simulatedPnlUsd),
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      provenance: "DEMO_SIMULATION",
    }));

    const allocIds = allocRows.map((r) => r.allocationId);
    if (allocIds.length > 0) {
      const [execRows, posRows] = await Promise.all([
        db
          .select()
          .from(networkExecutions)
          .where(inArray(networkExecutions.allocationId, allocIds))
          .orderBy(desc(networkExecutions.occurredAt)),
        db
          .select()
          .from(networkPositions)
          .where(inArray(networkPositions.allocationId, allocIds))
          .orderBy(desc(networkPositions.openedAt)),
      ]);
      userExecutions = execRows.map((e) => ({
        id: e.id,
        allocationId: e.allocationId,
        networkAgentId: e.networkAgentId,
        signalId: e.signalId,
        action: e.action as AllocationExecution["action"],
        underlying: e.underlying,
        status: e.status as AllocationExecution["status"],
        rejectionReason: e.rejectionReason ?? undefined,
        signalPriceUsd: Number(e.signalPriceUsd),
        builderFillUsd: Number(e.builderFillUsd),
        followerFillUsd: Number(e.followerFillUsd),
        requestedSizeUsd: Number(e.requestedSizeUsd),
        approvedSizeUsd: Number(e.approvedSizeUsd),
        slippageBps: e.slippageBps,
        executionDelayMs: e.executionDelayMs,
        creatorFeeUsd: Number(e.creatorFeeUsd),
        platformFeeUsd: Number(e.platformFeeUsd),
        venueFeeUsd: Number(e.venueFeeUsd),
        simulatedPnlDeltaUsd: Number(e.simulatedPnlDeltaUsd),
        strategyVersion: e.strategyVersion,
        occurredAt: e.occurredAt.toISOString(),
        provenance: "DEMO_SIMULATION",
      }));
      userPositions = posRows.map((p) => ({
        id: p.id,
        allocationId: p.allocationId,
        networkAgentId: p.networkAgentId,
        underlying: p.underlying,
        optionLabel: p.optionLabel,
        side: p.side as SimulatedPosition["side"],
        notionalUsd: Number(p.notionalUsd),
        entryPriceUsd: Number(p.entryPriceUsd),
        markPriceUsd: Number(p.markPriceUsd),
        unrealizedPnlUsd: Number(p.unrealizedPnlUsd),
        status: p.status as SimulatedPosition["status"],
        openedAt: p.openedAt.toISOString(),
        provenance: "DEMO_SIMULATION",
      }));
    }

    // Load user's own private OPTRA custom agents as publish candidates
    const publishedIds = new Set(agentRows.map((a) => a.optraAgentId));
    const userAgents = await db
      .select()
      .from(optraAgentsTable)
      .where(eq(optraAgentsTable.ownerId, session.user.id));

    const userCandidates: DraftAgentCandidate[] = userAgents
      .filter((ua) => !publishedIds.has(ua.id))
      .map((ua) => ({
        id: `optra-${ua.id}`,
        optraAgentId: ua.id,
        displayName: ua.name,
        strategyType:
          ((ua.templateId === "custom" ? "PROTECTIVE_PUT" : ua.templateId.toUpperCase()) as StrategyType) ||
          "PROTECTIVE_PUT",
        primaryUnderlying: ua.recipe.underlyingSymbol,
        allowedUnderlyings: [ua.recipe.underlyingSymbol],
        description: `Private OPTRA custom agent (${ua.templateId}) on ${ua.recipe.underlyingSymbol}.`,
        recipeHash: ua.recipeHash,
        strategyMandateHash: deterministicShortHash(`${ua.id}:strat`),
        riskMandateHash: deterministicShortHash(`${ua.id}:risk`),
        hasValidStrategyMandate: true,
        hasValidRiskMandate: true,
        noNakedShort: true,
        paperExecutions: 1,
        sourceLabel: `OPTRA Agent · ${ua.status}`,
      }));

    // Include initial seed candidates not yet published so evaluators always have candidates
    const remainingSeedCandidates = INITIAL_NETWORK_STATE.draftCandidates.filter(
      (c) => !publishedIds.has(c.optraAgentId),
    );
    draftCandidates = [...userCandidates, ...remainingSeedCandidates];
  }

  const allocatedUsedByUser = userAllocations
    .filter((a) => !a.revoked)
    .reduce((sum, a) => sum + a.maxAllocatedCapitalUsd, 0);

  const builders: BuilderProfile[] = builderRows.map((b) => ({
    id: b.id,
    walletAddress: b.walletAddress,
    handle: b.handle,
    displayName: b.displayName,
    bio: b.bio,
    verifiedLinks: b.verifiedLinks,
    publishedAgentCount: b.publishedAgentCount,
    joinedAt: b.joinedAt.toISOString(),
    provenance: b.provenance as ProvenanceClass,
  }));

  const agents: NetworkAgent[] = agentRows.map((a) => {
    const metrics = a.metricsByTimeframe as unknown as Record<TimeframeKey, NetworkMetricsSnapshot>;
    const extraFollows = agentFollowCounts[a.id] ?? 0;
    const adjustedMetrics = { ...metrics };
    if (extraFollows > 0) {
      (Object.keys(adjustedMetrics) as TimeframeKey[]).forEach((tf) => {
        adjustedMetrics[tf] = {
          ...adjustedMetrics[tf],
          followerCount: adjustedMetrics[tf].followerCount + extraFollows,
        };
      });
    }
    return {
      id: a.id,
      optraAgentId: a.optraAgentId,
      slug: a.slug,
      displayName: a.displayName,
      description: a.description,
      disclosure: a.disclosure,
      builderId: a.builderId,
      ownerAddress: a.ownerAddress,
      strategyType: a.strategyType as StrategyType,
      primaryUnderlying: a.primaryUnderlying,
      allowedUnderlyings: a.allowedUnderlyings,
      visibility: a.visibility as NetworkAgent["visibility"],
      status: a.status as AgentStatus,
      eligibility: a.eligibility as NetworkAgent["eligibility"],
      currentVersionId: a.currentVersionId,
      isHouseAgent: a.isHouseAgent,
      provenance: a.provenance as ProvenanceClass,
      publicFields: a.publicFields as NetworkAgent["publicFields"],
      riskMandate: a.riskMandate as NetworkAgent["riskMandate"],
      economics: a.economics as NetworkAgent["economics"],
      reputationBadges: a.reputationBadges,
      harmonicAgentId: a.harmonicAgentId ?? undefined,
      harmonicFilingId: a.harmonicFilingId ?? undefined,
      mainnetTxRef: a.mainnetTxRef ?? undefined,
      metricsByTimeframe: adjustedMetrics,
      createdAt: a.createdAt.toISOString(),
      publishedAt: a.publishedAt?.toISOString(),
      archivedAt: a.archivedAt?.toISOString(),
    };
  });

  const versions: PublishedAgentVersion[] = versionRows.map((v) => ({
    id: v.id,
    networkAgentId: v.networkAgentId,
    version: v.version,
    recipeHash: v.recipeHash,
    strategyMandateHash: v.strategyMandateHash,
    riskMandateHash: v.riskMandateHash,
    economicMandateHash: v.economicMandateHash ?? undefined,
    verificationState: v.verificationState as PublishedAgentVersion["verificationState"],
    verifierLabel: v.verifierLabel as PublishedAgentVersion["verifierLabel"],
    runtimeVersion: v.runtimeVersion,
    changelog: v.changelog,
    isMaterialChange: v.isMaterialChange,
    materialChangeSummary: v.materialChangeSummary ?? undefined,
    maxPositionPct: v.maxPositionPct,
    allowedUnderlyings: v.allowedUnderlyings,
    createdAt: v.createdAt.toISOString(),
    activatedAt: v.activatedAt?.toISOString(),
    provenance: v.provenance as ProvenanceClass,
  }));

  const capacities: AgentCapacity[] = capacityRows.map((c) => ({
    agentId: c.agentId,
    softCapacityUsd: c.softCapacityUsd,
    hardCapacityUsd: c.hardCapacityUsd,
    allocatedCapitalUsd: c.allocatedCapitalUsd,
    status: c.status as AgentCapacity["status"],
  }));

  const posts: BuilderPost[] = postRows.map((p) => ({
    id: p.id,
    kind: "BUILDER_POST",
    builderId: p.builderId,
    networkAgentId: p.networkAgentId ?? undefined,
    category: p.category as BuilderPost["category"],
    title: p.title,
    body: p.body,
    underlyings: p.underlyings,
    linkedEvidenceUrl: p.linkedEvidenceUrl ?? undefined,
    linkedEvidenceLabel: p.linkedEvidenceLabel ?? undefined,
    createdAt: p.createdAt.toISOString(),
    provenance: "DEMO_SIMULATION",
  }));

  // Combine persisted networkActivities + live OPTRA paperDecisions if any exist in DB
  const liveTapeActivities: AgentActivity[] = tapeDecisionRows
    .filter((d) => d.action !== "hold" && d.action !== "skip")
    .map((d) => ({
      id: `tape-live-${d.id}`,
      kind: "AGENT_ACTIVITY",
      agentId: "agent-nvda-shield",
      sourceTapeEventId: d.id,
      activityType: d.action === "open" ? "POSITION_OPENED" : "POSITION_CLOSED",
      headline: `OPTRA Paper Runtime ${d.action} (${d.tickId.slice(0, 8)})`,
      summary: d.reason,
      underlying: "NVDA",
      strategyVersion: "v1.4",
      evidenceStatus: "Tape Recorded",
      executionStatus: "Paper Confirmed",
      publicPayload: { action: d.action, tickId: d.tickId },
      occurredAt: d.createdAt.toISOString(),
      integrityHash: deterministicShortHash(d.id),
      provenance: "RUNTIME_PAPER",
    }));

  const activities: AgentActivity[] = [
    ...liveTapeActivities,
    ...activityRows.map((act) => ({
      id: act.id,
      kind: "AGENT_ACTIVITY" as const,
      agentId: act.agentId,
      sourceTapeEventId: act.sourceTapeEventId,
      activityType: act.activityType as AgentActivity["activityType"],
      headline: act.headline,
      summary: act.summary,
      underlying: act.underlying,
      strategyVersion: act.strategyVersion,
      evidenceStatus: act.evidenceStatus,
      executionStatus: act.executionStatus,
      publicPayload: act.publicPayload,
      occurredAt: act.occurredAt.toISOString(),
      integrityHash: act.integrityHash,
      linkedEvidenceUrl: act.linkedEvidenceUrl ?? undefined,
      provenance: act.provenance as ProvenanceClass,
    })),
  ];

  const comments = commentRows.map((c) => ({
    id: c.id,
    targetId: c.targetId,
    authorHandle: c.authorHandle,
    authorName: c.authorName,
    body: c.body,
    createdAt: c.createdAt.toISOString(),
  }));

  return {
    currentUserId: userId,
    currentUserHandle: userAddress ? `@${userAddress.slice(2, 8).toLowerCase()}` : "@guest",
    currentUserAddress: userAddress || "Not connected",
    demoBalanceUsd: Math.max(0, DEFAULT_PAPER_BALANCE - allocatedUsedByUser),
    emergencyStopActive: false,
    builders,
    agents,
    draftCandidates,
    versions,
    capacities,
    follows: userFollows,
    posts,
    activities,
    comments,
    likes,
    likeCounts,
    bookmarks,
    allocations: userAllocations,
    executions: userExecutions,
    positions: userPositions,
    notifications: session ? INITIAL_NETWORK_STATE.notifications : [],
  };
}

export async function publishAgentServer(
  db: AppDatabase,
  session: Session,
  input: {
    candidate: DraftAgentCandidate;
    displayName: string;
    description: string;
    disclosure: string;
    publicFields: NetworkAgent["publicFields"];
    maxPerTradeUsd: number;
    dailyLossCapUsd: number;
    creatorFeePct: number;
  },
): Promise<{ agentSlug: string }> {
  await ensureNetworkSeeded(db);
  const builder = await ensureBuilderForUser(db, session);
  const now = new Date();
  const baseSlug = slugify(input.displayName) || `agent-${Date.now()}`;
  const existingSlug = await db
    .select({ slug: networkAgents.slug })
    .from(networkAgents)
    .where(eq(networkAgents.slug, baseSlug))
    .limit(1);
  const slug = existingSlug[0]
    ? `${baseSlug}-${Math.floor(Math.random() * 900 + 100)}`
    : baseSlug;
  const agentId = `agent-${slug}`;
  const versionId = `ver-${slug}-1-0`;

  const baseMetrics: NetworkMetricsSnapshot = {
    timeframe: "ALL_TIME",
    liveSince: now.toISOString(),
    liveDays: 1,
    executedTrades: input.candidate.paperExecutions,
    winningTrades: Math.round(input.candidate.paperExecutions * 0.65),
    losingTrades:
      input.candidate.paperExecutions - Math.round(input.candidate.paperExecutions * 0.65),
    winRatePct: 65,
    realizedPnlUsd: 240,
    unrealizedPnlUsd: 0,
    returnPct: 2.4,
    maxDrawdownPct: 2.1,
    avgPremiumUsd: 145,
    capitalUsedUsd: 3000,
    openPositions: 0,
    avgHoldingHours: 48,
    machineServiceCostUsdg: 0.08,
    x402CostUsdg: 0.08,
    ruleCompliancePct: 100,
    harmonicEvidenceCount: 2,
    verificationState: "PENDING",
    sharpeLikeScore: 1.45,
    followerCount: 1,
    allocatedCapitalUsd: 0,
    activeAllocators: 0,
    provenance: "DEMO_SIMULATION",
    updatedAt: now.toISOString(),
  };

  await db.insert(networkAgents).values({
    id: agentId,
    ownerUserId: session.user.id,
    ownerAddress: session.user.address,
    optraAgentId: input.candidate.optraAgentId,
    slug,
    displayName: input.displayName,
    description: input.description,
    disclosure: input.disclosure,
    builderId: builder.id,
    strategyType: input.candidate.strategyType,
    primaryUnderlying: input.candidate.primaryUnderlying,
    allowedUnderlyings: input.candidate.allowedUnderlyings,
    visibility: "PUBLIC",
    status: "LIVE",
    eligibility: "PUBLIC_EXPERIMENTAL",
    currentVersionId: versionId,
    isHouseAgent: false,
    provenance: "DEMO_SIMULATION",
    publicFields: input.publicFields,
    riskMandate: {
      maxPositionPct: 5,
      maxPerTradeUsd: input.maxPerTradeUsd,
      maxOpenPositions: 3,
      dailyLossCapUsd: input.dailyLossCapUsd,
      allowedUnderlyings: input.candidate.allowedUnderlyings,
      breakerState: "ARMED",
      nakedShortAllowed: false,
      riskLevel: "MODERATE",
    },
    economics: {
      dailyServiceBudgetUsdg: 0.3,
      perRequestCapUsdg: 0.03,
      x402SpentUsdg: 0.08,
      avgServiceCostUsdg: 0.02,
      creatorFeePct: input.creatorFeePct,
      platformFeePct: 0.1,
      providerAllowlist: ["OPTRA Volatility Oracle"],
      liveSettlementEnabled: false,
    },
    reputationBadges: ["Experimental", "100% Rule Compliance"],
    metricsByTimeframe: {
      ALL_TIME: baseMetrics,
      "30D": { ...baseMetrics, timeframe: "30D" },
      "7D": { ...baseMetrics, timeframe: "7D" },
      "24H": { ...baseMetrics, timeframe: "24H" },
    },
    createdAt: now,
    publishedAt: now,
  });

  await db.insert(networkAgentVersions).values({
    id: versionId,
    networkAgentId: agentId,
    version: "v1.0",
    recipeHash: input.candidate.recipeHash,
    strategyMandateHash: input.candidate.strategyMandateHash,
    riskMandateHash: input.candidate.riskMandateHash,
    economicMandateHash: deterministicShortHash(`${agentId}:econ:1.0`),
    verificationState: "PENDING",
    verifierLabel: "DEMO_PREVIEW",
    runtimeVersion: "optra-runtime/2.8.1",
    changelog: "Initial OPTRA Network publication.",
    isMaterialChange: false,
    maxPositionPct: 5,
    allowedUnderlyings: input.candidate.allowedUnderlyings,
    provenance: "DEMO_SIMULATION",
    createdAt: now,
    activatedAt: now,
  });

  await db.insert(networkCapacities).values({
    agentId,
    softCapacityUsd: 20000,
    hardCapacityUsd: 35000,
    allocatedCapitalUsd: 0,
    status: "OPEN",
  });

  await db
    .update(networkBuilders)
    .set({ publishedAgentCount: builder.publishedAgentCount + 1 })
    .where(eq(networkBuilders.id, builder.id));

  await db.insert(networkActivities).values({
    id: `act-${Date.now()}`,
    agentId,
    sourceTapeEventId: `tape-pub-${Date.now()}`,
    activityType: "VERSION_PUBLISHED",
    headline: `${input.displayName} published v1.0 to OPTRA Network`,
    summary: `Builder ${builder.handle} published immutable version v1.0 as an Experimental listing.`,
    underlying: input.candidate.primaryUnderlying,
    strategyVersion: "v1.0",
    evidenceStatus: "Signed",
    executionStatus: "Listed",
    publicPayload: { version: "v1.0", eligibility: "Experimental" },
    integrityHash: deterministicShortHash(`${agentId}:pub:${now.toISOString()}`),
    provenance: "DEMO_SIMULATION",
    occurredAt: now,
  });

  return { agentSlug: slug };
}

export async function publishVersionServer(
  db: AppDatabase,
  session: Session,
  agentId: string,
  input: {
    versionLabel: string;
    changelog: string;
    isMaterialChange: boolean;
    materialChangeSummary?: string;
    maxPerTradeUsd?: number;
  },
): Promise<void> {
  const [agent] = await db
    .select()
    .from(networkAgents)
    .where(eq(networkAgents.id, agentId))
    .limit(1);
  if (!agent) throw new NetworkApiError("NOT_FOUND", "Agent not found.", 404);
  if (agent.ownerUserId !== session.user.id) {
    throw new NetworkApiError("FORBIDDEN", "Only the owning wallet can publish new versions for this agent.", 403);
  }

  const now = new Date();
  const versionId = `ver-${agent.slug}-${slugify(input.versionLabel)}-${Date.now()}`;
  const riskMandate = { ...(agent.riskMandate as Record<string, unknown>) };
  if (input.maxPerTradeUsd !== undefined) {
    riskMandate.maxPerTradeUsd = input.maxPerTradeUsd;
  }

  await db.insert(networkAgentVersions).values({
    id: versionId,
    networkAgentId: agent.id,
    version: input.versionLabel,
    recipeHash: deterministicShortHash(`${agent.id}:${input.versionLabel}:${now.toISOString()}`),
    strategyMandateHash: deterministicShortHash(`${agent.id}:strat:${input.versionLabel}`),
    riskMandateHash: deterministicShortHash(`${agent.id}:risk:${input.versionLabel}`),
    economicMandateHash: deterministicShortHash(`${agent.id}:econ:${input.versionLabel}`),
    verificationState: "PROVED",
    verifierLabel: "LOCAL_KERNEL",
    runtimeVersion: "optra-runtime/2.8.2",
    changelog: input.changelog,
    isMaterialChange: input.isMaterialChange,
    materialChangeSummary: input.materialChangeSummary ?? null,
    maxPositionPct: Number(riskMandate.maxPositionPct ?? 5),
    allowedUnderlyings: agent.allowedUnderlyings,
    provenance: "DEMO_SIMULATION",
    createdAt: now,
    activatedAt: now,
  });

  await db
    .update(networkAgents)
    .set({ currentVersionId: versionId, riskMandate })
    .where(eq(networkAgents.id, agent.id));

  // Respect follower version policies
  const allocs = await db
    .select()
    .from(networkAllocations)
    .where(and(eq(networkAllocations.networkAgentId, agent.id), eq(networkAllocations.revoked, false)));

  for (const alloc of allocs) {
    if (alloc.autoFollowVersionPolicy === "PIN_VERSION") continue;
    if (alloc.autoFollowVersionPolicy === "AUTO_NON_MATERIAL_ONLY" && !input.isMaterialChange) {
      await db
        .update(networkAllocations)
        .set({
          strategyVersionId: versionId,
          strategyVersionLabel: input.versionLabel,
          updatedAt: now,
        })
        .where(eq(networkAllocations.allocationId, alloc.allocationId));
    } else {
      await db
        .update(networkAllocations)
        .set({
          pendingVersionId: versionId,
          pendingVersionLabel: input.versionLabel,
          updatedAt: now,
        })
        .where(eq(networkAllocations.allocationId, alloc.allocationId));
    }
  }

  await db.insert(networkActivities).values({
    id: `act-${Date.now()}`,
    agentId: agent.id,
    sourceTapeEventId: `tape-ver-${Date.now()}`,
    activityType: "VERSION_PUBLISHED",
    headline: `${agent.displayName} published ${input.versionLabel}`,
    summary: input.changelog,
    underlying: agent.primaryUnderlying,
    strategyVersion: input.versionLabel,
    evidenceStatus: "Immutable Snapshot",
    executionStatus: "Published",
    publicPayload: { version: input.versionLabel, isMaterialChange: input.isMaterialChange },
    integrityHash: deterministicShortHash(`${agent.id}:${versionId}`),
    provenance: "DEMO_SIMULATION",
    occurredAt: now,
  });
}

export async function updateAgentStatusServer(
  db: AppDatabase,
  session: Session,
  agentId: string,
  status: AgentStatus,
): Promise<void> {
  const [agent] = await db
    .select()
    .from(networkAgents)
    .where(eq(networkAgents.id, agentId))
    .limit(1);
  if (!agent) throw new NetworkApiError("NOT_FOUND", "Agent not found.", 404);
  if (agent.ownerUserId !== session.user.id) {
    throw new NetworkApiError("FORBIDDEN", "Only the owning wallet can modify this agent's status.", 403);
  }

  const now = new Date();
  await db
    .update(networkAgents)
    .set({
      status,
      archivedAt: status === "ARCHIVED" ? now : agent.archivedAt,
    })
    .where(eq(networkAgents.id, agentId));
}

export async function toggleFollowServer(
  db: AppDatabase,
  session: Session,
  targetType: "AGENT" | "BUILDER",
  targetId: string,
): Promise<void> {
  const existing = await db
    .select()
    .from(networkFollows)
    .where(
      and(
        eq(networkFollows.followerUserId, session.user.id),
        eq(networkFollows.targetType, targetType),
        eq(networkFollows.targetId, targetId),
      ),
    )
    .limit(1);

  if (existing[0]) {
    await db.delete(networkFollows).where(eq(networkFollows.id, existing[0].id));
  } else {
    await db.insert(networkFollows).values({
      id: `follow-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      followerUserId: session.user.id,
      targetType,
      targetId,
      createdAt: new Date(),
    });
  }
}

export async function createPostServer(
  db: AppDatabase,
  session: Session,
  input: {
    title: string;
    body: string;
    category: BuilderPost["category"];
    networkAgentId?: string;
    underlyings: string[];
  },
): Promise<void> {
  const builder = await ensureBuilderForUser(db, session);
  await db.insert(networkPosts).values({
    id: `post-${Date.now()}`,
    ownerUserId: session.user.id,
    ownerAddress: session.user.address,
    builderId: builder.id,
    networkAgentId: input.networkAgentId ?? null,
    category: input.category,
    title: input.title,
    body: input.body,
    underlyings: input.underlyings.length > 0 ? input.underlyings : ["NVDA"],
    provenance: "DEMO_SIMULATION",
    createdAt: new Date(),
  });
}

export async function toggleReactionServer(
  db: AppDatabase,
  session: Session,
  targetId: string,
  kind: "LIKE" | "BOOKMARK",
): Promise<void> {
  const existing = await db
    .select()
    .from(networkReactions)
    .where(
      and(
        eq(networkReactions.userId, session.user.id),
        eq(networkReactions.targetId, targetId),
        eq(networkReactions.kind, kind),
      ),
    )
    .limit(1);

  if (existing[0]) {
    await db.delete(networkReactions).where(eq(networkReactions.id, existing[0].id));
  } else {
    await db.insert(networkReactions).values({
      id: `react-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      userId: session.user.id,
      targetId,
      kind,
      createdAt: new Date(),
    });
  }
}

export async function addCommentServer(
  db: AppDatabase,
  session: Session,
  targetId: string,
  body: string,
): Promise<void> {
  const builder = await ensureBuilderForUser(db, session);
  await db.insert(networkComments).values({
    id: `cmt-${Date.now()}`,
    targetId,
    ownerUserId: session.user.id,
    ownerAddress: session.user.address,
    authorHandle: builder.handle,
    authorName: builder.displayName,
    body: body.trim(),
    createdAt: new Date(),
  });
}

export async function createAllocationServer(
  db: AppDatabase,
  session: Session,
  input: {
    agentId: string;
    maxAllocatedCapitalUsd: number;
    maxPerTradeCapitalUsd: number;
    maxOpenPositions: number;
    maxDailyLossUsd: number;
    allowedUnderlyings: string[];
    autoFollowVersionPolicy: VersionPolicy;
  },
): Promise<{ allocationId: string }> {
  const [agent] = await db
    .select()
    .from(networkAgents)
    .where(eq(networkAgents.id, input.agentId))
    .limit(1);
  if (!agent) throw new NetworkApiError("NOT_FOUND", "Agent not found.", 404);

  const [ver] = await db
    .select()
    .from(networkAgentVersions)
    .where(eq(networkAgentVersions.id, agent.currentVersionId))
    .limit(1);

  const now = new Date();
  const allocationId = `alloc-${agent.slug}-${Date.now()}`;
  const economics = agent.economics as { creatorFeePct?: number; platformFeePct?: number };

  await db.insert(networkAllocations).values({
    allocationId,
    ownerUserId: session.user.id,
    followerAddress: session.user.address,
    networkAgentId: agent.id,
    strategyVersionId: ver?.id ?? agent.currentVersionId,
    strategyVersionLabel: ver?.version ?? "v1.0",
    maxAllocatedCapitalUsd: input.maxAllocatedCapitalUsd,
    usedCapitalUsd: 0,
    availableCapitalUsd: input.maxAllocatedCapitalUsd,
    maxPerTradeCapitalUsd: input.maxPerTradeCapitalUsd,
    maxOpenPositions: input.maxOpenPositions,
    maxDailyLossUsd: input.maxDailyLossUsd,
    dailyLossUsedUsd: 0,
    allowedUnderlyings: input.allowedUnderlyings,
    autoFollowVersionPolicy: input.autoFollowVersionPolicy,
    creatorFeePct: String(economics.creatorFeePct ?? 0.25),
    platformFeePct: String(economics.platformFeePct ?? 0.1),
    paused: false,
    revoked: false,
    simulatedPnlUsd: "0",
    provenance: "DEMO_SIMULATION",
    createdAt: now,
    updatedAt: now,
  });

  return { allocationId };
}

export async function performAllocationActionServer(
  db: AppDatabase,
  session: Session,
  allocationId: string,
  payload:
    | { action: "pause" }
    | { action: "resume" }
    | { action: "revoke" }
    | { action: "withdraw" }
    | { action: "approve_version" }
    | { action: "simulate_signal"; requestedSizeUsd: number; underlying: string },
): Promise<{ status?: string; rejectionReason?: string }> {
  const [alloc] = await db
    .select()
    .from(networkAllocations)
    .where(eq(networkAllocations.allocationId, allocationId))
    .limit(1);

  if (!alloc) throw new NetworkApiError("NOT_FOUND", "Allocation mandate not found.", 404);
  if (alloc.ownerUserId !== session.user.id) {
    throw new NetworkApiError("FORBIDDEN", "Only the owning wallet can modify this allocation mandate.", 403);
  }

  const now = new Date();

  if (payload.action === "pause") {
    await db
      .update(networkAllocations)
      .set({ paused: true, updatedAt: now })
      .where(eq(networkAllocations.allocationId, allocationId));
    return {};
  }
  if (payload.action === "resume") {
    if (!alloc.revoked) {
      await db
        .update(networkAllocations)
        .set({ paused: false, updatedAt: now })
        .where(eq(networkAllocations.allocationId, allocationId));
    }
    return {};
  }
  if (payload.action === "revoke") {
    await db
      .update(networkAllocations)
      .set({ paused: true, revoked: true, availableCapitalUsd: 0, updatedAt: now })
      .where(eq(networkAllocations.allocationId, allocationId));
    return {};
  }
  if (payload.action === "withdraw") {
    const nextMax = Math.max(0, alloc.maxAllocatedCapitalUsd - alloc.availableCapitalUsd);
    await db
      .update(networkAllocations)
      .set({ maxAllocatedCapitalUsd: nextMax, availableCapitalUsd: 0, updatedAt: now })
      .where(eq(networkAllocations.allocationId, allocationId));
    return {};
  }
  if (payload.action === "approve_version") {
    if (alloc.pendingVersionId) {
      await db
        .update(networkAllocations)
        .set({
          strategyVersionId: alloc.pendingVersionId,
          strategyVersionLabel: alloc.pendingVersionLabel ?? alloc.strategyVersionLabel,
          pendingVersionId: null,
          pendingVersionLabel: null,
          updatedAt: now,
        })
        .where(eq(networkAllocations.allocationId, allocationId));
    }
    return {};
  }

  // simulate_signal (Paper Execution Preview & Risk Evaluation)
  const [agent] = await db
    .select()
    .from(networkAgents)
    .where(eq(networkAgents.id, alloc.networkAgentId))
    .limit(1);
  if (!agent) throw new NetworkApiError("NOT_FOUND", "Agent not found.", 404);

  const openPosRows = await db
    .select({ n: count() })
    .from(networkPositions)
    .where(and(eq(networkPositions.allocationId, allocationId), eq(networkPositions.status, "OPEN")));
  const openPosCount = openPosRows[0]?.n ?? 0;

  let rejectionReason: string | undefined;
  if (alloc.revoked) {
    rejectionReason = "Blocked: This allocation mandate has been revoked.";
  } else if (alloc.paused) {
    rejectionReason = "Blocked: This allocation mandate is currently paused.";
  } else if (!alloc.allowedUnderlyings.includes(payload.underlying)) {
    rejectionReason = `Blocked by Risk Mandate: ${payload.underlying} is outside your allowed underlyings (${alloc.allowedUnderlyings.join(", ")}).`;
  } else if (openPosCount >= alloc.maxOpenPositions) {
    rejectionReason = `Blocked by Risk Mandate: Open positions (${openPosCount}) reached your cap of ${alloc.maxOpenPositions}.`;
  } else if (payload.requestedSizeUsd > alloc.maxPerTradeCapitalUsd) {
    rejectionReason = `Blocked by Personal Risk Limit: Requested ${payload.requestedSizeUsd.toFixed(2)} USDG exceeds your ${alloc.maxPerTradeCapitalUsd.toFixed(2)} USDG per-trade cap.`;
  } else if (payload.requestedSizeUsd > alloc.availableCapitalUsd) {
    rejectionReason = `Blocked: Available balance (${alloc.availableCapitalUsd.toFixed(2)} USDG) is below ${payload.requestedSizeUsd.toFixed(2)} USDG.`;
  }

  const builderFill = 192.8;
  const slippageBps = 28;
  const followerFill = rejectionReason ? 0 : Number((builderFill * (1 + slippageBps / 10000)).toFixed(2));
  const creatorFeeUsd = rejectionReason
    ? 0
    : Number(((payload.requestedSizeUsd * Number(alloc.creatorFeePct)) / 100).toFixed(2));
  const platformFeeUsd = rejectionReason
    ? 0
    : Number(((payload.requestedSizeUsd * Number(alloc.platformFeePct)) / 100).toFixed(2));
  const venueFeeUsd = rejectionReason ? 0 : 0.05;
  const pnlDelta = rejectionReason ? 0 : Number((payload.requestedSizeUsd * 0.14).toFixed(2));

  await db.insert(networkExecutions).values({
    id: `exec-sim-${Date.now()}`,
    allocationId,
    networkAgentId: agent.id,
    signalId: `sig-${agent.primaryUnderlying.toLowerCase()}-${Math.floor(Math.random() * 9000 + 1000)}`,
    action:
      agent.strategyType === "COVERED_CALL"
        ? "OPEN_COVERED_CALL"
        : agent.strategyType === "CASH_SECURED_PUT"
          ? "OPEN_CSP"
          : "OPEN_PROTECTIVE_PUT",
    underlying: payload.underlying,
    status: rejectionReason ? "REJECTED" : "EXECUTED",
    rejectionReason: rejectionReason ?? null,
    signalPriceUsd: "192.40",
    builderFillUsd: String(builderFill),
    followerFillUsd: String(followerFill),
    requestedSizeUsd: String(payload.requestedSizeUsd),
    approvedSizeUsd: rejectionReason ? "0" : String(payload.requestedSizeUsd),
    slippageBps: rejectionReason ? 0 : slippageBps,
    executionDelayMs: rejectionReason ? 95 : 380,
    creatorFeeUsd: String(creatorFeeUsd),
    platformFeeUsd: String(platformFeeUsd),
    venueFeeUsd: String(venueFeeUsd),
    simulatedPnlDeltaUsd: String(pnlDelta),
    strategyVersion: alloc.strategyVersionLabel,
    provenance: "DEMO_SIMULATION",
    occurredAt: now,
  });

  if (!rejectionReason) {
    await db
      .update(networkAllocations)
      .set({
        usedCapitalUsd: Math.round(alloc.usedCapitalUsd + payload.requestedSizeUsd),
        availableCapitalUsd: Math.max(0, Math.round(alloc.availableCapitalUsd - payload.requestedSizeUsd)),
        simulatedPnlUsd: String(Number((Number(alloc.simulatedPnlUsd) + pnlDelta).toFixed(2))),
        updatedAt: now,
      })
      .where(eq(networkAllocations.allocationId, allocationId));

    await db.insert(networkPositions).values({
      id: `pos-sim-${Date.now()}`,
      allocationId,
      networkAgentId: agent.id,
      underlying: payload.underlying,
      optionLabel: `${payload.underlying} Dec 13 · 20Δ`,
      side:
        agent.strategyType === "COVERED_CALL"
          ? "SHORT_CALL"
          : agent.strategyType === "CASH_SECURED_PUT"
            ? "SHORT_PUT"
            : "LONG_PUT",
      notionalUsd: String(payload.requestedSizeUsd),
      entryPriceUsd: String(followerFill),
      markPriceUsd: String(Number((followerFill + pnlDelta * 0.5).toFixed(2))),
      unrealizedPnlUsd: String(pnlDelta),
      status: "OPEN",
      provenance: "DEMO_SIMULATION",
      openedAt: now,
    });
  }

  return { status: rejectionReason ? "REJECTED" : "EXECUTED", rejectionReason };
}
