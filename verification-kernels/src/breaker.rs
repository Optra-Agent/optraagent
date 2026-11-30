/// OPTRA-BREAKER-001 (P1): Entry Breaker Enforcement Kernel
///
/// Deterministic boundary:
/// - If `emergency_pause` is true, `Open` is ALWAYS denied.
/// - If `breaker_active` is true, `Open` is ALWAYS denied.
/// - `Exit`, `Settle`, `EmergencyRecovery`, and `Withdraw` are NEVER trapped
///   solely because an entry breaker is active.

#[repr(u8)]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
pub enum ActionKind {
    Open = 0,
    Exit = 1,
    Settle = 2,
    EmergencyRecovery = 3,
    Withdraw = 4,
}

impl ActionKind {
    pub const fn from_u8(val: u8) -> Option<Self> {
        match val {
            0 => Some(Self::Open),
            1 => Some(Self::Exit),
            2 => Some(Self::Settle),
            3 => Some(Self::EmergencyRecovery),
            4 => Some(Self::Withdraw),
            _ => None,
        }
    }
}

#[repr(u8)]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
pub enum BreakerDecision {
    Allow = 1,
    DenyBreakerActive = 2,
    DenyEmergencyPause = 3,
    DenyInvalidInput = 4,
}

pub const fn authorize_breaker_action(
    breaker_active: bool,
    emergency_pause: bool,
    action: ActionKind,
) -> BreakerDecision {
    match action {
        ActionKind::Open => {
            if emergency_pause {
                BreakerDecision::DenyEmergencyPause
            } else if breaker_active {
                BreakerDecision::DenyBreakerActive
            } else {
                BreakerDecision::Allow
            }
        }
        ActionKind::Exit
        | ActionKind::Settle
        | ActionKind::EmergencyRecovery
        | ActionKind::Withdraw => BreakerDecision::Allow,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn p1_breaker_blocks_open_never_traps_exit() {
        assert_eq!(
            authorize_breaker_action(true, false, ActionKind::Open),
            BreakerDecision::DenyBreakerActive
        );
        assert_eq!(
            authorize_breaker_action(false, true, ActionKind::Open),
            BreakerDecision::DenyEmergencyPause
        );
        assert_eq!(
            authorize_breaker_action(false, false, ActionKind::Open),
            BreakerDecision::Allow
        );
        assert_eq!(
            authorize_breaker_action(true, true, ActionKind::Exit),
            BreakerDecision::Allow
        );
        assert_eq!(
            authorize_breaker_action(true, true, ActionKind::Withdraw),
            BreakerDecision::Allow
        );
    }
}
