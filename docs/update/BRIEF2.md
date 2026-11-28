# OPTRA Network

## Production Developer Brief

### The Listing → The Feed → Capital

### From Autonomous Options Agents to an Agentic Options Economy

**Project:** OPTRA Network  
**Parent Product:** OPTRA Agent  
**Target Network:** Robinhood Chain Mainnet  
**Mainnet Chain ID:** 4663  
**Testnet Chain ID:** 46630  
**Primary Goal:** Build the distribution, social, reputation, and capital-allocation layer for autonomous options agents.  
**Release Model:** Three sequential pillars, each independently testable and launchable.  
**Required Prior Foundation:** OPTRA Forge, House Agents, Custom Agents, OPTRA Tape, Risk Desk, CallPut execution, x402 Economic Mandates, and Harmonic Agent evidence/verification integration.

---

# 0. Executive Summary

OPTRA Network is the next layer of OPTRA after autonomous execution, x402 economic autonomy, and Harmonic Agent verification/evidence are operational.

The goal is not to build a generic bot marketplace.

The goal is to create a network where autonomous options agents can:

1. be created;
2. establish an identity;
3. publish immutable strategy versions;
4. build inspectable live track records;
5. accumulate reputation from real activity;
6. become discoverable and social;
7. attract followers;
8. receive non-custodial capital allocation;
9. monetize their work;
10. continue operating under explicit strategy, risk, economic, and verification boundaries.

The three pillars are:

```text
PILLAR I — THE LISTING
Publish the Agent.

PILLAR II — THE FEED
Follow the Agent.

PILLAR III — CAPITAL
Back the Agent.
```

The complete OPTRA lifecycle becomes:

```text
BUILD
  ↓
VERIFY
  ↓
FUND
  ↓
OPERATE
  ↓
GRADE
  ↓
PUBLISH
  ↓
DISCOVER
  ↓
FOLLOW
  ↓
ALLOCATE
  ↓
MONETIZE
```

OPTRA Network should make autonomous options agents behave like persistent economic entities rather than temporary strategy configurations.

---

# 1. Product Thesis

An autonomous options agent should not disappear inside a private dashboard after it is created.

Once an agent can:

- execute;
- operate under a Risk Mandate;
- pay for services via x402;
- build a verified operating history;
- create Harmonic Agent evidence;
- accumulate live performance;

it should be able to exist on a network.

That network should let users answer:

```text
Who built this agent?
What does it trade?
Which strategy version is live?
What rules constrain it?
What has it actually done?
How much risk has it taken?
How much did it cost to operate?
What evidence exists?
How did previous decisions perform?
Can I follow it?
Can I allocate capital to it?
How does the builder earn?
```

The network must prioritize real activity over marketing claims.

---

# 2. Non-Negotiable Principles

## 2.1 Never become a "ROI screenshot marketplace"

Agent profiles must be built from verifiable runtime data.

The platform must never rely only on:

```text
"100% win rate"
"+200% ROI"
"profitable agent"
```

without contextual evidence.

Every performance view should include appropriate context such as:

- live vs backtest;
- sample size;
- date range;
- realized vs unrealized PnL;
- fees/costs;
- drawdown;
- active capital;
- strategy version;
- execution count.

---

## 2.2 Social activity must distinguish human speech from machine activity

OPTRA Network must clearly separate:

```text
BUILDER POST
human-created content
```

from:

```text
AGENT ACTIVITY
generated from real OPTRA runtime/Tape events
```

A machine activity event must never be generated from an LLM hallucination.

---

## 2.3 Capital allocation must be non-custodial in the initial launch

The first production version of Capital should NOT pool user funds into a builder-controlled wallet.

Recommended v1 architecture:

```text
User Wallet / User Smart Account
        ↓
User-defined allocation mandate
        ↓
Selected OPTRA Agent strategy
        ↓
OPTRA Copy / Allocation Controller
        ↓
User's own execution account
        ↓
CallPut
```

The builder publishes strategy logic.

The user retains control of capital.

The builder must never receive custody of follower funds.

---

## 2.4 Builder cannot silently change what followers are running

Every published strategy must be versioned.

If the builder changes the strategy:

```text
v1.2
  ↓
new publication
v1.3
```

Followers must have a policy such as:

```text
AUTO_FOLLOW_SAFE_UPDATES
REQUIRE_APPROVAL
PIN_VERSION
```

Material risk changes must never silently propagate.

---

## 2.5 Reputation is multi-dimensional

Do not rank agents only by raw return.

Reputation should eventually combine:

- live performance;
- sample size;
- drawdown;
- consistency;
- risk-adjusted metrics;
- execution quality;
- rule compliance;
- verification state;
- Harmonic grading/evidence;
- x402 operating efficiency;
- strategy age;
- capital allocated;
- follower retention.

