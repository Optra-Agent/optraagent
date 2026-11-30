/// OPTRA-LIMIT-001 (P4): Per-Request Spending Limit Kernel
///
/// Guarantees:
/// - `requested_payment_atomic > 0`
/// - `requested_payment_atomic <= per_request_limit_atomic`

#[repr(u8)]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
pub enum PerRequestDecision {
    Allow = 1,
    DenyInvalidAmount = 2,
    DenyPerRequestLimitExceeded = 3,
}

pub const fn authorize_per_request_limit(
    requested_payment_atomic: u64,
    per_request_limit_atomic: u64,
) -> PerRequestDecision {
    if requested_payment_atomic == 0 {
        return PerRequestDecision::DenyInvalidAmount;
    }
    if requested_payment_atomic > per_request_limit_atomic {
        return PerRequestDecision::DenyPerRequestLimitExceeded;
    }
    PerRequestDecision::Allow
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn p4_enforces_per_request_cap() {
        assert_eq!(
            authorize_per_request_limit(20_000, 50_000),
            PerRequestDecision::Allow
        );
        assert_eq!(
            authorize_per_request_limit(50_001, 50_000),
            PerRequestDecision::DenyPerRequestLimitExceeded
        );
        assert_eq!(
            authorize_per_request_limit(0, 50_000),
            PerRequestDecision::DenyInvalidAmount
        );
    }
}
