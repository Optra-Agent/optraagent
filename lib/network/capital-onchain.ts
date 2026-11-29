import {
  createPublicClient,
  createWalletClient,
  custom,
  encodeFunctionData,
  formatUnits,
  http,
  parseAbi,
} from "viem";
import {
  ALLOCATION_REGISTRY_ABI,
  NETWORK_CONTRACT_MANIFEST,
  ROBINHOOD_MAINNET,
  ROBINHOOD_TESTNET,
  computeBytes32Id,
  networkExplorerTxUrl,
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

export function assertServerRealMoneyAuthorized(): void {
  if (
    process.env.CAPITAL_ENABLED !== "true" ||
    process.env.LIVE_TRADING_ENABLED !== "true"
  ) {
    throw new Error(
      "Real-money Capital is disabled on server (CAPITAL_ENABLED and LIVE_TRADING_ENABLED must both be true).",
    );
  }
}

export async function fetchUsdgBalanceAndAllowance(
  chainId: 4663 | 46630,
  owner: `0x${string}`,
): Promise<{ balanceUsd: string; allowanceUsd: string }> {
  const rpcUrl = chainId === 46630 ? ROBINHOOD_TESTNET.rpcUrl : ROBINHOOD_MAINNET.rpcUrl;
  const spender = getAllocationRegistryAddress(chainId);
  const pub = createPublicClient({ transport: http(rpcUrl) });
  const balance = (await pub.readContract({
    address: MAINNET_USDG_ADDRESS,
    abi: ERC20_USDG_ABI,
    functionName: "balanceOf",
    args: [owner],
  })) as bigint;
  const allowance = spender
    ? ((await pub.readContract({
        address: MAINNET_USDG_ADDRESS,
        abi: ERC20_USDG_ABI,
        functionName: "allowance",
        args: [owner, spender],
      })) as bigint)
    : 0n;
  return {
    balanceUsd: formatUnits(balance, USDG_DECIMALS),
    allowanceUsd: formatUnits(allowance, USDG_DECIMALS),
  };
}

export async function fetchOnChainAllocationBalance(
  chainId: 4663 | 46630,
  allocationId: string,
): Promise<{ totalUsd: string; freeUsd: string }> {
  const registry = getAllocationRegistryAddress(chainId);
  if (!registry) {
    return { totalUsd: "0", freeUsd: "0" };
  }
  const rpcUrl = chainId === 46630 ? ROBINHOOD_TESTNET.rpcUrl : ROBINHOOD_MAINNET.rpcUrl;
  const pub = createPublicClient({ transport: http(rpcUrl) });
  const [total, free] = (await pub.readContract({
    address: registry,
    abi: ALLOCATION_REGISTRY_ABI,
    functionName: "getFollowerBalance",
    args: [computeBytes32Id(allocationId)],
  })) as [bigint, bigint];
  return {
    totalUsd: formatUnits(total, USDG_DECIMALS),
    freeUsd: formatUnits(free, USDG_DECIMALS),
  };
}

export async function signAndSendOnChainTx(
  chainId: 4663 | 46630,
  account: `0x${string}`,
  tx: { to: `0x${string}`; data: `0x${string}` },
): Promise<{ txHash: `0x${string}`; explorerUrl: string }> {
  const eth = (
    window as unknown as {
      ethereum?: { request: (args: { method: string; params?: unknown[] }) => Promise<unknown> };
    }
  ).ethereum;
  if (!eth) {
    throw new Error("MetaMask (window.ethereum) not detected.");
  }
  const rpcUrl = chainId === 46630 ? ROBINHOOD_TESTNET.rpcUrl : ROBINHOOD_MAINNET.rpcUrl;
  const pub = createPublicClient({ transport: http(rpcUrl) });
  const wallet = createWalletClient({ account, transport: custom(eth) });
  const txHash = await wallet.sendTransaction({
    account,
    to: tx.to,
    data: tx.data,
    chain: null,
  });
  await pub.waitForTransactionReceipt({ hash: txHash });
  return { txHash, explorerUrl: networkExplorerTxUrl(chainId, txHash) };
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
