# OPTRA-LIMIT-001

## Property ID
P4

## Requirement
`authorize_per_request_limit` must never return `PerRequestDecision::Allow` when `requested_payment_atomic == 0` or `requested_payment_atomic > per_request_limit_atomic`.

## Inputs
- `requested_payment_atomic: u64`
- `per_request_limit_atomic: u64`

## Assumptions
- All monetary values are 6-decimal fixed-point `u64` atomic USDG units.

## Severity
CRITICAL

## Required For Activation
true
