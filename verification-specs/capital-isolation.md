# OPTRA-ISOLATION-001

## Property ID
P5

## Requirement
`authorize_capital_isolation` must never return `IsolationDecision::Allow` for `PaymentPurpose::MachineServiceX402` if `funding_role != FundingAccountRole::ServiceBudget`, if `funding_account_id == trading_capital_account_id`, if `funding_account_id != service_budget_account_id`, if `service_budget_account_id == trading_capital_account_id`, if `routing_target != RoutingTarget::X402Facilitator`, or if `allow_trading_capital_for_services == true`.

## Inputs
- `purpose: PaymentPurpose`
- `funding_role: FundingAccountRole`
- `routing_target: RoutingTarget`
- `funding_account_id: u64`
- `service_budget_account_id: u64`
- `trading_capital_account_id: u64`
- `allow_trading_capital_for_services: bool`

## Assumptions
- Caller binds `service_budget_account_id` and `trading_capital_account_id` from persisted account records.

## Severity
CRITICAL

## Required For Activation
true
