import { describe, expect, it } from "vitest";
import {
  AGENT_LISTING_REGISTRY_ABI,
  ALLOCATION_REGISTRY_ABI,
  CREATOR_FEE_ROUTER_ABI,
  NETWORK_CONTRACT_MANIFEST,
  ROBINHOOD_MAINNET,
  ROBINHOOD_TESTNET,
  computeBytes32Id,
  networkExplorerTxUrl,
} from "../../lib/network/contracts";

describe("OPTRA Network contract bindings & manifest", () => {
  it("defines all three compiled contracts without fabricated addresses", () => {
    expect(NETWORK_CONTRACT_MANIFEST.map((c) => c.name)).toEqual([
      "AgentListingRegistry",
      "CreatorFeeRouter",
      "AllocationRegistry",
    ]);

    for (const entry of NETWORK_CONTRACT_MANIFEST) {
      expect(entry.status).toBe("MAINNET_PILOT_LIVE");
      expect(entry.testnetAddress).toMatch(/^0x[0-9a-fA-F]{40}$/);
      expect(entry.testnetDeployTx).toMatch(/^0x[0-9a-fA-F]{64}$/);
      expect(entry.mainnetAddress).toMatch(/^0x[0-9a-fA-F]{40}$/);
      expect(entry.mainnetDeployTx).toMatch(/^0x[0-9a-fA-F]{64}$/);
    }
  });

  it("computes deterministic bytes32 identifiers and explorer links", () => {
    const idA = computeBytes32Id("nvda-shield");
    const idB = computeBytes32Id("nvda-shield");
    expect(idA).toBe(idB);
    expect(idA).toMatch(/^0x[0-9a-f]{64}$/);

    const txHash = ("0x" + "ab".repeat(32)) as `0x${string}`;
    expect(networkExplorerTxUrl(ROBINHOOD_TESTNET.chainId, txHash)).toBe(
      `${ROBINHOOD_TESTNET.explorerUrl}/tx/${txHash}`,
    );
    expect(networkExplorerTxUrl(ROBINHOOD_MAINNET.chainId, txHash)).toBe(
      `${ROBINHOOD_MAINNET.explorerUrl}/tx/${txHash}`,
    );
  });

  it("exports valid parsed ABIs for all three registries", () => {
    const listingFns = AGENT_LISTING_REGISTRY_ABI.filter((x) => x.type === "function").map(
      (x) => x.name,
    );
    expect(listingFns).toContain("publishAgent");
    expect(listingFns).toContain("publishVersion");
    expect(listingFns).toContain("archiveAgent");

    const feeFns = CREATOR_FEE_ROUTER_ABI.filter((x) => x.type === "function").map((x) => x.name);
    expect(feeFns).toContain("MAX_CREATOR_FEE_BPS");
    expect(feeFns).toContain("MAX_PLATFORM_FEE_BPS");
    expect(feeFns).toContain("previewFees");

    const allocFns = ALLOCATION_REGISTRY_ABI.filter((x) => x.type === "function").map(
      (x) => x.name,
    );
    expect(allocFns).toContain("createAllocation");
    expect(allocFns).toContain("pauseAllocation");
    expect(allocFns).toContain("resumeAllocation");
    expect(allocFns).toContain("revokeAllocation");
    expect(allocFns).toContain("withdrawFreeCapital");
    expect(allocFns).toContain("authorizeAndRecordExecution");
  });
});