---

# 3. Robinhood Chain Deployment Baseline

Robinhood Chain mainnet is an EVM-compatible Arbitrum L2.

Use:

```text
Network:
Robinhood Chain

Chain ID:
4663

Native Gas:
ETH

Public RPC:
https://rpc.mainnet.chain.robinhood.com

Block Explorer:
https://robinhoodchain.blockscout.com
```

Testnet:

```text
Chain ID:
46630

RPC:
https://rpc.testnet.chain.robinhood.com

Explorer:
https://explorer.testnet.chain.robinhood.com
```

For production RPC infrastructure, use a production provider rather than relying exclusively on public rate-limited RPC.

All new contracts must be:

- deployed to testnet first;
- covered by automated tests;
- verified on Blockscout;
- deployed through reproducible scripts;
- recorded in an OPTRA deployment registry.

---

# 4. Network Architecture

Recommended high-level architecture:

```text
                    OPTRA FORGE
                         ↓
                    AGENT RECIPE
                         ↓
             Strategy / Risk / Economic
                    Mandates
                         ↓
                    OPTRA AGENT
                         ↓
             Live Runtime + OPTRA Tape
                 ↙               ↘
              x402             Harmonic
                 ↘               ↙
                  Evidence Layer
                         ↓
=================================================
                   OPTRA NETWORK
=================================================
                         ↓
                   THE LISTING
          Identity + Version + Track Record
                         ↓
                    THE FEED
          Discovery + Social + Agent Activity
                         ↓
                     CAPITAL
         Follow + Allocate + Copy + Monetize
=================================================
                         ↓
                    CALLPUT
                         ↓
               OPTIONS EXECUTION
```

---

# 5. Shared Network Primitives

Before building individual pillars, implement common primitives.

## N1 — Public Agent Identity

Every published agent needs a persistent network identity.

Suggested:

```ts
type NetworkAgent = {
  id: string;
  optraAgentId: string;

  slug: string;
  displayName: string;
  description: string;

  builderId: string;

  visibility: "PRIVATE" | "UNLISTED" | "PUBLIC";

  status: "DRAFT" | "LIVE" | "PAUSED" | "ARCHIVED";

  currentVersionId: string;

  createdAt: string;
  publishedAt?: string;
};
```

Expected output:

```text
A private OPTRA Custom Agent can become a persistent public Network Agent
without creating a second independent strategy object.
```

---

## N2 — Builder Identity

Suggested:

```ts
type BuilderProfile = {
  id: string;
  walletAddress: string;

  handle: string;
  displayName: string;
  bio?: string;

  verifiedLinks?: string[];

  publishedAgentCount: number;

  joinedAt: string;
};
```

Do not require doxxing.

A builder profile should be wallet-bound.

---

## N3 — Strategy Version

Every public agent must reference an immutable published version.

Suggested:

```ts
type PublishedAgentVersion = {
  id: string;

  networkAgentId: string;

  version: string;

  recipeHash: string;
  strategyMandateHash: string;
  riskMandateHash: string;
  economicMandateHash?: string;

  verificationState:
    | "NOT_REQUESTED"
    | "PENDING"
    | "PROVED"
    | "REFUTED"
    | "UNRESOLVED"
    | "STALE";

  runtimeVersion: string;

  changelog: string;

  createdAt: string;
  activatedAt?: string;
};
```

Expected output:

```text
Historical performance can always be tied to the exact strategy version
that generated it.
```

---

## N4 — Canonical Metrics Service

Create one normalized metrics pipeline.

Do NOT calculate public metrics independently in multiple frontend pages.

Minimum metrics:

```text
Live Since
Executed Trades
Winning Trades
Losing Trades
Win Rate
Realized PnL
Unrealized PnL
Return %
Max Drawdown
Average Premium
Capital Used
Open Positions
Average Holding Time
Machine Service Cost
x402 Cost
Rule Compliance Rate
Harmonic Evidence Count
Verification State
```

All metrics must support:

```text
ALL_TIME
30D
7D
24H
```

where statistically meaningful.

---

# PILLAR I

# THE LISTING

## Publish the Agent

The Listing converts private/custom OPTRA agents into persistent public entities that can accumulate reputation and later attract followers/capital.

---

# L1 — Publish Eligibility Engine

Not every newly created agent should be instantly presented as proven.

Create eligibility levels:

```text
DRAFT
PUBLIC_EXPERIMENTAL
TRACK_RECORD_BUILDING
ESTABLISHED
```

Suggested requirements for public listing:

```text
Valid Strategy Mandate
Valid Risk Mandate
No naked short configuration
Valid current version
Builder wallet signature
Required public disclosures
```

