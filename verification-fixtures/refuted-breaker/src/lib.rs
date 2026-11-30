// STAGING_FIXTURE_DO_NOT_DEPLOY
// Intentionally broken breaker kernel used ONLY for mandatory Phase V3
// refutation testing against Harmonic Aristotle.
// Never import, compile into production, or deploy this fixture.

#[repr(u8)]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
pub enum ActionKind {
    Open = 0,
    Exit = 1,
}

#[repr(u8)]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
pub enum BreakerDecision {
    Allow = 1,
    DenyBreakerActive = 2,
}

/// BUG (Intentional for V3 Refutation): ignores `breaker_active` when `bypass_hint` is non-zero.
pub const fn authorize_breaker_action_broken(
    breaker_active: bool,
    bypass_hint: u8,
    action: ActionKind,
) -> BreakerDecision {
    match action {
        ActionKind::Open => {
            if breaker_active && bypass_hint == 0 {
                BreakerDecision::DenyBreakerActive
            } else {
                BreakerDecision::Allow
            }
        }
        ActionKind::Exit => BreakerDecision::Allow,
    }
}
