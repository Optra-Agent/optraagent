import { describe, expect, it } from "vitest";
import {
  MAINNET_USDG_ADDRESS,
  PILOT_MAX_ALLOCATION_USDG,
  buildAllocationLifecycleTx,
  buildCreateAllocationTx,
  buildUsdgApprovalTx,
  buildWithdrawFreeCapitalTx,
  isRealMoneyCapitalEnabled,
  toUsdgBaseUnits,
} from "../../lib/network/capital-onchain";

describe("OPTRA Network on-chain Capital client", () => {
  it("keeps real-money Capital disabled by default", () => {
    expect(isRealMoneyCapitalEnabled()).toBe(false);
  });

  it("converts USDG amounts to 6-decimal base units and builds approval tx", () => {
    expect(toUsdgBaseUnits(250)).toBe(250_000_000n);
    const tx = buildUsdgApprovalTx(4663, 250);
    expect(tx.to).toBe(MAINNET_USDG_ADDRESS);
    expect(tx.data.startsWith("0x095ea7b3")).toBe(true);
  });

  it("enforces pilot cap and builds create, withdraw, and lifecycle txs", () => {
    expect(() =>
      buildCreateAllocationTx(4663, {
        allocationId: "alloc-1",
        agentId: "nvda-shield",
        versionId: "nvda-shield-v1",
        versionPolicy: 0,
        maxAllocatedCapitalUsd: PILOT_MAX_ALLOCATION_USDG + 1,
        maxPerTradeCapitalUsd: 50,
        maxDailyLossUsd: 100,
        maxOpenPositions: 2,
        executor: "0x3cdb91a29b73daB9219D9A287543800B417b6dbB",
        delegationExpiryUnix: 1_800_000_000,
        policyHash: ("0x" + "11".repeat(32)) as `0x${string}`,
      }),
    ).toThrow(/Pilot cap exceeded/);

    const createTx = buildCreateAllocationTx(4663, {
      allocationId: "alloc-1",
      agentId: "nvda-shield",
      versionId: "nvda-shield-v1",
      versionPolicy: 0,
      maxAllocatedCapitalUsd: 500,
      maxPerTradeCapitalUsd: 100,
      maxDailyLossUsd: 150,
      maxOpenPositions: 2,
      executor: "0x3cdb91a29b73daB9219D9A287543800B417b6dbB",
      delegationExpiryUnix: 1_800_000_000,
      policyHash: ("0x" + "11".repeat(32)) as `0x${string}`,
    });
    expect(createTx.to).toBe("0xdd4f638be76352dbcb42e2313e5a715a58faace7");
    expect(createTx.data.startsWith("0x")).toBe(true);

    const withdrawTx = buildWithdrawFreeCapitalTx(4663, "alloc-1", 100);
    expect(withdrawTx.to).toBe("0xdd4f638be76352dbcb42e2313e5a715a58faace7");

    const pauseTx = buildAllocationLifecycleTx(4663, "alloc-1", "pause");
    const resumeTx = buildAllocationLifecycleTx(4663, "alloc-1", "resume");
    const revokeTx = buildAllocationLifecycleTx(4663, "alloc-1", "revoke");
    expect(pauseTx.data).not.toBe(resumeTx.data);
    expect(resumeTx.data).not.toBe(revokeTx.data);
  });
});
