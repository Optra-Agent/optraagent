// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

interface IERC20Minimal {
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
    function transfer(address to, uint256 amount) external returns (bool);
    function balanceOf(address account) external view returns (uint256);
}

/**
 * @title CreatorFeeRouter
 * @notice Transparent, fee-capped router for OPTRA Network creator & platform fees.
 *         Enforces hard protocol caps (<= 2.00% creator fee, <= 1.00% platform fee) and emergency disablement.
 */
contract CreatorFeeRouter {
    uint16 public constant MAX_CREATOR_FEE_BPS = 200;
    uint16 public constant MAX_PLATFORM_FEE_BPS = 100;
    uint16 public constant BPS_DENOMINATOR = 10_000;

    address public admin;
    address public platformFeeRecipient;
    uint16 public platformFeeBps;
    bool public creatorFeeRouteDisabled;

    uint256 private _locked = 1;

    struct AgentFeeConfig {
        address recipient;
        uint16 creatorFeeBps;
        bool configured;
    }

    mapping(bytes32 => AgentFeeConfig) public agentFees;

    event PlatformFeeUpdated(address indexed recipient, uint16 feeBps);
    event AgentFeeUpdated(bytes32 indexed agentId, address indexed recipient, uint16 creatorFeeBps);
    event CreatorFeeRouteStatusChanged(bool disabled);
    event FeeRouted(
        bytes32 indexed agentId,
        address indexed token,
        address indexed recipient,
        uint256 creatorFee,
        uint256 platformFee
    );

    error Unauthorized();
    error InvalidAddress();
    error FeeCapExceeded();
    error TransferFailed();
    error Reentrancy();

    modifier onlyAdmin() {
        if (msg.sender != admin) revert Unauthorized();
        _;
    }

    modifier nonReentrant() {
        if (_locked != 1) revert Reentrancy();
        _locked = 2;
        _;
        _locked = 1;
    }

    constructor(address initialAdmin, address initialPlatformRecipient, uint16 initialPlatformFeeBps) {
        if (initialAdmin == address(0) || initialPlatformRecipient == address(0)) revert InvalidAddress();
        if (initialPlatformFeeBps > MAX_PLATFORM_FEE_BPS) revert FeeCapExceeded();
        admin = initialAdmin;
        platformFeeRecipient = initialPlatformRecipient;
        platformFeeBps = initialPlatformFeeBps;
    }

    function setAdmin(address newAdmin) external onlyAdmin {
        if (newAdmin == address(0)) revert InvalidAddress();
        admin = newAdmin;
    }

    function setPlatformFeeConfig(address recipient, uint16 feeBps) external onlyAdmin {
        if (recipient == address(0)) revert InvalidAddress();
        if (feeBps > MAX_PLATFORM_FEE_BPS) revert FeeCapExceeded();
        platformFeeRecipient = recipient;
        platformFeeBps = feeBps;
        emit PlatformFeeUpdated(recipient, feeBps);
    }

    function setAgentFeeConfig(bytes32 agentId, address recipient, uint16 creatorFeeBps) external onlyAdmin {
        if (recipient == address(0)) revert InvalidAddress();
        if (creatorFeeBps > MAX_CREATOR_FEE_BPS) revert FeeCapExceeded();
        agentFees[agentId] = AgentFeeConfig({
            recipient: recipient,
            creatorFeeBps: creatorFeeBps,
            configured: true
        });
        emit AgentFeeUpdated(agentId, recipient, creatorFeeBps);
    }

    function setCreatorFeeRouteDisabled(bool disabled) external onlyAdmin {
        creatorFeeRouteDisabled = disabled;
        emit CreatorFeeRouteStatusChanged(disabled);
    }

    function previewFees(bytes32 agentId, uint256 notionalAmount)
        public
        view
        returns (uint256 creatorFee, uint256 platformFee)
    {
        AgentFeeConfig memory cfg = agentFees[agentId];
        if (!creatorFeeRouteDisabled && cfg.configured && cfg.creatorFeeBps > 0) {
            creatorFee = (notionalAmount * cfg.creatorFeeBps) / BPS_DENOMINATOR;
        }
        if (platformFeeBps > 0) {
            platformFee = (notionalAmount * platformFeeBps) / BPS_DENOMINATOR;
        }
    }

    function routeFee(bytes32 agentId, address token, uint256 notionalAmount)
        external
        nonReentrant
        returns (uint256 creatorFee, uint256 platformFee)
    {
        if (token == address(0)) revert InvalidAddress();
        (creatorFee, platformFee) = previewFees(agentId, notionalAmount);

        AgentFeeConfig memory cfg = agentFees[agentId];
        if (creatorFee > 0) {
            bool ok1 = IERC20Minimal(token).transferFrom(msg.sender, cfg.recipient, creatorFee);
            if (!ok1) revert TransferFailed();
        }
        if (platformFee > 0) {
            bool ok2 = IERC20Minimal(token).transferFrom(msg.sender, platformFeeRecipient, platformFee);
            if (!ok2) revert TransferFailed();
        }

        emit FeeRouted(agentId, token, cfg.recipient, creatorFee, platformFee);
    }
}
