import { encodeFunctionData, parseAbi } from "viem";
import {
  ALLOCATION_REGISTRY_ABI,
  NETWORK_CONTRACT_MANIFEST,
  computeBytes32Id,
} from "./contracts";

export const MAINNET_USDG_ADDRESS = "0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168" as const;
export const USDG_DECIMALS = 6;
export const PILOT_MAX_ALLOCATION_USDG = 1000;

export const ERC20_USDG_ABI = parseAbi([
  "function balanceOf(address account) external view returns (uint256)",
  "function allowance(address owner, address spender) external view returns (uint256)",
  "function approve(address spender, uint256 amount) external returns (bool)",
  "function decimals() external view returns (uint8)",
]);

export function isRealMoneyCapitalEnabled(): boolean {
  return (
    process.env.NEXT_PUBLIC_CAPITAL_REAL_MONEY_ENABLED === "true" &&
    process.env.NEXT_PUBLIC_LIVE_TRADING_ENABLED === "true"
  );
}

export function getAllocationRegistryAddress(chainId: 4663 | 46630): `0x${string}` | null {
  const entry = NETWORK_CONTRACT_MANIFEST.find((c) => c.name === "AllocationRegistry");
  if (!entry) return null;
  return chainId === 4663 ? entry.mainnetAddress : entry.testnetAddress;
}

export function toUsdgBaseUnits(amountUsd: number): bigint {
  if (!Number.isFinite(amountUsd) || amountUsd < 0) {
    throw new Error("Invalid USDG amount");
  }
  return BigInt(Math.round(amountUsd * 10 ** USDG_DECIMALS));
}

export function buildUsdgApprovalTx(
  chainId: 4663 | 46630,
  amountUsd: number,
): { to: `0x${string}`; data: `0x${string}` } {
  const spender = getAllocationRegistryAddress(chainId);
  if (!spender) {
    throw new Error(`AllocationRegistry is not deployed on chain ${chainId}`);
  }
  return {
    to: MAINNET_USDG_ADDRESS,
    data: encodeFunctionData({
      abi: ERC20_USDG_ABI,
      functionName: "approve",
      args: [spender, toUsdgBaseUnits(amountUsd)],
    }),
  };
}

export function buildCreateAllocationTx(
  chainId: 4663 | 46630,
  input: {
    allocationId: string;
    agentId: string;
    versionId: string;
    versionPolicy: 0 | 1 | 2;
    maxAllocatedCapitalUsd: number;
    maxPerTradeCapitalUsd: number;
    maxDailyLossUsd: number;
    maxOpenPositions: number;
    executor: `0x${string}`;
    delegationExpiryUnix: number;
    policyHash: `0x${string}`;
  },
): { to: `0x${string}`; data: `0x${string}` } {
  const to = getAllocationRegistryAddress(chainId);
  if (!to) {
    throw new Error(`AllocationRegistry is not deployed on chain ${chainId}`);
  }
  if (input.maxAllocatedCapitalUsd > PILOT_MAX_ALLOCATION_USDG) {
    throw new Error(`Pilot cap exceeded: max ${PILOT_MAX_ALLOCATION_USDG} USDG`);
  }
  if (input.maxPerTradeCapitalUsd > input.maxAllocatedCapitalUsd) {
    throw new Error("Per-trade cap cannot exceed total allocated capital");
  }

  return {
    to,
    data: encodeFunctionData({
      abi: ALLOCATION_REGISTRY_ABI,
      functionName: "createAllocation",
      args: [
        computeBytes32Id(input.allocationId),
        computeBytes32Id(input.agentId),
        computeBytes32Id(input.versionId),
        input.versionPolicy,
        toUsdgBaseUnits(input.maxAllocatedCapitalUsd),
        toUsdgBaseUnits(input.maxPerTradeCapitalUsd),
        toUsdgBaseUnits(input.maxDailyLossUsd),
        input.maxOpenPositions,
        input.executor,
        BigInt(input.delegationExpiryUnix),
        input.policyHash,
      ],
    }),
  };
}

export function buildWithdrawFreeCapitalTx(
  chainId: 4663 | 46630,
  allocationId: string,
  amountUsd: number,
): { to: `0x${string}`; data: `0x${string}` } {
  const to = getAllocationRegistryAddress(chainId);
  if (!to) {
    throw new Error(`AllocationRegistry is not deployed on chain ${chainId}`);
  }
  return {
    to,
    data: encodeFunctionData({
      abi: ALLOCATION_REGISTRY_ABI,
      functionName: "withdrawFreeCapital",
      args: [computeBytes32Id(allocationId), toUsdgBaseUnits(amountUsd)],
    }),
  };
}

export function buildAllocationLifecycleTx(
  chainId: 4663 | 46630,
  allocationId: string,
  action: "pause" | "resume" | "revoke",
): { to: `0x${string}`; data: `0x${string}` } {
  const to = getAllocationRegistryAddress(chainId);
  if (!to) {
    throw new Error(`AllocationRegistry is not deployed on chain ${chainId}`);
  }
  const fnMap = {
    pause: "pauseAllocation",
    resume: "resumeAllocation",
    revoke: "revokeAllocation",
  } as const;
  return {
    to,
    data: encodeFunctionData({
      abi: ALLOCATION_REGISTRY_ABI,
      functionName: fnMap[action],
      args: [computeBytes32Id(allocationId)],
    }),
  };
}
