import type {
  AgentStatus,
  BuilderPost,
  EligibilityLevel,
  ProvenanceClass,
  StrategyType,
  VerificationState,
  VersionPolicy,
} from "./types";

export const STRATEGY_LABELS: Record<StrategyType, string> = {
  PROTECTIVE_PUT: "Protective Put",
  COVERED_CALL: "Covered Call",
  CASH_SECURED_PUT: "Cash-Secured Put",
  EARNINGS_STRADDLE: "Earnings Straddle",
  COLLAR: "Collar",
};

export const ELIGIBILITY_LABELS: Record<EligibilityLevel, string> = {
  DRAFT: "Draft",
  PUBLIC_EXPERIMENTAL: "Experimental",
  TRACK_RECORD_BUILDING: "Building Track Record",
  ESTABLISHED: "Established",
};

export const STATUS_LABELS: Record<AgentStatus, string> = {
  DRAFT: "Draft",
  LIVE: "Live",
  PAUSED: "Paused",
  ARCHIVED: "Archived",
};

export const VERIFICATION_LABELS: Record<VerificationState, string> = {
  NOT_REQUESTED: "Not Requested",
  PENDING: "Pending",
  PROVED: "Proved",
  REFUTED: "Refuted",
  UNRESOLVED: "Unresolved",
  STALE: "Stale",
};

export const PROVENANCE_LABELS: Record<ProvenanceClass, string> = {
  MAINNET_VERIFIED: "Mainnet Verified",
  EXTERNAL_REGISTRY: "External Registry",
  RUNTIME_PAPER: "Paper Runtime",
  HISTORICAL: "Historical Backtest",
  DEMO_SIMULATION: "Paper Simulation",
};

export const VERSION_POLICY_LABELS: Record<VersionPolicy, string> = {
  PIN_VERSION: "Pin Version",
  REQUIRE_APPROVAL: "Require Approval",
  AUTO_NON_MATERIAL_ONLY: "Auto Non-Material",
};

export const POST_CATEGORY_LABELS: Record<BuilderPost["category"], string> = {
  COMMENTARY: "Commentary",
  STRATEGY_UPDATE: "Strategy Update",
  RESEARCH_NOTE: "Research Note",
  VERSION_NOTE: "Version Note",
};
