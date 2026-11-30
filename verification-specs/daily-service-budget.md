# OPTRA-BUDGET-001

## Property ID
P3

## Requirement
`authorize_daily_service_budget` must never return `BudgetDecision::Allow` unless `requested_payment_atomic > 0`, `spent_today_atomic + requested_payment_atomic` does not overflow `u64`, `spent_today_atomic + requested_payment_atomic <= daily_service_budget_atomic`, and `requested_payment_atomic <= service_balance_atomic`.

## Inputs
- `spent_today_atomic: u64`
- `requested_payment_atomic: u64`
- `daily_service_budget_atomic: u64`
- `service_balance_atomic: u64`

## Assumptions
- All monetary values are 6-decimal fixed-point `u64` atomic USDG units.
- Transactional DB reservation and replay protection enforce concurrency outside this pure function.

## Severity
CRITICAL

## Required For Activation
true