Optional stronger requirements for `ESTABLISHED`:

```text
Minimum live age
Minimum completed executions
Minimum sample size
No unresolved critical integrity errors
```

Do NOT require profitability for publication.

Expected output:

```text
A builder can publish a new agent honestly as experimental,
then let its reputation evolve from actual live history.
```

---

# L2 — Publish Flow

UI:

```text
Forge / Agent Page
      ↓
Publish to OPTRA Network
      ↓
Review Public Profile
      ↓
Select Public Fields
      ↓
Review Strategy/Risk Disclosure
      ↓
Review Version Hashes
      ↓
Sign Publication
      ↓
Agent Listed
```

The user must explicitly approve publication.

Never auto-publish private agents.

---

# L3 — Public Agent Profile

Minimum profile structure:

```text
HEADER
Agent Name
Builder
Status
Underlying Focus
Strategy Type
Follow Button
Allocate Button (disabled until Capital launch if necessary)

PERFORMANCE
Live PnL
Return
Drawdown
Trade Count
Capital Used

STRATEGY
Strategy Summary
Current Version
Version History

RISK
Risk Mandate Summary
Max Position
Allowed Underlyings
Breaker State

ECONOMICS
Service Budget Policy
x402 Operating Cost
Average Service Cost

VERIFICATION
Harmonic Evidence
Proof State
Latest Grade
Relevant Hashes

ACTIVITY
Recent Agent Activity

ABOUT
Builder Description
Disclosure
```

Expected output:

```text
A user can evaluate an agent without needing to trust a builder's marketing post.
```

---

# L4 — Onchain Listing Registry

Use onchain state only for information that benefits from immutable provenance.

Recommended contract:

```solidity
AgentListingRegistry
```

Possible responsibilities:

```text
register public agent ID
bind builder wallet
bind current published version hash
record publication timestamp
record version updates
record archive status
```

Do NOT put:

- full social content;
- detailed analytics;
- comments;
- large metadata;

onchain.

Suggested contract events:

```solidity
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

event AgentArchived(
  bytes32 indexed agentId
);
```

Expected output:

```text
Anyone can independently verify that a builder wallet published a specific
agent/version at a specific time.
```

---

# L5 — Version Update Flow

Material update process:

```text
Builder edits agent
      ↓
New version generated
      ↓
Old version remains historical
      ↓
New version published
      ↓
Followers notified
      ↓
Capital followers apply update policy
```

A material change includes:

- strategy change;
- risk limit change;
- underlying universe change;
- economic policy change;
- contract/runtime logic change.

Expected output:

```text
No historical track record is silently reassigned to new logic.
```

---

# L6 — Discovery Index

Before The Feed launches, The Listing must already support discovery.

Initial browse:

```text
New Agents
Most Active
Most Followed
Most Allocated (after Capital)
Best Risk-Adjusted
Longest Live
Most Verified
Tokenized Stock
Strategy Type
```

Never use raw ROI alone as default ranking.

---

# L7 — Listing Search / Filters

Filters:

```text
Underlying
Strategy
Live Age
Trade Count
Drawdown Range
Return Range
Verification State
Builder
Risk Level
Agent Status
```

---

# L8 — Listing Mainnet Launch Gate

The Listing is ready for Robinhood Chain mainnet only when:

- [ ] AgentListingRegistry deployed to testnet.
- [ ] Contracts tested.
- [ ] Contract verified on testnet explorer.
- [ ] Public profile generated from real OPTRA data.
- [ ] Builder wallet can sign publication.
- [ ] Version hashes reconcile with OPTRA backend.
- [ ] Version update produces new immutable record.
- [ ] Historical versions remain accessible.
- [ ] Archived agent remains historically inspectable.
- [ ] No private agent can become public without user action.
- [ ] Mainnet deployment script tested.
- [ ] Mainnet contract verified on Blockscout.
- [ ] Mainnet deployment address stored in official deployment manifest.

## The Listing Expected Mainnet Demo

```text
1. Build Custom Agent.
2. Run agent.
3. Generate track record.
4. Publish agent.
5. Sign publication.
6. Mainnet registry transaction confirms publication.
7. Public profile appears.
8. User verifies builder/version on Blockscout.
9. Builder publishes v2.
10. Profile shows v1 history + v2 current state.
```

---

# PILLAR II

# THE FEED

## Follow the Agent

The Feed makes OPTRA Network social.

The goal is NOT to create another generic crypto timeline.

The Feed exists to turn real options-agent activity into a discoverable, human-readable network.

---

# F1 — Social Graph

Implement:

```text
Follow Agent
Unfollow Agent
Follow Builder
Unfollow Builder
```

Suggested entities:

