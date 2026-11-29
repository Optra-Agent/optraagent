import { encodeFunctionData, parseAbi } from "viem";
import {
  ALLOCATION_REGISTRY_ABI,
  computeBytes32Id,
} from "./contracts";
import {
  getAllocationRegistryAddress,
  toUsdgBaseUnits,
} from "./capital-onchain";

const SETTLEMENT_ABI = parseAbi([
  "function settleExecutionReturn(bytes32 allocationId, uint256 returnedAmount) external",
]);

export type FollowerExecutionRequest = {
  chainId: 4663 | 46630;
  allocationId: string;
  signalId: string;
  versionId: string;
  requestedSizeUsd: number;
  availableCapitalUsd: number;
  maxPerTradeCapitalUsd: number;
  dailyLossUsd: number;
  maxDailyLossUsd: number;
  openPositions: number;
  maxOpenPositions: number;
  targetVenue: `0x${string}`;
  creatorFeeBps: number;
  platformFeeBps: number;
};

export function prepareFollowerExecution(req: FollowerExecutionRequest): {
  to: `0x${string}`;
  data: `0x${string}`;
  tradeSizeBaseUnits: bigint;
  creatorFeeBaseUnits: bigint;
  platformFeeBaseUnits: bigint;
} {
  if (req.requestedSizeUsd <= 0) {
    throw new Error("Trade size must be positive");
  }
  if (req.requestedSizeUsd > req.maxPerTradeCapitalUsd) {
    throw new Error(
      `Risk limit exceeded: ${req.requestedSizeUsd} USDG > per-trade cap ${req.maxPerTradeCapitalUsd} USDG`,
    );
  }
  if (req.requestedSizeUsd > req.availableCapitalUsd) {
    throw new Error(
      `Insufficient available capital: ${req.availableCapitalUsd} USDG < ${req.requestedSizeUsd} USDG`,
    );
  }
  if (req.dailyLossUsd >= req.maxDailyLossUsd) {
    throw new Error(`Daily loss cap reached: ${req.dailyLossUsd} >= ${req.maxDailyLossUsd}`);
  }
  if (req.openPositions >= req.maxOpenPositions) {
    throw new Error(
      `Max open positions reached: ${req.openPositions} >= ${req.maxOpenPositions}`,
    );
  }
  if (req.creatorFeeBps > 200 || req.platformFeeBps > 100) {
    throw new Error("Fee bps exceeds contract cap (creator <= 200, platform <= 100)");
  }

  const to = getAllocationRegistryAddress(req.chainId);
  if (!to) {
    throw new Error(`AllocationRegistry is not deployed on chain ${req.chainId}`);
  }

  const tradeSizeBaseUnits = toUsdgBaseUnits(req.requestedSizeUsd);
  const creatorFeeBaseUnits = (tradeSizeBaseUnits * BigInt(req.creatorFeeBps)) / 10_000n;
  const platformFeeBaseUnits = (tradeSizeBaseUnits * BigInt(req.platformFeeBps)) / 10_000n;

  const data = encodeFunctionData({
    abi: ALLOCATION_REGISTRY_ABI,
    functionName: "authorizeAndRecordExecution",
    args: [
      computeBytes32Id(req.allocationId),
      computeBytes32Id(req.signalId),
      computeBytes32Id(req.versionId),
      tradeSizeBaseUnits,
      req.targetVenue,
    ],
  });

  return {
    to,
    data,
    tradeSizeBaseUnits,
    creatorFeeBaseUnits,
    platformFeeBaseUnits,
  };
}

export function prepareFollowerSettlement(
  chainId: 4663 | 46630,
  allocationId: string,
  returnedCapitalUsd: number,
): { to: `0x${string}`; data: `0x${string}`; returnedBaseUnits: bigint } {
  const to = getAllocationRegistryAddress(chainId);
  if (!to) {
    throw new Error(`AllocationRegistry is not deployed on chain ${chainId}`);
  }
  const returnedBaseUnits = toUsdgBaseUnits(returnedCapitalUsd);
  const data = encodeFunctionData({
    abi: SETTLEMENT_ABI,
    functionName: "settleExecutionReturn",
    args: [computeBytes32Id(allocationId), returnedBaseUnits],
  });
  return { to, data, returnedBaseUnits };
}
