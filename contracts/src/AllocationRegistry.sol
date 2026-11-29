// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {AgentListingRegistry} from "./AgentListingRegistry.sol";
import {CreatorFeeRouter, IERC20Minimal} from "./CreatorFeeRouter.sol";

/**
 * @title AllocationRegistry
 * @notice Non-custodial allocation & scoped execution authorization registry for OPTRA Network Capital.
 *         - Builders can NEVER withdraw follower capital.
 *         - Follower risk limits, version pinning, pause, and revocation always have final authority.
 *         - Supports bounded allowlisted Mainnet pilot caps and emergency controls.
 */
contract AllocationRegistry {
    uint8 public constant POLICY_PIN_VERSION = 0;
    uint8 public constant POLICY_REQUIRE_APPROVAL = 1;
    uint8 public constant POLICY_AUTO_NON_MATERIAL = 2;

    struct Allocation {
        address follower;
        bytes32 agentId;
        bytes32 pinnedVersionHash;
        uint8 versionPolicy;
        uint256 maxAllocatedCapital;
        uint256 activeCapital;
        uint256 maxPerTradeCapital;
        uint256 maxDailyLoss;
        uint16 maxOpenPositions;
        address executor;
        uint64 delegationExpiry;
        bool paused;
        bool revoked;
        bytes32 policyHash;
    }

    AgentListingRegistry public immutable listingRegistry;
    CreatorFeeRouter public immutable feeRouter;
    IERC20Minimal public immutable asset;

    address public admin;
    bool public globalEmergencyStop;
    bool public pilotAllowlistEnabled;
    uint256 public pilotMaxAllocationCap;

    uint256 private _locked = 1;

    mapping(bytes32 => Allocation) private _allocations;
    mapping(bytes32 => uint256) private _followerBalance;
    mapping(address => bool) public pilotAllowlist;
    mapping(bytes32 => bool) public agentPaused;
    mapping(address => bool) public builderPaused;
    mapping(bytes32 => mapping(bytes32 => bool)) public usedSignals;

    event AllocationCreated(
        bytes32 indexed allocationId,
        address indexed follower,
        bytes32 indexed agentId,
        bytes32 versionHash,
        uint256 maxAllocatedCapital
    );
    event AllocationPaused(bytes32 indexed allocationId);
    event AllocationResumed(bytes32 indexed allocationId);
    event AllocationRevoked(bytes32 indexed allocationId);
    event FreeCapitalWithdrawn(bytes32 indexed allocationId, address indexed follower, uint256 amount);
    event VersionApproved(bytes32 indexed allocationId, bytes32 indexed newVersionHash);
    event ExecutionAuthorized(
        bytes32 indexed allocationId,
        bytes32 indexed signalId,
        bytes32 indexed versionHash,
        uint256 tradeSize,
        address targetVenue
    );
    event ExecutionSettled(bytes32 indexed allocationId, uint256 releasedCapital);
    event GlobalEmergencyStopUpdated(bool active);
    event PilotAllowlistUpdated(address indexed account, bool allowed);

    error Unauthorized();
    error InvalidParameters();
    error VersionNotRegistered();
    error AllocationAlreadyExists();
    error AllocationNotFound();
    error AllocationIsRevoked();
    error AllocationIsPaused();
    error EmergencyStopActive();
    error DelegationExpired();
    error VersionMismatch();
    error RiskLimitExceeded();
    error InsufficientFreeCapital();
    error SignalAlreadyUsed();
    error PilotCapExceeded();
    error TransferFailed();
    error Reentrancy();

    modifier onlyAdmin() {
        if (msg.sender != admin) revert Unauthorized();
        _;
    }

    modifier onlyFollower(bytes32 allocationId) {
        Allocation storage alloc = _allocations[allocationId];
        if (alloc.follower == address(0)) revert AllocationNotFound();
        if (alloc.follower != msg.sender) revert Unauthorized();
        _;
    }

    modifier nonReentrant() {
        if (_locked != 1) revert Reentrancy();
        _locked = 2;
        _;
        _locked = 1;
    }

    constructor(
        address initialAdmin,
        address listingRegistryAddress,
        address feeRouterAddress,
        address assetAddress,
        bool enablePilotAllowlist,
        uint256 initialPilotMaxCap
    ) {
        if (
            initialAdmin == address(0) ||
            listingRegistryAddress == address(0) ||
            feeRouterAddress == address(0) ||
            assetAddress == address(0)
        ) revert InvalidParameters();

        admin = initialAdmin;
        listingRegistry = AgentListingRegistry(listingRegistryAddress);
        feeRouter = CreatorFeeRouter(feeRouterAddress);
        asset = IERC20Minimal(assetAddress);
        pilotAllowlistEnabled = enablePilotAllowlist;
        pilotMaxAllocationCap = initialPilotMaxCap;
    }

    function setPilotAllowlist(address account, bool allowed) external onlyAdmin {
        pilotAllowlist[account] = allowed;
        emit PilotAllowlistUpdated(account, allowed);
    }

    function setPilotConfig(bool enabled, uint256 maxCap) external onlyAdmin {
        pilotAllowlistEnabled = enabled;
        pilotMaxAllocationCap = maxCap;
    }

    function setGlobalEmergencyStop(bool active) external onlyAdmin {
        globalEmergencyStop = active;
        emit GlobalEmergencyStopUpdated(active);
    }

    function setAgentPaused(bytes32 agentId, bool paused) external onlyAdmin {
        agentPaused[agentId] = paused;
    }

    function setBuilderPaused(address builder, bool paused) external onlyAdmin {
        builderPaused[builder] = paused;
    }

    function createAllocation(
        bytes32 allocationId,
        bytes32 agentId,
        bytes32 versionHash,
        uint8 versionPolicy,
        uint256 maxAllocatedCapital,
        uint256 maxPerTradeCapital,
        uint256 maxDailyLoss,
        uint16 maxOpenPositions,
        address executor,
        uint64 delegationExpiry,
        bytes32 policyHash
    ) external nonReentrant {
        if (globalEmergencyStop) revert EmergencyStopActive();
        if (pilotAllowlistEnabled && !pilotAllowlist[msg.sender]) revert Unauthorized();
        if (pilotMaxAllocationCap > 0 && maxAllocatedCapital > pilotMaxAllocationCap) {
            revert PilotCapExceeded();
        }
        if (allocationId == bytes32(0) || maxAllocatedCapital == 0) revert InvalidParameters();
        if (maxPerTradeCapital == 0 || maxPerTradeCapital > maxAllocatedCapital) revert InvalidParameters();
        if (maxDailyLoss == 0 || maxDailyLoss > maxAllocatedCapital) revert InvalidParameters();
        if (maxOpenPositions == 0 || versionPolicy > POLICY_AUTO_NON_MATERIAL) revert InvalidParameters();
        if (_allocations[allocationId].follower != address(0)) revert AllocationAlreadyExists();
        if (!listingRegistry.isVersionRegistered(agentId, versionHash)) revert VersionNotRegistered();

        AgentListingRegistry.AgentRecord memory agentRec = listingRegistry.getAgent(agentId);
        if (!agentRec.exists || agentRec.archived) revert InvalidParameters();

        bool ok = asset.transferFrom(msg.sender, address(this), maxAllocatedCapital);
        if (!ok) revert TransferFailed();

        _allocations[allocationId] = Allocation({
            follower: msg.sender,
            agentId: agentId,
            pinnedVersionHash: versionHash,
            versionPolicy: versionPolicy,
            maxAllocatedCapital: maxAllocatedCapital,
            activeCapital: 0,
            maxPerTradeCapital: maxPerTradeCapital,
            maxDailyLoss: maxDailyLoss,
            maxOpenPositions: maxOpenPositions,
            executor: executor,
            delegationExpiry: delegationExpiry,
            paused: false,
            revoked: false,
            policyHash: policyHash
        });
        _followerBalance[allocationId] = maxAllocatedCapital;

        emit AllocationCreated(allocationId, msg.sender, agentId, versionHash, maxAllocatedCapital);
    }

    function pauseAllocation(bytes32 allocationId) external onlyFollower(allocationId) {
        Allocation storage alloc = _allocations[allocationId];
        if (alloc.revoked) revert AllocationIsRevoked();
        alloc.paused = true;
        emit AllocationPaused(allocationId);
    }

    function resumeAllocation(bytes32 allocationId) external onlyFollower(allocationId) {
        Allocation storage alloc = _allocations[allocationId];
        if (alloc.revoked) revert AllocationIsRevoked();
        alloc.paused = false;
        emit AllocationResumed(allocationId);
    }

    function revokeAllocation(bytes32 allocationId) external onlyFollower(allocationId) {
        Allocation storage alloc = _allocations[allocationId];
        if (alloc.revoked) revert AllocationIsRevoked();
        alloc.paused = true;
        alloc.revoked = true;
        alloc.executor = address(0);
        emit AllocationRevoked(allocationId);
    }

    function withdrawFreeCapital(bytes32 allocationId, uint256 amount)
        external
        nonReentrant
        onlyFollower(allocationId)
    {
        Allocation storage alloc = _allocations[allocationId];
        uint256 freeBalance = _followerBalance[allocationId] - alloc.activeCapital;
        if (amount == 0 || amount > freeBalance) revert InsufficientFreeCapital();

        _followerBalance[allocationId] -= amount;
        bool ok = asset.transfer(alloc.follower, amount);
        if (!ok) revert TransferFailed();

        emit FreeCapitalWithdrawn(allocationId, alloc.follower, amount);
    }

    function approveVersionUpdate(bytes32 allocationId, bytes32 newVersionHash)
        external
        onlyFollower(allocationId)
    {
        Allocation storage alloc = _allocations[allocationId];
        if (alloc.revoked) revert AllocationIsRevoked();
        if (!listingRegistry.isVersionRegistered(alloc.agentId, newVersionHash)) {
            revert VersionNotRegistered();
        }
        alloc.pinnedVersionHash = newVersionHash;
        emit VersionApproved(allocationId, newVersionHash);
    }

    function authorizeAndRecordExecution(
        bytes32 allocationId,
        bytes32 signalId,
        bytes32 versionHash,
        uint256 tradeSize,
        address targetVenue
    ) external nonReentrant {
        Allocation storage alloc = _allocations[allocationId];
        if (alloc.follower == address(0)) revert AllocationNotFound();
        if (msg.sender != alloc.follower) {
            if (msg.sender != alloc.executor || alloc.executor == address(0)) revert Unauthorized();
            if (alloc.delegationExpiry != 0 && block.timestamp > alloc.delegationExpiry) {
                revert DelegationExpired();
            }
        }

        AgentListingRegistry.AgentRecord memory agentRec = listingRegistry.getAgent(alloc.agentId);
        if (globalEmergencyStop || agentPaused[alloc.agentId] || builderPaused[agentRec.builder]) {
            revert EmergencyStopActive();
        }
        if (alloc.revoked) revert AllocationIsRevoked();
        if (alloc.paused) revert AllocationIsPaused();
        if (versionHash != alloc.pinnedVersionHash) revert VersionMismatch();
        if (usedSignals[allocationId][signalId]) revert SignalAlreadyUsed();
        if (tradeSize == 0 || tradeSize > alloc.maxPerTradeCapital) revert RiskLimitExceeded();

        (uint256 creatorFee, uint256 platformFee) = feeRouter.previewFees(alloc.agentId, tradeSize);
        uint256 totalRequired = tradeSize + creatorFee + platformFee;
        uint256 freeBalance = _followerBalance[allocationId] - alloc.activeCapital;
        if (totalRequired > freeBalance) revert InsufficientFreeCapital();

        usedSignals[allocationId][signalId] = true;
        alloc.activeCapital += tradeSize;

        if (creatorFee + platformFee > 0) {
            _followerBalance[allocationId] -= (creatorFee + platformFee);
            if (creatorFee > 0) {
                (address recipient, , ) = feeRouter.agentFees(alloc.agentId);
                if (!asset.transfer(recipient, creatorFee)) revert TransferFailed();
            }
            if (platformFee > 0) {
                if (!asset.transfer(feeRouter.platformFeeRecipient(), platformFee)) {
                    revert TransferFailed();
                }
            }
        }

        emit ExecutionAuthorized(allocationId, signalId, versionHash, tradeSize, targetVenue);
    }

    function settleExecutionReturn(bytes32 allocationId, uint256 releasedCapital)
        external
        onlyFollower(allocationId)
    {
        Allocation storage alloc = _allocations[allocationId];
        if (releasedCapital > alloc.activeCapital) revert InvalidParameters();
        alloc.activeCapital -= releasedCapital;
        emit ExecutionSettled(allocationId, releasedCapital);
    }

    function getAllocation(bytes32 allocationId) external view returns (Allocation memory) {
        return _allocations[allocationId];
    }

    function getFollowerBalance(bytes32 allocationId) external view returns (uint256 total, uint256 free) {
        Allocation storage alloc = _allocations[allocationId];
        total = _followerBalance[allocationId];
        free = total >= alloc.activeCapital ? total - alloc.activeCapital : 0;
    }
}
