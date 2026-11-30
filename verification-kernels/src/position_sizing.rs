/// OPTRA-POSITION-001 (P2): Position Size Boundary Kernel
///
/// Fixed-point 6-decimal atomic USD units (`u64`).
/// Guarantees:
/// - No overflow on `existing_exposure_atomic + authorized_notional_atomic`
/// - `authorized_notional_atomic <= max_position_notional_atomic`
/// - `existing_exposure_atomic + authorized_notional_atomic <= max_position_notional_atomic`
/// - `authorized_notional_atomic <= remaining_capacity_atomic`

#[repr(u8)]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
pub enum RoundingMode {
    Exact = 0,
    FloorToLot = 1,
}

#[repr(u8)]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
pub enum PositionSizeStatus {
    Allow = 1,
    DenyZeroOrInvalid = 2,
    DenyExceedsMandateMax = 3,
    DenyExceedsRemainingCapacity = 4,
    DenyOverflow = 5,
}

#[derive(Copy, Clone, Debug, Eq, PartialEq)]
pub struct PositionSizeDecision {
    pub status: PositionSizeStatus,
    pub authorized_notional_atomic: u64,
}

pub const fn authorize_position_size(
    requested_notional_atomic: u64,
    existing_exposure_atomic: u64,
    max_position_notional_atomic: u64,
    remaining_capacity_atomic: u64,
    lot_step_atomic: u64,
    rounding_mode: RoundingMode,
) -> PositionSizeDecision {
    if requested_notional_atomic == 0 || max_position_notional_atomic == 0 {
        return PositionSizeDecision {
            status: PositionSizeStatus::DenyZeroOrInvalid,
            authorized_notional_atomic: 0,
        };
    }

    let rounded_notional = match rounding_mode {
        RoundingMode::Exact => requested_notional_atomic,
        RoundingMode::FloorToLot => {
            if lot_step_atomic == 0 {
                return PositionSizeDecision {
                    status: PositionSizeStatus::DenyZeroOrInvalid,
                    authorized_notional_atomic: 0,
                };
            }
            (requested_notional_atomic / lot_step_atomic) * lot_step_atomic
        }
    };

    if rounded_notional == 0 {
        return PositionSizeDecision {
            status: PositionSizeStatus::DenyZeroOrInvalid,
            authorized_notional_atomic: 0,
        };
    }

    if rounded_notional > max_position_notional_atomic {
        return PositionSizeDecision {
            status: PositionSizeStatus::DenyExceedsMandateMax,
            authorized_notional_atomic: 0,
        };
    }

    let Some(total_exposure) = existing_exposure_atomic.checked_add(rounded_notional) else {
        return PositionSizeDecision {
            status: PositionSizeStatus::DenyOverflow,
            authorized_notional_atomic: 0,
        };
    };

    if total_exposure > max_position_notional_atomic {
        return PositionSizeDecision {
            status: PositionSizeStatus::DenyExceedsMandateMax,
            authorized_notional_atomic: 0,
        };
    }

    if rounded_notional > remaining_capacity_atomic {
        return PositionSizeDecision {
            status: PositionSizeStatus::DenyExceedsRemainingCapacity,
            authorized_notional_atomic: 0,
        };
    }

    PositionSizeDecision {
        status: PositionSizeStatus::Allow,
        authorized_notional_atomic: rounded_notional,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn p2_enforces_mandate_max_and_checked_addition() {
        let ok = authorize_position_size(25_000_000, 50_000_000, 100_000_000, 50_000_000, 1_000_000, RoundingMode::FloorToLot);
        assert_eq!(ok.status, PositionSizeStatus::Allow);
        assert_eq!(ok.authorized_notional_atomic, 25_000_000);

        let over = authorize_position_size(60_000_000, 50_000_000, 100_000_000, 60_000_000, 1_000_000, RoundingMode::Exact);
        assert_eq!(over.status, PositionSizeStatus::DenyExceedsMandateMax);
        assert_eq!(over.authorized_notional_atomic, 0);

        let overflow = authorize_position_size(u64::MAX, 10, u64::MAX, u64::MAX, 1, RoundingMode::Exact);
        assert_eq!(overflow.status, PositionSizeStatus::DenyOverflow);
    }
}