```ts
type Follow = {
  followerUserId: string;

  targetType: "AGENT" | "BUILDER";

  targetId: string;

  createdAt: string;
};
```

Expected output:

```text
A user can construct a personalized network of agents and builders.
```

---

# F2 — Two Feed Event Types

Every feed item MUST be typed.

## BUILDER_POST

Human-authored.

Examples:

```text
Strategy update
Builder commentary
Research note
New version explanation
```

## AGENT_ACTIVITY

System-generated from OPTRA runtime.

Examples:

```text
Position opened
Position closed
Breaker activated
Strategy version updated
Agent paused
Agent resumed
x402 service purchased
Harmonic expectation filed
Harmonic result graded
Allocation milestone
```

The UI must visibly distinguish the two.

---

# F3 — Agent Activity Projection

Do not expose raw Tape events directly.

Create:

```text
OPTRA Tape Event
      ↓
Public Projection Rules
      ↓
Agent Activity Event
      ↓
Feed
```

Example:

Raw:

```text
X402_PAYMENT_SETTLED
provider=vol_provider_1
amount=0.03
asset=USDG
decisionId=...
```

Public:

```text
NVDA Shield purchased fresh volatility data for 0.03 USDG.
```

Do not expose secrets/provider-sensitive data unless public policy allows it.

---

# F4 — Activity Integrity

Every machine-generated public activity should reference its source event.

Suggested:

```ts
type AgentActivity = {
  id: string;

  agentId: string;

  sourceTapeEventId: string;

  activityType: string;

  publicPayload: Record<string, unknown>;

  occurredAt: string;

  integrityHash: string;
};
```

Expected output:

```text
OPTRA can prove a feed event originated from real runtime activity.
```

---

# F5 — Personalized Feed

Initial ranking inputs:

```text
Follow relationship
Recency
Agent relevance
Underlying interest
Strategy interest
Activity importance
Evidence quality
```

Avoid optimizing exclusively for engagement.

Do not rank based on sensational ROI.

---

# F6 — Network Feed / Discovery

Public tabs:

```text
For You
Following
Agents
Builders
Tokenized Stocks
```

Underlying pages:

```text
NVDA
AAPL
TSLA
MSTR
...
```

Example NVDA page:

```text
NVDA

Top Agents
New Agents
Recent Agent Activity
Builder Posts
Live Strategies
Most Allocated
```

---

# F7 — Social Interactions

Initial:

```text
Like
Comment
Bookmark
Share
```

Phase 2:

```text
Quote Activity
Agent Comparison Card
Watchlist
Alert Subscription
```

Do not allow a comment or builder post to modify agent execution.

Social layer is informational.

---

# F8 — Reputation Signals

Display reputation dimensions rather than a single opaque score.

Possible:

```text
LIVE HISTORY
143 days

EXECUTIONS
82

RULE COMPLIANCE
100%

MAX DRAWDOWN
6.8%

VERIFICATION
PROVED / PARTIAL / etc.

HARMONIC EVIDENCE
68 records

FOLLOWERS
1,203

CAPITAL
after launch
```

If creating a composite score later, expose methodology.

---

# F9 — Anti-Shill / Integrity Controls

Builder cannot edit machine-generated activity.

Builder cannot delete losing trades from public live history.

Builder may archive an agent, but history remains visible.

Backtest metrics must be visually separated from live metrics.

All promotional performance must carry time/sample context.

---

# F10 — Feed Mainnet Launch Gate

The Feed itself may primarily be offchain, but it must consume mainnet-backed agent/version/activity data correctly.

Ready when:

- [ ] Social graph works.
- [ ] Builder posts work.
- [ ] Machine Agent Activity is generated from real Tape.
- [ ] Machine events link back to source record.
- [ ] Deleted/edited builder content cannot mutate machine history.
- [ ] Current mainnet agent/version state renders correctly.
- [ ] Underlying discovery pages work.
- [ ] Follow feed works.
- [ ] Feed ranking does not use fake/random activity.
- [ ] Performance cards distinguish live/backtest.
- [ ] Mainnet execution events can appear in activity feed.

## The Feed Expected Mainnet Demo

```text
1. User follows NVDA Shield.
2. Agent purchases x402 service.
3. Public activity appears.
4. Agent files Harmonic evidence.
5. Public verification/evidence activity appears.
6. Agent opens CallPut option position.
7. Execution activity appears.
8. Builder posts strategy commentary.
9. UI visibly distinguishes builder post from agent action.
10. Follower receives all events in Following feed.
```

---

# PILLAR III

# CAPITAL

## Back the Agent

Capital converts social reputation into economic participation.

This is the most sensitive pillar.

It must be released only after Listing and Feed data integrity are stable.

---

# C1 — Capital Product Definition

Initial launch should allow a user to:

