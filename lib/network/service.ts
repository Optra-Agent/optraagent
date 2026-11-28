import { INITIAL_NETWORK_STATE } from "./seed";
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
  NetworkNotification,
  NetworkStoreState,
  PublishedAgentVersion,
  TimeframeKey,
  VersionPolicy,
} from "./types";

export const NETWORK_STORAGE_KEY = "optra.network.preview.v1";

export type ListingSortKey =
  | "FEATURED"
  | "RISK_ADJUSTED"
  | "MOST_VERIFIED"
  | "MOST_FOLLOWED"
  | "MOST_ACTIVE"
  | "NEWEST";

export type RankedAgent = {
  agent: NetworkAgent;
  score: number;
  explanation: string;
};

export function cloneInitialNetworkState(): NetworkStoreState {
  return JSON.parse(JSON.stringify(INITIAL_NETWORK_STATE)) as NetworkStoreState;
}

export function loadNetworkState(): NetworkStoreState {
  if (typeof window === "undefined") return cloneInitialNetworkState();
  try {
    const raw = window.localStorage.getItem(NETWORK_STORAGE_KEY);
    if (!raw) return cloneInitialNetworkState();
    const parsed = JSON.parse(raw) as Partial<NetworkStoreState>;
    if (!parsed || !Array.isArray(parsed.agents) || !Array.isArray(parsed.builders)) {
      return cloneInitialNetworkState();
    }
    return {
      ...cloneInitialNetworkState(),
      ...parsed,
    };
  } catch {
    return cloneInitialNetworkState();
  }
}

export function saveNetworkState(state: NetworkStoreState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(NETWORK_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors in preview mode.
  }
}

export function getCanonicalMetrics(
  agent: NetworkAgent,
  timeframe: TimeframeKey = "ALL_TIME",
): NetworkMetricsSnapshot {
  return agent.metricsByTimeframe[timeframe] ?? agent.metricsByTimeframe.ALL_TIME;
}

export function getBuilderForAgent(
  state: NetworkStoreState,
  agent: NetworkAgent,
): BuilderProfile | undefined {
  return state.builders.find((b) => b.id === agent.builderId);
}

export function getCurrentVersion(
  state: NetworkStoreState,
  agent: NetworkAgent,
): PublishedAgentVersion | undefined {
  return state.versions.find((v) => v.id === agent.currentVersionId);
}

