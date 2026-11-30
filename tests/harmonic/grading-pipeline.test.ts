import { describe, expect, it } from "vitest";
import {
  buildAgentGradingSummary,
  computeHorizonMaturity,
  HARMONIC_RANKING_THRESHOLD,
  HARMONIC_SUPPORTED_ASSETS,
  isEligibleFilingWindow,
} from "../../lib/harmonic/grading-pipeline";

describe("Harmonic Continuous Grading Pipeline", () => {
  it("supports NVDA, AAPL, TSLA, AMZN, MSFT and other liquid underlyings", () => {
    expect(HARMONIC_SUPPORTED_ASSETS).toEqual(
      expect.arrayContaining(["NVDA", "AAPL", "TSLA", "AMZN", "MSFT"]),
    );
  });

  it("blocks weekend and stale-snapshot filings while allowing fresh regular-session filings", () => {
    // Saturday 2026-11-28T10:31:11Z (same window as historical flat-print filing f-mx09sgag-5cdb52)
    const saturday = new Date("2026-11-28T10:31:11.000Z");
    expect(isEligibleFilingWindow({ now: saturday }).eligible).toBe(false);

    // Monday 2026-11-30T15:00:00Z = 10:00 AM ET (regular equity session)
    const mondayOpen = new Date("2026-11-30T15:00:00.000Z");
    const freshSnap = new Date("2026-11-30T14:50:00.000Z");
    expect(isEligibleFilingWindow({ now: mondayOpen, snapshotUpdatedAt: freshSnap }).eligible).toBe(true);

    const staleSnap = new Date("2026-11-30T12:00:00.000Z");
    expect(isEligibleFilingWindow({ now: mondayOpen, snapshotUpdatedAt: staleSnap }).eligible).toBe(false);
  });

  it("computes horizon maturities and preserves both CORRECT and INCORRECT grades toward 30-filing threshold", () => {
    const filedAt = new Date("2026-11-30T15:00:00.000Z");
    expect(computeHorizonMaturity(filedAt, "4h").toISOString()).toBe("2026-11-30T19:00:00.000Z");

    const summary = buildAgentGradingSummary({
      registryId: "ag-57251fc24d",
      expectations: [
        {
          id: "1",
          decisionId: "d1",
          underlying: "NVDA",
          direction: "up",
          horizon: "1d",
          status: "FILED",
          harmonicReference: "f-mx09sgag-5cdb52",
          createdAt: "2026-11-28T10:31:11.224Z",
        },
        {
          id: "2",
          decisionId: "d2",
          underlying: "AAPL",
          direction: "up",
          horizon: "4h",
          status: "FILED",
          harmonicReference: "f-aapl-2",
          createdAt: "2026-11-30T15:00:00.000Z",
        },
        {
          id: "3",
          decisionId: "d3",
          underlying: "TSLA",
          direction: "down",
          horizon: "1h",
          status: "FILED",
          harmonicReference: "f-tsla-3",
          createdAt: "2026-11-30T15:00:00.000Z",
        },
      ],
      grades: [
        {
          decisionId: "d1",
          expectationOutcome: "INCORRECT",
          ruleCompliance: "PASS",
          harmonicReference: "f-mx09sgag-5cdb52",
          gradedAt: "2026-11-29T10:31:11.224Z",
        },
        {
          decisionId: "d2",
          expectationOutcome: "CORRECT",
          ruleCompliance: "PASS",
          harmonicReference: "f-aapl-2",
          gradedAt: "2026-11-30T19:00:00.000Z",
        },
      ],
    });

    expect(summary.totalFiled).toBe(3);
    expect(summary.totalGraded).toBe(2);
    expect(summary.correctCount).toBe(1);
    expect(summary.incorrectCount).toBe(1);
    expect(summary.pendingCount).toBe(1);
    expect(summary.accuracyPct).toBe(50);
    expect(summary.rankingThreshold).toBe(HARMONIC_RANKING_THRESHOLD);
    expect(summary.remainingToRankThreshold).toBe(28);
    expect(summary.rankingEligible).toBe(false);
    expect(summary.upcomingMaturities).toHaveLength(1);
    expect(summary.upcomingMaturities[0]?.subject).toBe("TSLA");
    expect(summary.agentUrl).toBe("https://harmonicagent.solutions/api/registry/agents/ag-57251fc24d");
  });
});
