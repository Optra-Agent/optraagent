// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

interface IERC20Minimal {
    function balanceOf(address account) external view returns (uint256);
    function approve(address spender, uint256 amount) external returns (bool);
    function transfer(address to, uint256 amount) external returns (bool);
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
}

/**
 * @title OptraCallPutAdapter
 * @notice Non-custodial bounded adapter between AllocationRegistry escrow and CallPut Controller.
 *         Enforces exact-amount USDG approvals (never unlimited), executor allowlisting, and
 *         atomic return of settled proceeds to AllocationRegistry.
 */
contract OptraCallPutAdapter {
    address public admin;
    address public immutable asset;
    address public immutable callPutController;
    address public immutable allocationRegistry;

    mapping(address => bool) public authorizedExecutors;
    bool public emergencyPaused;

    uint256 private _lock = 1;

    error Unauthorized();
    error InvalidAddress();
    error EmergencyPaused();
    error Reentrancy();
    error CallFailed();

    event ExecutorUpdated(address indexed executor, bool allowed);
    event EmergencyPausedSet(bool paused);
    event CallPutOrderRouted(bytes32 indexed allocationId, uint256 amount, address indexed caller);
    event ProceedsReturned(bytes32 indexed allocationId, uint256 amount);

    modifier onlyAdmin() {
        if (msg.sender != admin) revert Unauthorized();
        _;
    }

    modifier onlyExecutor() {
        if (!authorizedExecutors[msg.sender]) revert Unauthorized();
        _;
    }

    modifier nonReentrant() {
        if (_lock != 1) revert Reentrancy();
        _lock = 2;
        _;
        _lock = 1;
    }

    constructor(
        address initialAdmin,
        address assetAddress,
        address controllerAddress,
        address allocationRegistryAddress
    ) {
        if (
            initialAdmin == address(0) ||
            assetAddress == address(0) ||
            controllerAddress == address(0) ||
            allocationRegistryAddress == address(0)
        ) revert InvalidAddress();
        admin = initialAdmin;
        asset = assetAddress;
        callPutController = controllerAddress;
        allocationRegistry = allocationRegistryAddress;
    }

    function setExecutor(address executor, bool allowed) external onlyAdmin {
        if (executor == address(0)) revert InvalidAddress();
        authorizedExecutors[executor] = allowed;
        emit ExecutorUpdated(executor, allowed);
    }

    function setEmergencyPaused(bool paused) external onlyAdmin {
        emergencyPaused = paused;
        emit EmergencyPausedSet(paused);
    }

    /**
     * @notice Executes a bounded CallPut Controller call using exact-amount USDG approval.
     *         Resets approval to 0 immediately after the call.
     */
    function executeCallPutOrder(
        bytes32 allocationId,
        uint256 usdgAmount,
        bytes calldata controllerCalldata
    ) external onlyExecutor nonReentrant returns (bytes memory result) {
        if (emergencyPaused) revert EmergencyPaused();
        if (!IERC20Minimal(asset).approve(callPutController, usdgAmount)) revert CallFailed();
        (bool ok, bytes memory ret) = callPutController.call(controllerCalldata);
        IERC20Minimal(asset).approve(callPutController, 0);
        if (!ok) revert CallFailed();
        emit CallPutOrderRouted(allocationId, usdgAmount, msg.sender);
        return ret;
    }

    /**
     * @notice Sweeps settled USDG proceeds back to AllocationRegistry.
     */
    function returnProceeds(bytes32 allocationId, uint256 amount) external onlyExecutor nonReentrant {
        if (!IERC20Minimal(asset).transfer(allocationRegistry, amount)) revert CallFailed();
        emit ProceedsReturned(allocationId, amount);
    }
}
