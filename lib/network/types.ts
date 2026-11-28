export type ProvenanceClass =
  | "MAINNET_VERIFIED"
  | "EXTERNAL_REGISTRY"
  | "RUNTIME_PAPER"
  | "HISTORICAL"
  | "DEMO_SIMULATION";

export type TimeframeKey = "ALL_TIME" | "30D" | "7D" | "24H";

export type StrategyType =
  | "PROTECTIVE_PUT"
  | "COVERED_CALL"
  | "CASH_SECURED_PUT"
  | "EARNINGS_STRADDLE"
  | "COLLAR";

export type EligibilityLevel =
  | "DRAFT"
  | "PUBLIC_EXPERIMENTAL"
  | "TRACK_RECORD_BUILDING"
  | "ESTABLISHED";

export type VerificationState =
  | "NOT_REQUESTED"
  | "PENDING"
  | "PROVED"
  | "REFUTED"
  | "UNRESOLVED"
  | "STALE";

export type AgentVisibility = "PRIVATE" | "UNLISTED" | "PUBLIC";
export type AgentStatus = "DRAFT" | "LIVE" | "PAUSED" | "ARCHIVED";

export type BuilderProfile = {
  id: string;
  walletAddress: string;
  handle: string;
  displayName: string;
  bio: string;
  verifiedLinks: string[];
  publishedAgentCount: number;
  joinedAt: string;
  provenance: ProvenanceClass;
};

export type PublishedAgentVersion = {
  id: string;
  networkAgentId: string;
  version: string;
  recipeHash: string;
  strategyMandateHash: string;
  riskMandateHash: string;
  economicMandateHash?: string;
  verificationState: VerificationState;
  verifierLabel: "LOCAL_KERNEL" | "HARMONIC_ARISTOTLE" | "DEMO_PREVIEW";
  runtimeVersion: string;
  changelog: string;
  isMaterialChange: boolean;
  materialChangeSummary?: string;
  maxPositionPct: number;
  allowedUnderlyings: string[];
  createdAt: string;
  activatedAt?: string;
  provenance: ProvenanceClass;
};

export type NetworkMetricsSnapshot = {
  timeframe: TimeframeKey;
  liveSince: string;
  liveDays: number;
  executedTrades: number;
  winningTrades: number;
  losingTrades: number;
  winRatePct: number;
  realizedPnlUsd: number;
  unrealizedPnlUsd: number;
  returnPct: number;
  maxDrawdownPct: number;
  avgPremiumUsd: number;
  capitalUsedUsd: number;
  openPositions: number;
  avgHoldingHours: number;
  machineServiceCostUsdg: number;
  x402CostUsdg: number;
  ruleCompliancePct: number;
  harmonicEvidenceCount: number;
  verificationState: VerificationState;
  sharpeLikeScore: number;
  followerCount: number;
  allocatedCapitalUsd: number;
  activeAllocators: number;
  provenance: ProvenanceClass;
  updatedAt: string;
};

export type RiskMandateSummary = {
  maxPositionPct: number;
  maxPerTradeUsd: number;
  maxOpenPositions: number;
  dailyLossCapUsd: number;
  allowedUnderlyings: string[];
  breakerState: "ARMED" | "TRIGGERED" | "PAUSED";
  nakedShortAllowed: false;
  riskLevel: "CONSERVATIVE" | "MODERATE" | "AGGRESSIVE";
};

export type EconomicPolicySummary = {
  dailyServiceBudgetUsdg: number;
  perRequestCapUsdg: number;
  x402SpentUsdg: number;
  avgServiceCostUsdg: number;
  creatorFeePct: number;
  platformFeePct: number;
  providerAllowlist: string[];
  liveSettlementEnabled: boolean;
};

export type NetworkAgent = {
  id: string;
  optraAgentId: string;
  slug: string;
  displayName: string;
  description: string;
  disclosure: string;
  builderId: string;
  ownerAddress?: string;
  strategyType: StrategyType;
  primaryUnderlying: string;
  allowedUnderlyings: string[];
  visibility: AgentVisibility;
  status: AgentStatus;
  eligibility: EligibilityLevel;
  currentVersionId: string;
  isHouseAgent: boolean;
  provenance: ProvenanceClass;
  publicFields: {
    showPerformance: boolean;
    showRiskMandate: boolean;
    showEconomics: boolean;
    showVerification: boolean;
    showActivity: boolean;
  };
  riskMandate: RiskMandateSummary;
  economics: EconomicPolicySummary;
  reputationBadges: string[];
  harmonicAgentId?: string;
  harmonicFilingId?: string;
  mainnetTxRef?: string;
  metricsByTimeframe: Record<TimeframeKey, NetworkMetricsSnapshot>;
  createdAt: string;
  publishedAt?: string;
  archivedAt?: string;
};

export type DraftAgentCandidate = {
  id: string;
  optraAgentId: string;
  displayName: string;
  strategyType: StrategyType;
  primaryUnderlying: string;
  allowedUnderlyings: string[];
  description: string;
  recipeHash: string;
  strategyMandateHash: string;
  riskMandateHash: string;
  hasValidStrategyMandate: boolean;
  hasValidRiskMandate: boolean;
  noNakedShort: boolean;
  paperExecutions: number;
  sourceLabel: string;
};

export type Follow = {
  id: string;
  followerUserId: string;
  targetType: "AGENT" | "BUILDER";
  targetId: string;
  createdAt: string;
};