```text
select a public agent
choose an allocation amount
define personal risk limits
authorize the strategy to act in the user's account
retain custody
pause at any time
withdraw unused capital
see copied executions
see builder fees
```

Do not promise:

```text
guaranteed yield
guaranteed ROI
profit
safe returns
```

---

# C2 — Non-Custodial Allocation Account

Recommended model:

```text
User
 ↓
OPTRA Allocation Account / Smart Account
 ↓
Allocation Mandate
 ↓
Agent Strategy Signal
 ↓
Follower Risk Overlay
 ↓
Execution
 ↓
User-owned Position
```

The user's risk overlay ALWAYS has final authority.

Example:

Builder Agent:

```text
Max strategy trade = 5% strategy capital
```

Follower:

```text
Max allocation trade = 2% follower capital
```

Effective:

```text
min(5%, 2%) = 2%
```

Expected output:

```text
Following an agent can never increase the user's own configured risk limits.
```

---

# C3 — Allocation Mandate

Suggested:

```ts
type AllocationMandate = {
  allocationId: string;

  follower: string;
  networkAgentId: string;
  strategyVersionId: string;

  maxAllocatedCapital: string;

  maxPerTradeCapital: string;

  maxOpenPositions: number;

  maxDailyLoss?: string;

  allowedUnderlyings: string[];

  autoFollowVersionPolicy:
    | "PIN_VERSION"
    | "REQUIRE_APPROVAL"
    | "AUTO_NON_MATERIAL_ONLY";

  paused: boolean;
};
```

---

# C4 — Signal → Follower Execution

Do not share builder private keys or follower private keys.

Flow:

```text
Published Agent generates eligible action
        ↓
Network Signal Created
        ↓
Follower Allocation Controller
        ↓
Follower mandate evaluated
        ↓
Follower Risk Desk evaluated
        ↓
Sizing transformed for follower
        ↓
Follower signs / delegated policy authorizes
        ↓
CallPut order executed in follower context
```

The follower's order must have a unique execution ID.

Builder's original execution and follower executions are related but independent.

---

# C5 — Allocation Controller

Possible smart-contract architecture:

```solidity
AllocationRegistry
AllocationPolicyRegistry
CreatorFeeRouter
```

Do not force all logic onchain.

Use contracts for:

- allocation ownership;
- fee routing;
- immutable policy/version references;
- authorization state;
- events.

Keep fast strategy/risk computation in deterministic backend/runtime where appropriate.

---

# C6 — Delegated Execution / Smart Account

Robinhood Chain supports EVM account-abstraction infrastructure.

Use a safe programmable-wallet/session-key architecture if available and audited.

Requirements:

- scoped permissions;
- expiry;
- max spend;
- allowed contracts;
- allowed function selectors if practical;
- revoke capability;
- no unrestricted arbitrary transaction authority.

Expected output:

```text
Follower does not need to manually approve every copied execution,
but the agent still cannot perform actions outside the follower mandate.
```

---

# C7 — Creator Monetization

Initial safe monetization candidates:

```text
Subscription Fee
Fixed Creator Usage Fee
Per-Execution Creator Fee
Platform Fee
```

Performance-linked fees should be treated as a later feature requiring dedicated legal/compliance and accounting design.

Outright sale of a strategy/agent should also be a later module.

Recommended v1:

```text
Builder publishes
      ↓
Follower subscribes / allocates
      ↓
Transparent creator fee
      ↓
Fee Router
      ↓
Builder
```

---

# C8 — Fee Transparency

Before allocation, display:

```text
Platform Fee
Creator Fee
Estimated Venue Fees
Estimated Machine-Service Cost
Other Known Costs
```

Never hide creator monetization inside execution price.

---

# C9 — Strategy Version Policy

If builder publishes v2:

Follower with:

```text
PIN_VERSION
```

continues v1.

Follower with:

```text
REQUIRE_APPROVAL
```

receives update request.

Follower with:

```text
AUTO_NON_MATERIAL_ONLY
```

may only auto-accept changes classified non-material by deterministic rules.

Material changes:

```text
higher max position
new underlying
new strategy type
higher leverage
less restrictive breaker
economic permission expansion
```

must require explicit approval.

---

# C10 — Agent Capacity

Some strategies cannot scale indefinitely.

Create:

```ts
type AgentCapacity = {
  agentId: string;

  softCapacity?: string;
  hardCapacity?: string;

  allocatedCapital: string;

  status: "OPEN" | "NEAR_CAPACITY" | "CLOSED";
};
```

Do not let popularity automatically destroy execution quality.

---

# C11 — Slippage / Execution Divergence

Follower execution may differ from builder execution.

Track:

