import { describe, expect, it } from "vitest";
import {
  prepareFollowerExecution,
  prepareFollowerSettlement,
} from "../../lib/network/callput-follower";

describe("CallPut follower execution & settlement bridge", () => {
  const baseReq = {
    chainId: 4663 as const,
    allocationId: "alloc-nvda-1",
    signalId: "sig-nvda-1",
    versionId: "nvda-shield-v1",
    requestedSizeUsd: 50,
    availableCapitalUsd: 250,
    maxPerTradeCapitalUsd: 100,
    dailyLossUsd: 0,
    maxDailyLossUsd: 150,
    openPositions: 0,
    maxOpenPositions: 2,
    targetVenue: "0x0D240c1EbEeE7F74B40d6611326f5df98AB00e1B" as const,
    creatorFeeBps: 50,
    platformFeeBps: 25,
  };

  it("enforces per-trade, balance, daily-loss, and fee-cap limits", () => {
    expect(() =>
      prepareFollowerExecution({ ...baseReq, requestedSizeUsd: 150 }),
    ).toThrow(/Risk limit exceeded/);

    expect(() =>
      prepareFollowerExecution({ ...baseReq, availableCapitalUsd: 25 }),
    ).toThrow(/Insufficient available capital/);

    expect(() =>
      prepareFollowerExecution({ ...baseReq, dailyLossUsd: 150 }),
    ).toThrow(/Daily loss cap reached/);

    expect(() =>
      prepareFollowerExecution({ ...baseReq, creatorFeeBps: 250 }),
    ).toThrow(/Fee bps exceeds contract cap/);
  });

  it("encodes authorizeAndRecordExecution and calculates exact 6-decimal fees", () => {
    const res = prepareFollowerExecution(baseReq);
    expect(res.to).toBe("0xdd4f638be76352dbcb42e2313e5a715a58faace7");
    expect(res.tradeSizeBaseUnits).toBe(50_000_000n);
    expect(res.creatorFeeBaseUnits).toBe(250_000n); // 0.25 USDG
    expect(res.platformFeeBaseUnits).toBe(125_000n); // 0.125 USDG
    expect(res.data.startsWith("0x")).toBe(true);
  });

  it("encodes settleExecutionReturn for closed CallPut positions", () => {
    const res = prepareFollowerSettlement(4663, "alloc-nvda-1", 54.5);
    expect(res.to).toBe("0xdd4f638be76352dbcb42e2313e5a715a58faace7");
    expect(res.returnedBaseUnits).toBe(54_500_000n);
    expect(res.data.startsWith("0x")).toBe(true);
  });
});
