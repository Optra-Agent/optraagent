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
    testnetAddress: "0x4d137954087b2e7d8b4248a1fea4bf6b0a0a39ac",
    testnetDeployTx: "0xf5455d04a69aa8cf48616ca8a4060d785301841c9969989494667e443f2d27b2",
    mainnetAddress: "0xccbe990b11a9a006eae245e3a5c928f70c77301c",
    mainnetDeployTx: "0xb33eae7beda370334579b7f43f32f3f1dfaf0af361726c007e9ce1927eba1957",
    status: "MAINNET_PILOT_LIVE",
  },
  {
    name: "CreatorFeeRouter",
    testnetAddress: "0x660580ad90b3df87b014493c0f5287d9e39f2435",
    testnetDeployTx: "0x64df95b508c42b66c75384a5d9e24a372514b84fe4316e113cf983ab8613e7a4",
    mainnetAddress: "0x3bEfc493d55294CbFC1880fFE55603124574473e",
    mainnetDeployTx: "0x3800940ab8cd21a6c02e49de537359adaf1eddd0daf189987e61509ea5cb7f46",
    status: "MAINNET_PILOT_LIVE",
  },
  {
    name: "AllocationRegistry",
    testnetAddress: "0x4957c77b79924eb166194c94f0a759dff1dc9d9f",
    testnetDeployTx: "0x3156b77e210a4b6969b1f476253fa1b9ad7ae26bb201a2828026b37d12ee4074",
    mainnetAddress: "0xdd4f638be76352dbcb42e2313e5a715a58faace7",
    mainnetDeployTx: "0x9d78ddb7131f012e7cb8a9c558158248324c66b86a0e4478f098cc9b9d1c5c14",
    status: "MAINNET_PILOT_LIVE",
  },
];

export const NVDA_SHIELD_MAINNET_PUBLICATION = {
  chainId: 4663 as const,
  registryAddress: "0xccbe990b11a9a006eae245e3a5c928f70c77301c" as `0x${string}`,
  txHash: "0x64ad3de824c44837c9e1247d359aacafa84ab532441fc39df8906d5663eb4796" as `0x${string}`,
  agentId: "0x18b06670bee02a331ae593dfc8ef6b0f10e6783640f0f7d96fe0f1b26e533dec" as `0x${string}`,
  versionHash: "0xee7720b1de0897bf8c63f0ca08c50c1fa5de95406e5c561a6da770844504e1b8" as `0x${string}`,
  metadataURI: "https://optraagent.cc/api/public/v1/agents/nvda-shield",
} as const;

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
