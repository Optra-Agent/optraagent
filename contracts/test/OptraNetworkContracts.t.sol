// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Test} from "forge-std/Test.sol";
import {AgentListingRegistry} from "../src/AgentListingRegistry.sol";
import {CreatorFeeRouter, IERC20Minimal} from "../src/CreatorFeeRouter.sol";
import {AllocationRegistry} from "../src/AllocationRegistry.sol";

contract MockUSDG is IERC20Minimal {
    mapping(address => uint256) public balances;
    mapping(address => mapping(address => uint256)) public allowances;

    function mint(address to, uint256 amount) external {
        balances[to] += amount;
    }

    function approve(address spender, uint256 amount) external returns (bool) {
        allowances[msg.sender][spender] = amount;
        return true;
    }

    function balanceOf(address account) external view returns (uint256) {
        return balances[account];
    }

    function transfer(address to, uint256 amount) external virtual returns (bool) {
        if (balances[msg.sender] < amount) return false;
        balances[msg.sender] -= amount;
        balances[to] += amount;
        return true;
    }

    function transferFrom(address from, address to, uint256 amount) external returns (bool) {
        if (balances[from] < amount || allowances[from][msg.sender] < amount) return false;
        allowances[from][msg.sender] -= amount;
        balances[from] -= amount;
        balances[to] += amount;
        return true;
    }
}

contract ReentrantERC20 is MockUSDG {
    AllocationRegistry public target;
    bytes32 public targetAllocId;
    bool public attackOnTransfer;

    function armAttack(AllocationRegistry _target, bytes32 _allocId) external {
        target = _target;
        targetAllocId = _allocId;
        attackOnTransfer = true;
    }

    function transfer(address to, uint256 amount) external override returns (bool) {
        if (attackOnTransfer) {
            attackOnTransfer = false;
            target.withdrawFreeCapital(targetAllocId, 1);
        }
        if (balances[msg.sender] < amount) return false;
        balances[msg.sender] -= amount;
        balances[to] += amount;
        return true;
    }
}

