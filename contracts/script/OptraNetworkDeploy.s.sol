// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Script} from "forge-std/Script.sol";
import {AgentListingRegistry} from "../src/AgentListingRegistry.sol";
import {CreatorFeeRouter} from "../src/CreatorFeeRouter.sol";
import {AllocationRegistry} from "../src/AllocationRegistry.sol";

/**
 * @title OptraNetworkDeployScript
 * @notice Reproducible deployment script for OPTRA Network contracts on Robinhood Chain Testnet (46630)
 *         and bounded Mainnet pilot (4663). Broadcast only with explicit owner authorization.
 */
contract OptraNetworkDeployScript is Script {
    function run() external {
        address admin = vm.envAddress("OPTRA_NETWORK_ADMIN");
        address platformTreasury = vm.envAddress("OPTRA_PLATFORM_TREASURY");
        address usdgToken = vm.envAddress("OPTRA_ASSET_TOKEN");
        bool pilotAllowlist = vm.envOr("OPTRA_PILOT_ALLOWLIST", true);
        uint256 pilotMaxCap = vm.envOr("OPTRA_PILOT_MAX_CAP", uint256(1000e6));

        vm.startBroadcast();
        AgentListingRegistry listing = new AgentListingRegistry();
        CreatorFeeRouter feeRouter = new CreatorFeeRouter(admin, platformTreasury, 10);
        AllocationRegistry allocation = new AllocationRegistry(
            admin,
            address(listing),
            address(feeRouter),
            usdgToken,
            pilotAllowlist,
            pilotMaxCap
        );
        vm.stopBroadcast();

        // Logged by forge script broadcast artifact
        listing;
        feeRouter;
        allocation;
    }
}