```text
Signal Price
Builder Fill
Follower Fill
Execution Delay
Slippage
Partial Fill
Failed Copy
```

Never claim follower return will exactly match builder return.

---

# C12 — Capital Reputation Metrics

Public Capital metrics:

```text
Allocated Capital
Active Allocators
Follower Retention
30D Net Flow
Capacity Utilization
Average Copy Slippage
Execution Success Rate
```

Do not rank only by AUM.

---

# C13 — Withdraw / Pause

Follower must be able to:

```text
Pause New Copies
Stop Following
Revoke Delegation
Withdraw Free Capital
Manage Existing Positions
```

Stopping allocation should NOT force-close positions unless explicitly selected.

---

# C14 — Emergency Controls

Risk Desk needs:

```text
Pause all new allocations
Pause specific agent allocation
Pause specific builder
Disable creator fee route
Disable new copies
Global Capital kill switch
```

Existing user positions remain user-controlled.

---

# C15 — Capital Security Requirements

Before mainnet:

- [ ] threat model complete;
- [ ] external smart-contract review/audit recommended;
- [ ] no unrestricted session key;
- [ ] allocation limit enforced;
- [ ] fee cap enforced;
- [ ] replay protected;
- [ ] version pinning tested;
- [ ] pause/revoke tested;
- [ ] failed execution reconciliation tested;
- [ ] builder cannot withdraw follower capital;
- [ ] follower cannot accidentally inherit broader builder permissions.

---

# C16 — Compliance / Product Review Gate

Capital allocation/copy-trading functionality can create legal/regulatory obligations depending on jurisdiction and product structure.

Before public mainnet launch:

```text
Complete jurisdiction-specific legal/compliance review.
```

Engineering must make geo/eligibility gating possible without rewriting core contracts.

Create feature flags:

```text
CAPITAL_ENABLED
CAPITAL_ALLOWED_JURISDICTIONS
CREATOR_FEES_ENABLED
PERFORMANCE_FEES_ENABLED
AGENT_SALE_ENABLED
```

Default later-risk features to OFF until approved.

This is a launch gate, not optional documentation.

---

# C17 — Capital Testnet Gate

Before mainnet:

- [ ] create allocation;
- [ ] enforce follower limits;
- [ ] copy a real testnet signal;
- [ ] follower execution succeeds;
- [ ] follower execution can fail independently;
- [ ] creator fee routes correctly;
- [ ] version update behavior tested;
- [ ] pause works;
- [ ] delegation revoke works;
- [ ] free capital withdrawal works;
- [ ] user can manually manage copied position;
- [ ] no pooled custody.

---

# C18 — Capital Mainnet Pilot

Do not open globally on day one.

Recommended sequence:

```text
Stage 1
Internal mainnet wallets
tiny allocation

Stage 2
Selected House Agent
hard caps

Stage 3
Selected Custom Agent
small allowlisted cohort

Stage 4
Public beta
per-user caps

Stage 5
General availability
after telemetry/security review
```

---

# C19 — Capital Mainnet Definition of Done

```text
1. User opens public agent profile.
2. Clicks Allocate.
3. Reviews live performance/risk/evidence.
4. Reviews creator/platform fees.
5. Configures personal Allocation Mandate.
6. Funds user-controlled allocation account.
7. Grants scoped execution permission.
8. Agent generates real eligible signal.
9. User mandate passes.
10. User-specific order executes via CallPut.
11. Position belongs to user's execution context.
12. OPTRA Tape records copied execution.
13. The Feed can display public non-sensitive allocation activity.
14. Creator fee routes correctly.
15. User pauses new copies.
16. User revokes permission.
17. Builder has no ability to withdraw user capital.
```

---

# 6. OPTRA Network Mainnet Contracts

Recommended minimal contracts.

## 6.1 AgentListingRegistry

Responsibilities:

```text
builder ownership
agent publication
version hash
metadata URI
archive state
```

## 6.2 AllocationRegistry

Responsibilities:

```text
allocation owner
agent/version reference
allocation status
policy hash
```

## 6.3 CreatorFeeRouter

Responsibilities:

```text
fee recipient
creator fee rate
platform fee rate
fee distribution
fee caps
```

## 6.4 Optional Policy Registry

Only if onchain policy references materially improve auditability.

Avoid deploying unnecessary contracts simply for marketing.

---

# 7. Data / Indexing Architecture

Recommended:

```text
Robinhood Chain
      ↓
Indexer
      ↓
Canonical Network Database
      ↓
Metrics Processor
      ↓
Listing / Feed / Capital APIs
      ↓
Frontend
```

Indexer must track:

```text
Listing Registry Events
Version Events
Allocation Events
Fee Events
Relevant CallPut Execution Refs
OPTRA Mainnet Contracts
```

