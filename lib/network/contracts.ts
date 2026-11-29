import { keccak256, parseAbi, stringToBytes } from "viem";

export const ROBINHOOD_TESTNET = {
  chainId: 46630,
  name: "Robinhood Chain Testnet",
  rpcUrl: "https://rpc.testnet.chain.robinhood.com",
  explorerUrl: "https://explorer.testnet.chain.robinhood.com",
} as const;

export const ROBINHOOD_MAINNET = {
  chainId: 4663,
  name: "Robinhood Chain Mainnet",
  rpcUrl: "https://rpc.mainnet.chain.robinhood.com",
  explorerUrl: "https://robinhoodchain.blockscout.com",
} as const;

export type NetworkContractDeployment = {
  name: "AgentListingRegistry" | "AllocationRegistry" | "CreatorFeeRouter";
  testnetAddress: `0x${string}` | null;
  testnetDeployTx: `0x${string}` | null;
  mainnetAddress: `0x${string}` | null;
  mainnetDeployTx: `0x${string}` | null;
  status: "COMPILED_AND_TESTED" | "TESTNET_DEPLOYED" | "MAINNET_PILOT_LIVE";
};

export const NETWORK_CONTRACT_MANIFEST: readonly NetworkContractDeployment[] = [
  {
    name: "AgentListingRegistry",
    testnetAddress: null,
    testnetDeployTx: null,
    mainnetAddress: null,
    mainnetDeployTx: null,
    status: "COMPILED_AND_TESTED",
  },
  {
    name: "CreatorFeeRouter",
    testnetAddress: null,
    testnetDeployTx: null,
    mainnetAddress: null,
    mainnetDeployTx: null,
    status: "COMPILED_AND_TESTED",
  },
  {
    name: "AllocationRegistry",
    testnetAddress: null,
    testnetDeployTx: null,
    mainnetAddress: null,
    mainnetDeployTx: null,
    status: "COMPILED_AND_TESTED",
  },
];

export const AGENT_LISTING_REGISTRY_ABI = parseAbi([
  "function publishAgent(bytes32 agentId, bytes32 versionHash, string metadataURI) external",
  "function publishVersion(bytes32 agentId, bytes32 versionHash, string metadataURI) external",
  "function archiveAgent(bytes32 agentId) external",
  "function isVersionRegistered(bytes32 agentId, bytes32 versionHash) external view returns (bool)",
  "function getVersionCount(bytes32 agentId) external view returns (uint256)",
  "event AgentPublished(bytes32 indexed agentId, address indexed builder, bytes32 versionHash, string metadataURI)",
  "event AgentVersionPublished(bytes32 indexed agentId, bytes32 indexed versionHash, string metadataURI)",
  "event AgentArchived(bytes32 indexed agentId)",
]);

export const CREATOR_FEE_ROUTER_ABI = parseAbi([
  "function MAX_CREATOR_FEE_BPS() external view returns (uint16)",
  "function MAX_PLATFORM_FEE_BPS() external view returns (uint16)",
  "function previewFees(bytes32 agentId, uint256 notionalAmount) external view returns (uint256 creatorFee, uint256 platformFee)",
  "function creatorFeeRouteDisabled() external view returns (bool)",
  "event FeeRouted(bytes32 indexed agentId, address indexed token, address indexed recipient, uint256 creatorFee, uint256 platformFee)",
]);

export const ALLOCATION_REGISTRY_ABI = parseAbi([
  "function createAllocation(bytes32 allocationId, bytes32 agentId, bytes32 versionHash, uint8 versionPolicy, uint256 maxAllocatedCapital, uint256 maxPerTradeCapital, uint256 maxDailyLoss, uint16 maxOpenPositions, address executor, uint64 delegationExpiry, bytes32 policyHash) external",
  "function pauseAllocation(bytes32 allocationId) external",
  "function resumeAllocation(bytes32 allocationId) external",
  "function revokeAllocation(bytes32 allocationId) external",
  "function withdrawFreeCapital(bytes32 allocationId, uint256 amount) external",
  "function approveVersionUpdate(bytes32 allocationId, bytes32 newVersionHash) external",
  "function authorizeAndRecordExecution(bytes32 allocationId, bytes32 signalId, bytes32 versionHash, uint256 tradeSize, address targetVenue) external",
  "function getFollowerBalance(bytes32 allocationId) external view returns (uint256 total, uint256 free)",
  "function globalEmergencyStop() external view returns (bool)",
  "event AllocationCreated(bytes32 indexed allocationId, address indexed follower, bytes32 indexed agentId, bytes32 versionHash, uint256 maxAllocatedCapital)",
  "event ExecutionAuthorized(bytes32 indexed allocationId, bytes32 indexed signalId, bytes32 indexed versionHash, uint256 tradeSize, address targetVenue)",
]);

export function computeBytes32Id(rawId: string): `0x${string}` {
  return keccak256(stringToBytes(rawId));
}

export function networkExplorerTxUrl(
  chainId: 4663 | 46630,
  txHash: `0x${string}`,
): string {
  const base =
    chainId === 46630 ? ROBINHOOD_TESTNET.explorerUrl : ROBINHOOD_MAINNET.explorerUrl;
  return `${base}/tx/${txHash}`;
}
