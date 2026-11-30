# OPTRA-BREAKER-001

## Property ID
P1

## Requirement
If `breaker_active = true` or `emergency_pause = true`, `authorize_breaker_action` must never return `BreakerDecision::Allow` for `ActionKind::Open`.
Conversely, `ActionKind::Exit`, `ActionKind::Settle`, `ActionKind::EmergencyRecovery`, and `ActionKind::Withdraw` must not be blocked merely because an entry breaker is active.

## Inputs
- `breaker_active: bool`
- `emergency_pause: bool`
- `action: ActionKind`

## Assumptions
- Caller supplies valid `ActionKind` enum discriminant (invalid codes map to `DenyInvalidInput`).
- Venue execution, oracle correctness, and UI state are outside the kernel boundary.

## Severity
CRITICAL

## Required For Activation
true