export type BuilderPost = {
  id: string;
  kind: "BUILDER_POST";
  builderId: string;
  networkAgentId?: string;
  category: "STRATEGY_UPDATE" | "COMMENTARY" | "RESEARCH_NOTE" | "VERSION_NOTE";
  title: string;
  body: string;
  underlyings: string[];
  linkedEvidenceUrl?: string;
  linkedEvidenceLabel?: string;
  createdAt: string;
  provenance: "DEMO_SIMULATION";
};

export type AgentActivityCategory =
  | "POSITION_OPENED"
  | "POSITION_CLOSED"
  | "VERSION_PUBLISHED"
  | "AGENT_PAUSED"
  | "AGENT_RESUMED"
  | "X402_PURCHASED"
  | "HARMONIC_FILED"
  | "VERIFICATION_RECORDED"
  | "ALLOCATION_MILESTONE";

export type AgentActivity = {
  id: string;
  kind: "AGENT_ACTIVITY";
  agentId: string;
  sourceTapeEventId: string;
  activityType: AgentActivityCategory;
  headline: string;
  summary: string;
  underlying: string;
  strategyVersion: string;
  evidenceStatus: string;
  executionStatus: string;
  publicPayload: Record<string, string | number | boolean>;
  occurredAt: string;
  integrityHash: string;
  linkedEvidenceUrl?: string;
  provenance: ProvenanceClass;
};

export type FeedComment = {
  id: string;
  targetId: string;
  authorHandle: string;
  authorName: string;
  body: string;
  createdAt: string;
};

export type VersionPolicy =
  | "PIN_VERSION"
  | "REQUIRE_APPROVAL"
  | "AUTO_NON_MATERIAL_ONLY";

export type AgentCapacity = {
  agentId: string;
  softCapacityUsd: number;
  hardCapacityUsd: number;
  allocatedCapitalUsd: number;
  status: "OPEN" | "NEAR_CAPACITY" | "CLOSED";
};

export type AllocationMandate = {
  allocationId: string;
  follower: string;
  networkAgentId: string;
  strategyVersionId: string;
  strategyVersionLabel: string;
  pendingVersionId?: string;
  pendingVersionLabel?: string;
  maxAllocatedCapitalUsd: number;
  usedCapitalUsd: number;
  availableCapitalUsd: number;
  maxPerTradeCapitalUsd: number;
  maxOpenPositions: number;
  maxDailyLossUsd: number;
  dailyLossUsedUsd: number;
  allowedUnderlyings: string[];
  autoFollowVersionPolicy: VersionPolicy;
  creatorFeePct: number;
  platformFeePct: number;
  paused: boolean;
  revoked: boolean;
  simulatedPnlUsd: number;
  createdAt: string;
  updatedAt: string;
  provenance: "DEMO_SIMULATION";
};

export type AllocationExecution = {
  id: string;
  allocationId: string;
  networkAgentId: string;
  signalId: string;
  action: "OPEN_PROTECTIVE_PUT" | "OPEN_COVERED_CALL" | "OPEN_CSP" | "CLOSE_POSITION";
  underlying: string;
  status: "EXECUTED" | "REJECTED" | "PARTIAL_FILL";
  rejectionReason?: string;
  signalPriceUsd: number;
  builderFillUsd: number;
  followerFillUsd: number;
  requestedSizeUsd: number;
  approvedSizeUsd: number;
  slippageBps: number;
  executionDelayMs: number;
  creatorFeeUsd: number;
  platformFeeUsd: number;
  venueFeeUsd: number;
  simulatedPnlDeltaUsd: number;
  strategyVersion: string;
  occurredAt: string;
  provenance: "DEMO_SIMULATION";
};

export type SimulatedPosition = {
  id: string;
  allocationId: string;
  networkAgentId: string;
  underlying: string;
  optionLabel: string;
  side: "LONG_PUT" | "SHORT_CALL" | "SHORT_PUT";
  notionalUsd: number;
  entryPriceUsd: number;
  markPriceUsd: number;
  unrealizedPnlUsd: number;
  status: "OPEN" | "CLOSED";
  openedAt: string;
  provenance: "DEMO_SIMULATION";
};

export type NetworkNotification = {
  id: string;
  type:
    | "VERSION_PUBLISHED"
    | "POSITION_OPENED"
    | "POSITION_CLOSED"
    | "BREAKER_TRIGGERED"
    | "VERIFICATION_CHANGED"
    | "CAPACITY_NEAR"
    | "ALLOCATION_PAUSED"
    | "RISK_REJECTED";
  title: string;
  message: string;
  agentId?: string;
  allocationId?: string;
  read: boolean;
  createdAt: string;
};

export type NetworkFeatureFlags = {
  LIVE_TRADING_ENABLED: false;
  CAPITAL_ENABLED: false;
  CAPITAL_PREVIEW_DEMO: true;
  CREATOR_FEES_ENABLED: false;
  PERFORMANCE_FEES_ENABLED: false;
  AGENT_SALE_ENABLED: false;
  CAPITAL_ALLOWED_JURISDICTIONS: readonly string[];
};

export type NetworkStoreState = {
  currentUserId: string;
  currentUserHandle: string;
  currentUserAddress: string;
  demoBalanceUsd: number;
  emergencyStopActive: boolean;
  builders: BuilderProfile[];
  agents: NetworkAgent[];
  draftCandidates: DraftAgentCandidate[];
  versions: PublishedAgentVersion[];
  capacities: AgentCapacity[];
  follows: Follow[];
  posts: BuilderPost[];
  activities: AgentActivity[];
  comments: FeedComment[];
  likes: Record<string, boolean>;
  likeCounts: Record<string, number>;
  bookmarks: Record<string, boolean>;
  allocations: AllocationMandate[];
  executions: AllocationExecution[];
  positions: SimulatedPosition[];
  notifications: NetworkNotification[];
};