contract OptraNetworkContractsTest is Test {
    AgentListingRegistry public listing;
    CreatorFeeRouter public feeRouter;
    AllocationRegistry public allocation;
    MockUSDG public usdg;

    address public admin = address(0xA11CE);
    address public platformTreasury = address(0xBEEF);
    address public builder = address(0xB0B);
    address public follower = address(0xF011);
    address public executor = address(0xE0EC);
    address public attacker = address(0xBAD);
    address public venue = address(0xCAFE);

    bytes32 public constant AGENT_ID = keccak256("nvda-shield");
    bytes32 public constant V1_HASH = keccak256("nvda-shield-v1.0");
    bytes32 public constant V2_HASH = keccak256("nvda-shield-v2.0");
    bytes32 public constant ALLOC_ID = keccak256("alloc-follower-1");
    bytes32 public constant POLICY_HASH = keccak256("policy-v1");

    function setUp() public {
        usdg = new MockUSDG();
        listing = new AgentListingRegistry();
        feeRouter = new CreatorFeeRouter(admin, platformTreasury, 10); // 0.10%
        allocation = new AllocationRegistry(
            admin,
            address(listing),
            address(feeRouter),
            address(usdg),
            true, // pilot allowlist enabled
            1000e6 // 1,000 USDG pilot cap
        );

        vm.startPrank(admin);
        feeRouter.setAgentFeeConfig(AGENT_ID, builder, 25); // 0.25%
        allocation.setPilotAllowlist(follower, true);
        vm.stopPrank();

        usdg.mint(follower, 2000e6);
        vm.prank(follower);
        usdg.approve(address(allocation), type(uint256).max);
    }

    function testListingPublishVersionAndArchive() public {
        vm.prank(builder);
        listing.publishAgent(AGENT_ID, V1_HASH, "ipfs://optra/nvda-shield-v1");

        AgentListingRegistry.AgentRecord memory rec = listing.getAgent(AGENT_ID);
        assertEq(rec.builder, builder);
        assertEq(rec.currentVersionHash, V1_HASH);
        assertFalse(rec.archived);
        assertEq(listing.getVersionCount(AGENT_ID), 1);

        // Non-builder cannot publish new version or archive
        vm.prank(attacker);
        vm.expectRevert(AgentListingRegistry.NotAgentBuilder.selector);
        listing.publishVersion(AGENT_ID, V2_HASH, "ipfs://hijack");

        // Builder publishes v2
        vm.prank(builder);
        listing.publishVersion(AGENT_ID, V2_HASH, "ipfs://optra/nvda-shield-v2");
        assertEq(listing.getVersionCount(AGENT_ID), 2);
        assertTrue(listing.isVersionRegistered(AGENT_ID, V1_HASH));
        assertTrue(listing.isVersionRegistered(AGENT_ID, V2_HASH));

        // Archive preserves historical versions
        vm.prank(builder);
        listing.archiveAgent(AGENT_ID);
        assertTrue(listing.getAgent(AGENT_ID).archived);
        assertEq(listing.getVersionCount(AGENT_ID), 2);
    }

    function testFeeCapsAndEmergencyDisable() public {
        vm.startPrank(admin);
        vm.expectRevert(CreatorFeeRouter.FeeCapExceeded.selector);
        feeRouter.setAgentFeeConfig(AGENT_ID, builder, 201);

        vm.expectRevert(CreatorFeeRouter.FeeCapExceeded.selector);
        feeRouter.setPlatformFeeConfig(platformTreasury, 101);

        feeRouter.setCreatorFeeRouteDisabled(true);
        (uint256 cFee, uint256 pFee) = feeRouter.previewFees(AGENT_ID, 100e6);
        assertEq(cFee, 0);
        assertEq(pFee, 100_000); // 0.10% of 100e6
        vm.stopPrank();
    }

    function testAllocationLifecycleAndNonCustodialSafety() public {
        vm.prank(builder);
        listing.publishAgent(AGENT_ID, V1_HASH, "ipfs://optra/nvda-shield-v1");

        // Non-allowlisted user blocked in bounded pilot
        vm.prank(attacker);
        vm.expectRevert(AllocationRegistry.Unauthorized.selector);
        allocation.createAllocation(
            keccak256("alloc-bad"),
            AGENT_ID,
            V1_HASH,
            1,
            500e6,
            25e6,
            40e6,
            2,
            executor,
            uint64(block.timestamp + 1 days),
            POLICY_HASH
        );

        // Pilot cap enforced
        vm.prank(follower);
        vm.expectRevert(AllocationRegistry.PilotCapExceeded.selector);
        allocation.createAllocation(
            ALLOC_ID,
            AGENT_ID,
            V1_HASH,
            1,
            1500e6,
            25e6,
            40e6,
            2,
            executor,
            uint64(block.timestamp + 1 days),
            POLICY_HASH
        );

        // Follower creates valid allocation
        vm.prank(follower);
        allocation.createAllocation(
            ALLOC_ID,
            AGENT_ID,
            V1_HASH,
            1,
            500e6,
            25e6,
            40e6,
            2,
            executor,
            uint64(block.timestamp + 1 days),
            POLICY_HASH
        );

        // Builder CANNOT withdraw follower capital
        vm.prank(builder);
        vm.expectRevert(AllocationRegistry.Unauthorized.selector);
        allocation.withdrawFreeCapital(ALLOC_ID, 10e6);

        // Executor CANNOT exceed follower risk cap
        vm.prank(executor);
        vm.expectRevert(AllocationRegistry.RiskLimitExceeded.selector);
        allocation.authorizeAndRecordExecution(ALLOC_ID, keccak256("sig-1"), V1_HASH, 30e6, venue);

        // Valid execution succeeds & routes transparent fees
        vm.prank(executor);
        allocation.authorizeAndRecordExecution(ALLOC_ID, keccak256("sig-2"), V1_HASH, 20e6, venue);
        assertEq(usdg.balanceOf(builder), 50_000); // 0.25% of 20e6
        assertEq(usdg.balanceOf(platformTreasury), 20_000); // 0.10% of 20e6

        // Replay rejected
        vm.prank(executor);
        vm.expectRevert(AllocationRegistry.SignalAlreadyUsed.selector);
        allocation.authorizeAndRecordExecution(ALLOC_ID, keccak256("sig-2"), V1_HASH, 20e6, venue);

        // Version pinning enforced when builder publishes v2
        vm.prank(builder);
        listing.publishVersion(AGENT_ID, V2_HASH, "ipfs://optra/nvda-shield-v2");
        vm.prank(executor);
        vm.expectRevert(AllocationRegistry.VersionMismatch.selector);
        allocation.authorizeAndRecordExecution(ALLOC_ID, keccak256("sig-3"), V2_HASH, 20e6, venue);

        // Follower pauses, resumes, revokes, and withdraws free capital
        vm.prank(follower);
        allocation.pauseAllocation(ALLOC_ID);
        vm.prank(executor);
        vm.expectRevert(AllocationRegistry.AllocationIsPaused.selector);
        allocation.authorizeAndRecordExecution(ALLOC_ID, keccak256("sig-4"), V1_HASH, 20e6, venue);

        vm.prank(follower);
        allocation.resumeAllocation(ALLOC_ID);
        vm.prank(follower);
        allocation.revokeAllocation(ALLOC_ID);

        (, uint256 freeAfter) = allocation.getFollowerBalance(ALLOC_ID);
        vm.prank(follower);
        allocation.withdrawFreeCapital(ALLOC_ID, freeAfter);
        assertEq(usdg.balanceOf(follower), 2000e6 - 20e6 - 70_000);
    }

    function testReentrancyGuardOnWithdraw() public {
        ReentrantERC20 rToken = new ReentrantERC20();
        AllocationRegistry rAlloc = new AllocationRegistry(
            admin,
            address(listing),
            address(feeRouter),
            address(rToken),
            false,
            0
        );
        vm.prank(builder);
        listing.publishAgent(AGENT_ID, V1_HASH, "ipfs://optra/nvda-shield-v1");

        rToken.mint(follower, 500e6);
        vm.startPrank(follower);
        rToken.approve(address(rAlloc), type(uint256).max);
        rAlloc.createAllocation(ALLOC_ID, AGENT_ID, V1_HASH, 0, 500e6, 50e6, 50e6, 2, executor, 0, POLICY_HASH);
        rToken.armAttack(rAlloc, ALLOC_ID);
        vm.expectRevert(AllocationRegistry.Reentrancy.selector);
        rAlloc.withdrawFreeCapital(ALLOC_ID, 100e6);
        vm.stopPrank();
    }

    function testFuzz_BuilderNeverWithdrawsAndRiskCapsEnforced(uint96 cap, uint96 trade) public {
        uint256 allocCap = bound(uint256(cap), 10e6, 1000e6);
        uint256 maxTrade = bound(uint256(trade), 1e6, allocCap);

        vm.prank(builder);
        listing.publishAgent(AGENT_ID, V1_HASH, "ipfs://optra/nvda-shield-v1");

        bytes32 fuzzId = keccak256(abi.encodePacked("fuzz", allocCap, maxTrade));
        vm.prank(follower);
        allocation.createAllocation(fuzzId, AGENT_ID, V1_HASH, 0, allocCap, maxTrade, allocCap, 2, executor, 0, POLICY_HASH);

        vm.prank(builder);
        vm.expectRevert(AllocationRegistry.Unauthorized.selector);
        allocation.withdrawFreeCapital(fuzzId, 1);

        vm.prank(executor);
        vm.expectRevert(AllocationRegistry.RiskLimitExceeded.selector);
        allocation.authorizeAndRecordExecution(fuzzId, keccak256("sig-over"), V1_HASH, maxTrade + 1, venue);
    }
}