export function getAgentVersions(
  state: NetworkStoreState,
  agentId: string,
): PublishedAgentVersion[] {
  return state.versions
    .filter((v) => v.networkAgentId === agentId)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

export function getAgentCapacity(
  state: NetworkStoreState,
  agentId: string,
): AgentCapacity {
  return (
    state.capacities.find((c) => c.agentId === agentId) ?? {
      agentId,
      softCapacityUsd: 25000,
      hardCapacityUsd: 40000,
      allocatedCapitalUsd: 0,
      status: "OPEN",
    }
  );
}

export function isFollowingAgent(
  state: NetworkStoreState,
  agentId: string,
): boolean {
  return state.follows.some(
    (f) =>
      f.followerUserId === state.currentUserId &&
      f.targetType === "AGENT" &&
      f.targetId === agentId,
  );
}

export function isFollowingBuilder(
  state: NetworkStoreState,
  builderId: string,
): boolean {
  return state.follows.some(
    (f) =>
      f.followerUserId === state.currentUserId &&
      f.targetType === "BUILDER" &&
      f.targetId === builderId,
  );
}

export function rankAgentsDeterministically(
  agents: readonly NetworkAgent[],
  sort: ListingSortKey,
  timeframe: TimeframeKey = "ALL_TIME",
): RankedAgent[] {
  const scored = agents.map((agent) => {
    const m = getCanonicalMetrics(agent, timeframe);
    const verifiedBonus = m.verificationState === "PROVED" ? 25 : m.verificationState === "PENDING" ? 8 : 0;
    const sampleFactor = Math.min(1, m.executedTrades / 30);

    if (sort === "RISK_ADJUSTED") {
      const score = Number(
        (m.sharpeLikeScore * 20 * sampleFactor + m.ruleCompliancePct * 0.25 - m.maxDrawdownPct * 1.4).toFixed(2),
      );
      return {
        agent,
        score,
        explanation: `Sharpe-like ${m.sharpeLikeScore.toFixed(2)} · Drawdown ${m.maxDrawdownPct.toFixed(1)}% · Sample ${m.executedTrades} trades`,
      };
    }
    if (sort === "MOST_VERIFIED") {
      const score = Number(
        (verifiedBonus + m.harmonicEvidenceCount * 0.6 + m.ruleCompliancePct * 0.3).toFixed(2),
      );
      return {
        agent,
        score,
        explanation: `${m.verificationState} · ${m.harmonicEvidenceCount} Harmonic records · ${m.ruleCompliancePct}% compliance`,
      };
    }
    if (sort === "MOST_FOLLOWED") {
      return {
        agent,
        score: m.followerCount,
        explanation: `${m.followerCount.toLocaleString()} followers · ${m.activeAllocators} demo allocators`,
      };
    }
    if (sort === "MOST_ACTIVE") {
      const score = Number((m.executedTrades + m.harmonicEvidenceCount * 0.5).toFixed(1));
      return {
        agent,
        score,
        explanation: `${m.executedTrades} executions · ${m.liveDays}d live age`,
      };
    }
    if (sort === "NEWEST") {
      const ts = Date.parse(agent.publishedAt ?? agent.createdAt);
      return {
        agent,
        score: ts,
        explanation: `Published ${(agent.publishedAt ?? agent.createdAt).slice(0, 10)}`,
      };
    }
    // FEATURED: balanced multi-dimensional reputation (never raw ROI alone)
    const score = Number(
      (
        verifiedBonus +
        m.sharpeLikeScore * 12 * sampleFactor +
        Math.log10(Math.max(10, m.followerCount)) * 8 +
        m.ruleCompliancePct * 0.2 -
        m.maxDrawdownPct * 0.9
      ).toFixed(2),
    );
    return {
      agent,
      score,
      explanation: `Multi-factor: ${m.verificationState} · ${m.maxDrawdownPct.toFixed(1)}% DD · ${m.executedTrades} execs · ${m.followerCount} followers`,
    };
  });

  return scored.sort((a, b) => b.score - a.score);
}

export function deterministicShortHash(seed: string): string {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const part1 = (h >>> 0).toString(16).padStart(8, "0");
  const part2 = ((h ^ 0x9e3779b9) >>> 0).toString(16).padStart(8, "0");
  return `sha256:${part1}${part2}${part1}${part2}`;
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

export type PublishAgentInput = {
  candidate: DraftAgentCandidate;
  displayName: string;
  description: string;
  disclosure: string;
  publicFields: NetworkAgent["publicFields"];
  maxPerTradeUsd: number;
  dailyLossCapUsd: number;
  creatorFeePct: number;
};

export function publishDraftAgent(
  state: NetworkStoreState,
  input: PublishAgentInput,
): { next: NetworkStoreState; agent: NetworkAgent } {
  const now = new Date().toISOString();
  const baseSlug = slugify(input.displayName) || `agent-${Date.now()}`;
  const slugExists = state.agents.some((a) => a.slug === baseSlug);
  const slug = slugExists ? `${baseSlug}-${Math.floor(Math.random() * 900 + 100)}` : baseSlug;
  const agentId = `agent-${slug}`;
  const versionId = `ver-${slug}-1-0`;

  let builder = state.builders.find((b) => b.walletAddress === state.currentUserAddress);
  const builders = [...state.builders];
  if (!builder) {
    builder = {
      id: `builder-${state.currentUserId}`,
      walletAddress: state.currentUserAddress,
      handle: state.currentUserHandle,
      displayName: "Preview Builder",
      bio: "Independent options agent builder on OPTRA Network Preview.",
      verifiedLinks: [],
      publishedAgentCount: 1,
      joinedAt: now,
      provenance: "DEMO_SIMULATION",
    };
    builders.push(builder);
  } else {
    const idx = builders.findIndex((b) => b.id === builder!.id);
    builders[idx] = { ...builder, publishedAgentCount: builder.publishedAgentCount + 1 };
  }

  const version: PublishedAgentVersion = {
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
    changelog: "Initial Network Preview publication from Forge custom agent.",
    isMaterialChange: false,
    maxPositionPct: 5,
    allowedUnderlyings: input.candidate.allowedUnderlyings,
    createdAt: now,
    activatedAt: now,
    provenance: "DEMO_SIMULATION",
  };

  const baseMetrics: NetworkMetricsSnapshot = {
    timeframe: "ALL_TIME",
    liveSince: now,
    liveDays: 1,
    executedTrades: input.candidate.paperExecutions,
    winningTrades: Math.round(input.candidate.paperExecutions * 0.65),
    losingTrades: input.candidate.paperExecutions - Math.round(input.candidate.paperExecutions * 0.65),
    winRatePct: 65.0,
    realizedPnlUsd: 240.0,
    unrealizedPnlUsd: 0,
    returnPct: 2.4,
    maxDrawdownPct: 2.1,
    avgPremiumUsd: 145.0,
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
    updatedAt: now,
  };

  const agent: NetworkAgent = {
    id: agentId,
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
    reputationBadges: ["PUBLIC EXPERIMENTAL", "100% RULE COMPLIANCE"],
    metricsByTimeframe: {
      ALL_TIME: baseMetrics,
      "30D": { ...baseMetrics, timeframe: "30D" },
      "7D": { ...baseMetrics, timeframe: "7D" },
      "24H": { ...baseMetrics, timeframe: "24H" },
    },
    createdAt: now,
    publishedAt: now,
  };

  const activity: AgentActivity = {
    id: `act-${Date.now()}`,
    kind: "AGENT_ACTIVITY",
    agentId,
    sourceTapeEventId: `tape-pub-${Date.now()}`,
    activityType: "VERSION_PUBLISHED",
    headline: `${agent.displayName} published v1.0 to OPTRA Network`,
    summary: `Builder ${builder.handle} published immutable version v1.0 as an Experimental listing.`,
    underlying: agent.primaryUnderlying,
    strategyVersion: "v1.0",
    evidenceStatus: "Signed",
    executionStatus: "Listed",
    publicPayload: {
      version: "v1.0",
      eligibility: "Experimental",
    },
    occurredAt: now,
    integrityHash: deterministicShortHash(`${agentId}:pub:${now}`),
    provenance: "DEMO_SIMULATION",
  };

  const next: NetworkStoreState = {
    ...state,
    builders,
    agents: [agent, ...state.agents],
    draftCandidates: state.draftCandidates.filter((c) => c.id !== input.candidate.id),
    versions: [version, ...state.versions],
    capacities: [
      ...state.capacities,
      {
        agentId,
        softCapacityUsd: 20000,
        hardCapacityUsd: 35000,
        allocatedCapitalUsd: 0,
        status: "OPEN",
      },
    ],
    activities: [activity, ...state.activities],
    notifications: [
      {
        id: `notif-${Date.now()}`,
        type: "VERSION_PUBLISHED",
        title: `Published ${agent.displayName} (v1.0)`,
        message: "Demo Network Listing created with immutable version snapshot.",
        agentId,
        read: false,
        createdAt: now,
      },
      ...state.notifications,
    ],
  };

  return { next, agent };
}

export function publishNewAgentVersion(
  state: NetworkStoreState,
  input: {
    agentId: string;
    versionLabel: string;
    changelog: string;
    isMaterialChange: boolean;
    materialChangeSummary?: string;
    maxPerTradeUsd?: number;
  },
): NetworkStoreState {
  const now = new Date().toISOString();
  const agent = state.agents.find((a) => a.id === input.agentId);
  if (!agent) return state;

  const versionId = `ver-${agent.slug}-${slugify(input.versionLabel)}-${Date.now()}`;
  const newVersion: PublishedAgentVersion = {
    id: versionId,
    networkAgentId: agent.id,
    version: input.versionLabel,
    recipeHash: deterministicShortHash(`${agent.id}:${input.versionLabel}:${now}`),
    strategyMandateHash: deterministicShortHash(`${agent.id}:strat:${input.versionLabel}`),
    riskMandateHash: deterministicShortHash(`${agent.id}:risk:${input.versionLabel}`),
    economicMandateHash: deterministicShortHash(`${agent.id}:econ:${input.versionLabel}`),
    verificationState: "PROVED",
    verifierLabel: "DEMO_PREVIEW",
    runtimeVersion: "optra-runtime/2.8.2",
    changelog: input.changelog,
    isMaterialChange: input.isMaterialChange,
    materialChangeSummary: input.materialChangeSummary,
    maxPositionPct: agent.riskMandate.maxPositionPct,
    allowedUnderlyings: agent.allowedUnderlyings,
    createdAt: now,
    activatedAt: now,
    provenance: "DEMO_SIMULATION",
  };

  const agents = state.agents.map((a) =>
    a.id === agent.id
      ? {
          ...a,
          currentVersionId: versionId,
          riskMandate:
            input.maxPerTradeUsd !== undefined
              ? { ...a.riskMandate, maxPerTradeUsd: input.maxPerTradeUsd }
              : a.riskMandate,
        }
      : a,
  );

  // Respect follower version policies!
  const allocations = state.allocations.map((alloc) => {
    if (alloc.networkAgentId !== agent.id || alloc.revoked) return alloc;
    if (alloc.autoFollowVersionPolicy === "PIN_VERSION") {
      return alloc;
    }
    if (
      alloc.autoFollowVersionPolicy === "AUTO_NON_MATERIAL_ONLY" &&
      !input.isMaterialChange
    ) {
      return {
        ...alloc,
        strategyVersionId: versionId,
        strategyVersionLabel: input.versionLabel,
        updatedAt: now,
      };
    }
    return {
      ...alloc,
      pendingVersionId: versionId,
      pendingVersionLabel: input.versionLabel,
      updatedAt: now,
    };
  });

  const activity: AgentActivity = {
    id: `act-${Date.now()}`,
    kind: "AGENT_ACTIVITY",
    agentId: agent.id,
    sourceTapeEventId: `tape-ver-${Date.now()}`,
    activityType: "VERSION_PUBLISHED",
    headline: `${agent.displayName} published ${input.versionLabel}${input.isMaterialChange ? " (Material Update)" : ""}`,
    summary: input.changelog,
    underlying: agent.primaryUnderlying,
    strategyVersion: input.versionLabel,
    evidenceStatus: "Immutable Snapshot",
    executionStatus: "Published",
    publicPayload: {
      version: input.versionLabel,
      isMaterialChange: input.isMaterialChange,
    },
    occurredAt: now,
    integrityHash: deterministicShortHash(`${agent.id}:${versionId}`),
    provenance: "DEMO_SIMULATION",
  };

  return {
    ...state,
    agents,
    versions: [newVersion, ...state.versions],
    allocations,
    activities: [activity, ...state.activities],
    notifications: [
      {
        id: `notif-${Date.now()}`,
        type: "VERSION_PUBLISHED",
        title: `${agent.displayName} → ${input.versionLabel}`,
        message: input.isMaterialChange
          ? "Material update requires explicit follower approval before migrating."
          : "New immutable strategy version published.",
        agentId: agent.id,
        read: false,
        createdAt: now,
      },
      ...state.notifications,
    ],
  };
}

export function updateAgentStatus(
  state: NetworkStoreState,
  agentId: string,
  status: AgentStatus,
): NetworkStoreState {
  const now = new Date().toISOString();
  const agent = state.agents.find((a) => a.id === agentId);
  if (!agent) return state;

  const agents = state.agents.map((a) =>
    a.id === agentId
      ? {
          ...a,
          status,
          archivedAt: status === "ARCHIVED" ? now : a.archivedAt,
        }
      : a,
  );

  const activityType =
    status === "PAUSED"
      ? "AGENT_PAUSED"
      : status === "LIVE"
        ? "AGENT_RESUMED"
        : "VERSION_PUBLISHED";

  const activity: AgentActivity = {
    id: `act-${Date.now()}`,
    kind: "AGENT_ACTIVITY",
    agentId,
    sourceTapeEventId: `tape-status-${Date.now()}`,
    activityType,
    headline: `${agent.displayName} status changed to ${status}`,
    summary:
      status === "ARCHIVED"
        ? "Agent archived by builder. Historical versions and performance remain permanently inspectable."
        : `Agent runtime status set to ${status} in Network Preview.`,
    underlying: agent.primaryUnderlying,
    strategyVersion:
      getCurrentVersion(state, agent)?.version ?? "v1.0",
    evidenceStatus: "State Recorded",
    executionStatus: status,
    publicPayload: { status },
    occurredAt: now,
    integrityHash: deterministicShortHash(`${agentId}:${status}:${now}`),
    provenance: "DEMO_SIMULATION",
  };

  return {
    ...state,
    agents,
    activities: [activity, ...state.activities],
  };
}

export function toggleFollowTarget(
  state: NetworkStoreState,
  targetType: "AGENT" | "BUILDER",
  targetId: string,
): NetworkStoreState {
  const exists = state.follows.some(
    (f) =>
      f.followerUserId === state.currentUserId &&
      f.targetType === targetType &&
      f.targetId === targetId,
  );

  const follows = exists
    ? state.follows.filter(
        (f) =>
          !(
            f.followerUserId === state.currentUserId &&
            f.targetType === targetType &&
            f.targetId === targetId
          ),
      )
    : [
        ...state.follows,
        {
          id: `follow-${Date.now()}`,
          followerUserId: state.currentUserId,
          targetType,
          targetId,
          createdAt: new Date().toISOString(),
        },
      ];

  const delta = exists ? -1 : 1;
  const agents =
    targetType === "AGENT"
      ? state.agents.map((a) => {
          if (a.id !== targetId) return a;
          const nextMetrics = { ...a.metricsByTimeframe };
          (Object.keys(nextMetrics) as TimeframeKey[]).forEach((tf) => {
            nextMetrics[tf] = {
              ...nextMetrics[tf],
              followerCount: Math.max(0, nextMetrics[tf].followerCount + delta),
            };
          });
          return { ...a, metricsByTimeframe: nextMetrics };
        })
      : state.agents;

  return { ...state, follows, agents };
}

export function createBuilderPostAction(
  state: NetworkStoreState,
  input: {
    title: string;
    body: string;
    category: BuilderPost["category"];
    networkAgentId?: string;
    underlyings: string[];
  },
): NetworkStoreState {
  const now = new Date().toISOString();
  const builderId = state.builders[0]?.id ?? "builder-optra-house";
  const post: BuilderPost = {
    id: `post-${Date.now()}`,
    kind: "BUILDER_POST",
    builderId,
    networkAgentId: input.networkAgentId,
    category: input.category,
    title: input.title,
    body: input.body,
    underlyings: input.underlyings.length > 0 ? input.underlyings : ["NVDA"],
    createdAt: now,
    provenance: "DEMO_SIMULATION",
  };
  return {
    ...state,
    posts: [post, ...state.posts],
    likeCounts: { ...state.likeCounts, [post.id]: 0 },
  };
}

export type CreateAllocationInput = {
  agentId: string;
  maxAllocatedCapitalUsd: number;
  maxPerTradeCapitalUsd: number;
  maxOpenPositions: number;
  maxDailyLossUsd: number;
  allowedUnderlyings: string[];
  autoFollowVersionPolicy: VersionPolicy;
};

export function createDemoAllocation(
  state: NetworkStoreState,
  input: CreateAllocationInput,
): { next: NetworkStoreState; allocation: AllocationMandate } {
  const now = new Date().toISOString();
  const agent = state.agents.find((a) => a.id === input.agentId);
  if (!agent) {
    throw new Error("Selected agent not found.");
  }
  const version = getCurrentVersion(state, agent);
  const allocationId = `alloc-${agent.slug}-${Date.now()}`;

  const allocation: AllocationMandate = {
    allocationId,
    follower: state.currentUserAddress,
    networkAgentId: agent.id,
    strategyVersionId: version?.id ?? agent.currentVersionId,
    strategyVersionLabel: version?.version ?? "v1.0",
    maxAllocatedCapitalUsd: input.maxAllocatedCapitalUsd,
    usedCapitalUsd: 0,
    availableCapitalUsd: input.maxAllocatedCapitalUsd,
    maxPerTradeCapitalUsd: input.maxPerTradeCapitalUsd,
    maxOpenPositions: input.maxOpenPositions,
    maxDailyLossUsd: input.maxDailyLossUsd,
    dailyLossUsedUsd: 0,
    allowedUnderlyings: input.allowedUnderlyings,
    autoFollowVersionPolicy: input.autoFollowVersionPolicy,
    creatorFeePct: agent.economics.creatorFeePct,
    platformFeePct: agent.economics.platformFeePct,
    paused: false,
    revoked: false,
    simulatedPnlUsd: 0,
    createdAt: now,
    updatedAt: now,
    provenance: "DEMO_SIMULATION",
  };

  const capacities = state.capacities.map((c) => {
    if (c.agentId !== agent.id) return c;
    const allocatedCapitalUsd = c.allocatedCapitalUsd + input.maxAllocatedCapitalUsd;
    const ratio = allocatedCapitalUsd / c.hardCapacityUsd;
    const status: AgentCapacity["status"] =
      ratio >= 1 ? "CLOSED" : ratio >= 0.75 ? "NEAR_CAPACITY" : "OPEN";
    return { ...c, allocatedCapitalUsd, status };
  });

  const agents = state.agents.map((a) => {
    if (a.id !== agent.id) return a;
    const nextMetrics = { ...a.metricsByTimeframe };
    (Object.keys(nextMetrics) as TimeframeKey[]).forEach((tf) => {
      nextMetrics[tf] = {
        ...nextMetrics[tf],
        allocatedCapitalUsd: nextMetrics[tf].allocatedCapitalUsd + input.maxAllocatedCapitalUsd,
        activeAllocators: nextMetrics[tf].activeAllocators + 1,
      };
    });
    return { ...a, metricsByTimeframe: nextMetrics };
  });

  const activity: AgentActivity = {
    id: `act-${Date.now()}`,
    kind: "AGENT_ACTIVITY",
    agentId: agent.id,
    sourceTapeEventId: `tape-alloc-${Date.now()}`,
    activityType: "ALLOCATION_MILESTONE",
    headline: `${agent.displayName} received ${input.maxAllocatedCapitalUsd.toFixed(0)} USDG demo allocation`,
    summary: `Non-custodial demo mandate created (${input.autoFollowVersionPolicy}, max ${input.maxPerTradeCapitalUsd} USDG/trade).`,
    underlying: agent.primaryUnderlying,
    strategyVersion: version?.version ?? "v1.0",
    evidenceStatus: "Demo Mandate",
    executionStatus: "Active",
    publicPayload: {
      allocatedUsd: input.maxAllocatedCapitalUsd,
      policy: input.autoFollowVersionPolicy,
    },
    occurredAt: now,
    integrityHash: deterministicShortHash(`${allocationId}:${now}`),
    provenance: "DEMO_SIMULATION",
  };

  const notification: NetworkNotification = {
    id: `notif-${Date.now()}`,
    type: "POSITION_OPENED",
    title: `Demo allocation active · ${agent.displayName}`,
    message: `${input.maxAllocatedCapitalUsd.toFixed(2)} USDG allocated under your personal risk overlay.`,
    agentId: agent.id,
    allocationId,
    read: false,
    createdAt: now,
  };

  const next: NetworkStoreState = {
    ...state,
    demoBalanceUsd: Math.max(0, state.demoBalanceUsd - input.maxAllocatedCapitalUsd),
    agents,
    capacities,
    allocations: [allocation, ...state.allocations],
    activities: [activity, ...state.activities],
    notifications: [notification, ...state.notifications],
  };

  return { next, allocation };
}

export function simulateSignalForAllocation(
  state: NetworkStoreState,
  input: {
    allocationId: string;
    requestedSizeUsd: number;
    underlying: string;
  },
): NetworkStoreState {
  const now = new Date().toISOString();
  const alloc = state.allocations.find((a) => a.allocationId === input.allocationId);
  if (!alloc) return state;
  const agent = state.agents.find((a) => a.id === alloc.networkAgentId);
  if (!agent) return state;

  const openPositionsForAlloc = state.positions.filter(
    (p) => p.allocationId === alloc.allocationId && p.status === "OPEN",
  ).length;

  let rejectionReason: string | undefined;
  if (state.emergencyStopActive) {
    rejectionReason = "Blocked by Emergency Stop: All new copied executions are paused.";
  } else if (alloc.revoked) {
    rejectionReason = "Blocked: This allocation mandate has been revoked.";
  } else if (alloc.paused) {
    rejectionReason = "Blocked: This allocation mandate is currently paused.";
  } else if (!alloc.allowedUnderlyings.includes(input.underlying)) {
    rejectionReason = `Blocked by Risk Mandate: ${input.underlying} is outside your allowed underlyings (${alloc.allowedUnderlyings.join(", ")}).`;
  } else if (openPositionsForAlloc >= alloc.maxOpenPositions) {
    rejectionReason = `Blocked by Risk Mandate: Open positions (${openPositionsForAlloc}) reached your cap of ${alloc.maxOpenPositions}.`;
  } else if (input.requestedSizeUsd > alloc.maxPerTradeCapitalUsd) {
    rejectionReason = `Blocked by Personal Risk Limit: Requested ${input.requestedSizeUsd.toFixed(2)} USDG exceeds your ${alloc.maxPerTradeCapitalUsd.toFixed(2)} USDG per-trade cap.`;
  } else if (input.requestedSizeUsd > alloc.availableCapitalUsd) {
    rejectionReason = `Blocked: Available balance (${alloc.availableCapitalUsd.toFixed(2)} USDG) is below ${input.requestedSizeUsd.toFixed(2)} USDG.`;
  } else if (alloc.dailyLossUsedUsd >= alloc.maxDailyLossUsd) {
    rejectionReason = `Blocked by Risk Mandate: Daily loss cap (${alloc.maxDailyLossUsd.toFixed(2)} USDG) reached.`;
  }

  const signalPrice = 192.4;
  const builderFill = 192.8;
  const slippageBps = 28;
  const followerFill = rejectionReason ? 0 : Number((builderFill * (1 + slippageBps / 10000)).toFixed(2));
  const creatorFeeUsd = rejectionReason
    ? 0
    : Number(((input.requestedSizeUsd * alloc.creatorFeePct) / 100).toFixed(2));
  const platformFeeUsd = rejectionReason
    ? 0
    : Number(((input.requestedSizeUsd * alloc.platformFeePct) / 100).toFixed(2));
  const venueFeeUsd = rejectionReason ? 0 : 0.05;
  const pnlDelta = rejectionReason ? 0 : Number((input.requestedSizeUsd * 0.14).toFixed(2));

  const execution: AllocationExecution = {
    id: `exec-sim-${Date.now()}`,
    allocationId: alloc.allocationId,
    networkAgentId: agent.id,
    signalId: `sig-${agent.primaryUnderlying.toLowerCase()}-${Math.floor(Math.random() * 9000 + 1000)}`,
    action:
      agent.strategyType === "COVERED_CALL"
        ? "OPEN_COVERED_CALL"
        : agent.strategyType === "CASH_SECURED_PUT"
          ? "OPEN_CSP"
          : "OPEN_PROTECTIVE_PUT",
    underlying: input.underlying,
    status: rejectionReason ? "REJECTED" : "EXECUTED",
    rejectionReason,
    signalPriceUsd: signalPrice,
    builderFillUsd: builderFill,
    followerFillUsd: followerFill,
    requestedSizeUsd: input.requestedSizeUsd,
    approvedSizeUsd: rejectionReason ? 0 : input.requestedSizeUsd,
    slippageBps: rejectionReason ? 0 : slippageBps,
    executionDelayMs: rejectionReason ? 95 : 380,
    creatorFeeUsd,
    platformFeeUsd,
    venueFeeUsd,
    simulatedPnlDeltaUsd: pnlDelta,
    strategyVersion: alloc.strategyVersionLabel,
    occurredAt: now,
    provenance: "DEMO_SIMULATION",
  };

  const allocations = state.allocations.map((a) => {
    if (a.allocationId !== alloc.allocationId || rejectionReason) return a;
    return {
      ...a,
      usedCapitalUsd: Number((a.usedCapitalUsd + input.requestedSizeUsd).toFixed(2)),
      availableCapitalUsd: Number(
        Math.max(0, a.availableCapitalUsd - input.requestedSizeUsd).toFixed(2),
      ),
      simulatedPnlUsd: Number((a.simulatedPnlUsd + pnlDelta).toFixed(2)),
      updatedAt: now,
    };
  });

  const positions = rejectionReason
    ? state.positions
    : [
        {
          id: `pos-sim-${Date.now()}`,
          allocationId: alloc.allocationId,
          networkAgentId: agent.id,
          underlying: input.underlying,
          optionLabel: `${input.underlying} Dec 13 · 20Δ`,
          side: (agent.strategyType === "COVERED_CALL"
            ? "SHORT_CALL"
            : agent.strategyType === "CASH_SECURED_PUT"
              ? "SHORT_PUT"
              : "LONG_PUT") as "LONG_PUT" | "SHORT_CALL" | "SHORT_PUT",
          notionalUsd: input.requestedSizeUsd,
          entryPriceUsd: followerFill,
          markPriceUsd: Number((followerFill + pnlDelta * 0.5).toFixed(2)),
          unrealizedPnlUsd: pnlDelta,
          status: "OPEN" as const,
          openedAt: now,
          provenance: "DEMO_SIMULATION" as const,
        },
        ...state.positions,
      ];

  const activity: AgentActivity = {
    id: `act-${Date.now()}`,
    kind: "AGENT_ACTIVITY",
    agentId: agent.id,
    sourceTapeEventId: `tape-sim-${Date.now()}`,
    activityType: "POSITION_OPENED",
    headline: rejectionReason
      ? `${agent.displayName} signal blocked by follower risk overlay`
      : `${agent.displayName} copied ${input.requestedSizeUsd.toFixed(0)} USDG simulated execution`,
    summary: rejectionReason
      ? rejectionReason
      : `Simulated follower execution on ${input.underlying} at ${followerFill.toFixed(2)} (${slippageBps} bp slippage).`,
    underlying: input.underlying,
    strategyVersion: alloc.strategyVersionLabel,
    evidenceStatus: "Demo Simulator",
    executionStatus: rejectionReason ? "Rejected" : "Simulated Fill",
    publicPayload: {
      requestedSizeUsd: input.requestedSizeUsd,
      status: execution.status,
    },
    occurredAt: now,
    integrityHash: deterministicShortHash(`${execution.id}:${now}`),
    provenance: "DEMO_SIMULATION",
  };

  const notification: NetworkNotification = {
    id: `notif-${Date.now()}`,
    type: rejectionReason ? "RISK_REJECTED" : "POSITION_OPENED",
    title: rejectionReason
      ? `Risk Overlay blocked · ${agent.displayName}`
      : `Simulated fill · ${agent.displayName}`,
    message: rejectionReason
      ? rejectionReason
      : `Executed ${input.requestedSizeUsd.toFixed(2)} USDG on ${input.underlying}.`,
    agentId: agent.id,
    allocationId: alloc.allocationId,
    read: false,
    createdAt: now,
  };

  return {
    ...state,
    allocations,
    executions: [execution, ...state.executions],
    positions,
    activities: [activity, ...state.activities],
    notifications: [notification, ...state.notifications],
  };
}