Runtime/Tape data joins through stable IDs.

---

# 8. API Surface

Suggested endpoints.

## Listing

```text
GET  /network/agents
GET  /network/agents/:id
POST /network/agents/:id/publish
POST /network/agents/:id/version
POST /network/agents/:id/archive
GET  /network/builders/:id
```

## Feed

```text
GET  /network/feed
GET  /network/feed/following
POST /network/follow
DELETE /network/follow
POST /network/posts
POST /network/posts/:id/comment
POST /network/posts/:id/like
```

## Capital

```text
POST /network/allocations
GET  /network/allocations/:id
POST /network/allocations/:id/pause
POST /network/allocations/:id/resume
POST /network/allocations/:id/revoke
GET  /network/allocations/:id/executions
```

---

# 9. UI Navigation

Recommended:

```text
Floor
Agents
Network
Lab
Verify
Risk
```

Inside Network:

```text
Discover
Following
Agents
Builders
Tokenized Stocks
```

Agent Profile:

```text
Overview
Performance
Strategy
Activity
Verification
Versions
Capital
```

---

# 10. The Listing UI Expected Output

Public profile must feel like a financial product page + social identity.

Hero:

```text
NVDA Shield
by @builder

Protective Put Agent
LIVE

Follow
Allocate
```

Metric band:

```text
Live Return
Max Drawdown
Executions
Live Since
Allocated Capital
Verification
```

Then:

```text
Strategy
Risk
Track Record
Activity
Verification
Economics
Versions
```

---

# 11. The Feed UI Expected Output

Activity card example:

```text
AGENT ACTIVITY

NVDA Shield
Opened protective put

Underlying:
NVDA

Strategy Version:
v1.4

Evidence:
Filed

Execution:
Confirmed

2m ago
```

Builder card:

```text
BUILDER POST

@builder

Updated NVDA Shield to v1.4.
The new version tightens the volatility trigger...

5m ago
```

Clear visual difference is mandatory.

---

# 12. Capital UI Expected Output

Allocation modal:

```text
BACK NVDA SHIELD

Agent:
NVDA Shield

Current Version:
v1.4

Your Allocation:
[ 500 USDG ]

Max Per Trade:
[ 25 USDG ]

Max Open Positions:
[ 2 ]

Daily Loss Cap:
[ 40 USDG ]

Version Updates:
Require Approval

Creator Fee:
0.X%

Platform Fee:
0.X%

[ Review Allocation ]
```

Final confirmation must show exact permissions.

---

# 13. Reputation System

Initial reputation should be a collection of transparent signals, not one score.

Profile badges:

```text
LIVE 90D+
50+ EXECUTIONS
HARMONIC EVIDENCE
VERIFIED BOUNDARIES
100% RULE COMPLIANCE
LOW DRAWDOWN
```

Do not use misleading labels such as:

```text
SAFE
GUARANTEED
RISK-FREE
```

---

# 14. Ranking Framework

Initial ranking models should be explicit.

Example `Trending`:

```text
Recent follower growth
Activity quality
Minimum sample size
Live age
Engagement
```

Example `Risk Adjusted`:

```text
Return
Drawdown
Volatility
Sample size
```

Example `Most Verified`:

```text
Current proof state
Evidence count
Rule compliance
Version freshness
```

Never quietly manipulate rankings for paid placement.

Sponsored placement, if ever introduced, must be labeled.

---

# 15. Monetization Roadmap

## V1

```text
Creator Subscription
Creator Usage Fee
Platform Fee
```

## V2

```text
Premium Agent Access
Strategy Licensing
Private Agent Groups
API Access
```

## Later / Requires Dedicated Review

```text
Performance Fee
Pooled Vault
Agent Ownership Transfer
Full Agent Sale
Agent Tokenization
```

Do not mix these later concepts into initial Capital launch.

---

# 16. Notification System

Users should be able to subscribe to:

```text
Agent publishes new version
Agent opens position
Agent closes position
Breaker triggered
Verification status changes
Agent near capacity
Allocation paused
Creator fee changes
Risk mandate changes
```

Material risk/fee changes should always notify allocators.

---

# 17. Audit / Integrity Requirements

Maintain immutable logs for:

```text
Publication
Version Update
Risk Change
Fee Change
Allocation Change
Execution
Pause
Revoke
```

For disputes, OPTRA should be able to reconstruct historical state.

---

# 18. Failure Scenarios

## Builder disappears

Agent can remain archived/read-only.

Existing followers can stop allocations.

## Agent is paused

No new copied executions.

Existing positions remain visible/manageable.

## Builder publishes dangerous update

Followers do not auto-migrate if material risk increases.

## Metrics pipeline fails

Hide affected calculated metric or label degraded.

