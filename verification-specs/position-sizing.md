# OPTRA-POSITION-001

## Property ID
P2

## Requirement
`authorize_position_size` must never return `PositionSizeStatus::Allow` with `authorized_notional_atomic > max_position_notional_atomic`, `existing_exposure_atomic + authorized_notional_atomic > max_position_notional_atomic`, or `authorized_notional_atomic > remaining_capacity_atomic`. All addition must be checked against `u64` overflow, and rounding must be deterministic (`Exact` or `FloorToLot`).

## Inputs
- `requested_notional_atomic: u64`
- `existing_exposure_atomic: u64`
- `max_position_notional_atomic: u64`
- `remaining_capacity_atomic: u64`
- `lot_step_atomic: u64`
- `rounding_mode: RoundingMode`

## Assumptions
- All monetary values are 6-decimal fixed-point `u64` atomic USD units.
- Caller provides reconciled `existing_exposure_atomic` and `remaining_capacity_atomic`.

## Severity
CRITICAL

## Required For Activation
true
