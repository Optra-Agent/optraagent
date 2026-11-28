import { describe, expect, it } from "vitest";
import {
  cloneInitialNetworkState,
  createBuilderPostAction,
  createDemoAllocation,
  publishDraftAgent,
  publishNewAgentVersion,
  rankAgentsDeterministically,
  simulateSignalForAllocation,
  toggleFollowTarget,
  updateAgentStatus,
} from "../../lib/network/service";

describe("OPTRA Network Canonical Service", () => {
  it("ranks agents deterministically with explanations across sort modes", () => {
    const state = cloneInitialNetworkState();
    const riskAdjusted = rankAgentsDeterministically(state.agents, "RISK_ADJUSTED", "ALL_TIME");
    expect(riskAdjusted.length).toBe(state.agents.length);
    expect(riskAdjusted[0]!.explanation).toContain("Sharpe-like");

    const mostVerified = rankAgentsDeterministically(state.agents, "MOST_VERIFIED", "ALL_TIME");
    expect(mostVerified[0]!.agent.slug).toBe("nvda-shield");
  });

  it("publishes a private draft agent with an immutable v1.0 snapshot and activity", () => {
    const state = cloneInitialNetworkState();
    const candidate = state.draftCandidates[0]!;
    const { next, agent } = publishDraftAgent(state, {
      candidate,
      displayName: "HOOD Earnings Guard",
      description: "Custom protective put agent on HOOD with 250 USDG daily loss cap.",
      disclosure: "Demo preview disclosure.",
      publicFields: {
        showPerformance: true,
        showRiskMandate: true,
        showEconomics: true,
        showVerification: true,
        showActivity: true,
      },
      maxPerTradeUsd: 350,
      dailyLossCapUsd: 250,
      creatorFeePct: 0.25,
    });

    expect(agent.eligibility).toBe("PUBLIC_EXPERIMENTAL");
    expect(next.agents.some((a) => a.id === agent.id)).toBe(true);
    expect(next.draftCandidates.some((c) => c.id === candidate.id)).toBe(false);
    expect(next.versions.some((v) => v.networkAgentId === agent.id && v.version === "v1.0")).toBe(true);
    expect(next.activities[0]?.activityType).toBe("VERSION_PUBLISHED");
  });

  it("respects follower version policy on material updates and preserves archive history", () => {
    const state = cloneInitialNetworkState();
    const updated = publishNewAgentVersion(state, {
      agentId: "agent-nvda-shield",
      versionLabel: "v1.5",
      changelog: "Raised max position cap for volatile weeks.",
      isMaterialChange: true,
      materialChangeSummary: "Raised maxPerTradeUsd",
      maxPerTradeUsd: 600,
    });

    const alloc = updated.allocations.find((a) => a.allocationId === "alloc-demo-nvda-shield");
    expect(alloc?.strategyVersionLabel).toBe("v1.4");
    expect(alloc?.pendingVersionLabel).toBe("v1.5");

    const archived = updateAgentStatus(updated, "agent-nvda-shield", "ARCHIVED");
    const agent = archived.agents.find((a) => a.id === "agent-nvda-shield");
    expect(agent?.status).toBe("ARCHIVED");
    expect(archived.versions.filter((v) => v.networkAgentId === "agent-nvda-shield").length).toBeGreaterThanOrEqual(3);
  });

  it("toggles follow state and creates builder posts without mutating agent execution", () => {
    const state = cloneInitialNetworkState();
    const unfollowed = toggleFollowTarget(state, "AGENT", "agent-nvda-shield");
    expect(unfollowed.follows.some((f) => f.targetId === "agent-nvda-shield")).toBe(false);

    const posted = createBuilderPostAction(unfollowed, {
      title: "Q4 Volatility Note",
      body: "Monitoring NVDA implied volatility ahead of earnings.",
      category: "RESEARCH_NOTE",
      networkAgentId: "agent-nvda-shield",
      underlyings: ["NVDA"],
    });
    expect(posted.posts[0]?.kind).toBe("BUILDER_POST");
    expect(posted.posts[0]?.title).toBe("Q4 Volatility Note");
  });

  it("enforces follower risk overlay over agent signals and supports demo allocation", () => {
    const state = cloneInitialNetworkState();
    const { next, allocation } = createDemoAllocation(state, {
      agentId: "agent-nvda-covered-call",
      maxAllocatedCapitalUsd: 300,
      maxPerTradeCapitalUsd: 25,
      maxOpenPositions: 2,
      maxDailyLossUsd: 50,
      allowedUnderlyings: ["NVDA"],
      autoFollowVersionPolicy: "REQUIRE_APPROVAL",
    });

    const okSim = simulateSignalForAllocation(next, {
      allocationId: allocation.allocationId,
      requestedSizeUsd: 20,
      underlying: "NVDA",
    });
    expect(okSim.executions[0]?.status).toBe("EXECUTED");

    const rejectedSim = simulateSignalForAllocation(okSim, {
      allocationId: allocation.allocationId,
      requestedSizeUsd: 60,
      underlying: "NVDA",
    });
    expect(rejectedSim.executions[0]?.status).toBe("REJECTED");
    expect(rejectedSim.executions[0]?.rejectionReason).toContain("Blocked by Personal Risk Limit");
  });
});
