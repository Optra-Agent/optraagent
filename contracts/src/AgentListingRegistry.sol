// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

/**
 * @title AgentListingRegistry
 * @notice Minimal immutable provenance registry for OPTRA Network public agents and strategy versions.
 *         Stores only ownership, version hashes, metadata URIs, and archive state on-chain.
 */
contract AgentListingRegistry {
    struct AgentRecord {
        address builder;
        bytes32 currentVersionHash;
        string metadataURI;
        uint64 publishedAt;
        uint64 updatedAt;
        bool exists;
        bool archived;
    }

    struct VersionRecord {
        bytes32 versionHash;
        string metadataURI;
        uint64 publishedAt;
    }

    mapping(bytes32 => AgentRecord) private _agents;
    mapping(bytes32 => VersionRecord[]) private _versions;
    mapping(bytes32 => mapping(bytes32 => bool)) private _versionExists;

    event AgentPublished(
        bytes32 indexed agentId,
        address indexed builder,
        bytes32 versionHash,
        string metadataURI
    );

    event AgentVersionPublished(
        bytes32 indexed agentId,
        bytes32 indexed versionHash,
        string metadataURI
    );

    event AgentArchived(bytes32 indexed agentId);

    error AgentAlreadyExists();
    error AgentNotFound();
    error AgentIsArchived();
    error NotAgentBuilder();
    error InvalidVersionHash();
    error InvalidMetadataURI();
    error DuplicateVersionHash();

    modifier onlyBuilder(bytes32 agentId) {
        AgentRecord storage rec = _agents[agentId];
        if (!rec.exists) revert AgentNotFound();
        if (rec.builder != msg.sender) revert NotAgentBuilder();
        _;
    }

    function publishAgent(
        bytes32 agentId,
        bytes32 versionHash,
        string calldata metadataURI
    ) external {
        if (agentId == bytes32(0) || versionHash == bytes32(0)) revert InvalidVersionHash();
        if (bytes(metadataURI).length == 0) revert InvalidMetadataURI();
        if (_agents[agentId].exists) revert AgentAlreadyExists();

        uint64 ts = uint64(block.timestamp);
        _agents[agentId] = AgentRecord({
            builder: msg.sender,
            currentVersionHash: versionHash,
            metadataURI: metadataURI,
            publishedAt: ts,
            updatedAt: ts,
            exists: true,
            archived: false
        });

        _versions[agentId].push(
            VersionRecord({versionHash: versionHash, metadataURI: metadataURI, publishedAt: ts})
        );
        _versionExists[agentId][versionHash] = true;

        emit AgentPublished(agentId, msg.sender, versionHash, metadataURI);
    }

    function publishVersion(
        bytes32 agentId,
        bytes32 versionHash,
        string calldata metadataURI
    ) external onlyBuilder(agentId) {
        if (versionHash == bytes32(0)) revert InvalidVersionHash();
        if (bytes(metadataURI).length == 0) revert InvalidMetadataURI();
        AgentRecord storage rec = _agents[agentId];
        if (rec.archived) revert AgentIsArchived();
        if (_versionExists[agentId][versionHash]) revert DuplicateVersionHash();

        uint64 ts = uint64(block.timestamp);
        rec.currentVersionHash = versionHash;
        rec.metadataURI = metadataURI;
        rec.updatedAt = ts;

        _versions[agentId].push(
            VersionRecord({versionHash: versionHash, metadataURI: metadataURI, publishedAt: ts})
        );
        _versionExists[agentId][versionHash] = true;

        emit AgentVersionPublished(agentId, versionHash, metadataURI);
    }

    function archiveAgent(bytes32 agentId) external onlyBuilder(agentId) {
        AgentRecord storage rec = _agents[agentId];
        if (rec.archived) revert AgentIsArchived();
        rec.archived = true;
        rec.updatedAt = uint64(block.timestamp);

        emit AgentArchived(agentId);
    }

    function getAgent(bytes32 agentId) external view returns (AgentRecord memory) {
        return _agents[agentId];
    }

    function getVersionCount(bytes32 agentId) external view returns (uint256) {
        return _versions[agentId].length;
    }

    function getVersionAt(bytes32 agentId, uint256 index) external view returns (VersionRecord memory) {
        return _versions[agentId][index];
    }

    function isVersionRegistered(bytes32 agentId, bytes32 versionHash) external view returns (bool) {
        return _versionExists[agentId][versionHash];
    }
}