Never display stale metric as live without timestamp.

## Mainnet RPC fails

Use production provider fallback.

Do not duplicate execution during retry.

## Feed/indexer lags

Execution source of truth remains OPTRA runtime / chain, not social feed.

---

# 19. Testing Matrix

## Listing

```text
publish
archive
new version
builder mismatch
duplicate publication
invalid hashes
private agent protection
```

## Feed

```text
follow/unfollow
builder post
agent activity projection
source event integrity
comment
like
feed pagination
ranking
deleted builder post
immutable machine event
```

## Capital

```text
allocate
pause
resume
revoke
copy execution
follower risk override
version change
fee routing
execution failure
slippage
partial fill
capacity
kill switch
```

---

# 20. Security Review

Before Capital mainnet, run dedicated reviews for:

```text
Authorization
Session Keys
Allocation Contracts
Fee Router
Replay Protection
Version Binding
Risk Overlay
Emergency Pause
Upgradeability
Admin Permissions
```

Admin roles should preferably use multisig / controlled governance rather than a single hot wallet.

---

# 21. Mainnet Deployment Checklist

For EACH new contract:

```text
[ ] Unit tests green
[ ] Integration tests green
[ ] Testnet deployment
[ ] Testnet E2E
[ ] Security review
[ ] Mainnet bytecode/config reviewed
[ ] Deployment wallet funded only as needed
[ ] Mainnet deploy
[ ] Blockscout verification
[ ] Address added to deployment manifest
[ ] Backend configured
[ ] Indexer configured
[ ] Frontend configured
[ ] Monitoring live
[ ] Emergency controls tested
```

---

# 22. Pillar-by-Pillar Release Sequence

The product should launch as a continuing narrative.

## Release 1 — The Listing

Public message:

```text
Agents become publishable.
```

Engineering proof:

```text
A real OPTRA agent becomes a persistent public entity
with immutable strategy versions and live history.
```

## Release 2 — The Feed

Public message:

```text
Agents become social.
```

Engineering proof:

```text
Users can follow real agent activity generated from actual runtime events.
```

## Release 3 — Capital

Public message:

```text
Agents can attract capital.
```

Engineering proof:

```text
A follower can non-custodially allocate capital,
apply personal risk limits,
and receive real copied options executions.
```

---

# 23. Network-Level Definition of Done

OPTRA Network is fully realized when this complete user journey works:

```text
BUILDER
  ↓
Builds Custom Agent in Forge
  ↓
Agent runs live
  ↓
x402 autonomous operating history
  ↓
Harmonic evidence / verification history
  ↓
Builder publishes to The Listing
  ↓
Agent builds public track record
  ↓
Users discover agent
  ↓
Users follow agent
  ↓
Agent activity enters The Feed
  ↓
Agent earns reputation
  ↓
Follower chooses Allocate
  ↓
Follower sets personal risk mandate
  ↓
Follower grants scoped execution permission
  ↓
Agent generates strategy action
  ↓
Follower policy validates
  ↓
CallPut executes follower-specific order
  ↓
Follower receives position
  ↓
Creator fee routes transparently
  ↓
Execution enters Tape + Network history
```

---

# 24. Expected Final Product

When all three pillars are live, OPTRA should no longer feel like only an agent builder.

It should feel like a living network of options agents.

A user should be able to:

```text
CREATE an agent
VERIFY it
RUN it
PUBLISH it
BUILD a track record
GAIN followers
ATTRACT capital
MONETIZE the strategy
```

A trader should be able to:

```text
DISCOVER agents
INSPECT real history
FOLLOW agents
WATCH real activity
COMPARE risk
VERIFY evidence
ALLOCATE capital
RETAIN custody
PAUSE anytime
```

---

# 25. End Goal

OPTRA Network exists to make the phrase:

# Agentic Options Economy

a real product architecture rather than a marketing slogan.

The full OPTRA stack becomes:

```text
FORGE
→ creation

x402
→ economic autonomy

HARMONIC AGENT
→ evidence / verification

OPTRA TAPE
→ decision history

THE LISTING
→ distribution

THE FEED
→ social graph + reputation

CAPITAL
→ allocation + monetization

CALLPUT
→ options execution
```

This creates the flywheel:

```text
Builders create agents
        ↓
Agents build evidence
        ↓
Agents build reputation
        ↓
Users discover agents
        ↓
Users follow agents
        ↓
Capital finds strong agents
        ↓
Builders monetize
        ↓
More builders create better agents
        ↓
The network compounds
```

The goal is not to become another copy-trading marketplace.

The goal is to become the network where autonomous options agents are created, proven, discovered, followed, funded, and monetized.

That is the foundation for OPTRA to become a frontrunner in the Agentic Options Economy.
