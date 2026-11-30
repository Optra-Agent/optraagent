/// OPTRA-BUDGET-001 (P3): Daily Service Budget Kernel
///
/// Guarantees:
/// - `requested_payment_atomic > 0`
/// - No overflow on `spent_today_atomic + requested_payment_atomic`
/// - `spent_today_atomic + requested_payment_atomic <= daily_service_budget_atomic`
/// - `requested_payment_atomic <= service_balance_atomic`

#[repr(u8)]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
pub enum BudgetDecision {
    Allow = 1,
    DenyInvalidAmount = 2,
    DenyDailyBudgetExceeded = 3,
    DenyInsufficientServiceBalance = 4,
    DenyOverflow = 5,
}

pub const fn authorize_daily_service_budget(
    spent_today_atomic: u64,
    requested_payment_atomic: u64,
    daily_service_budget_atomic: u64,
    service_balance_atomic: u64,
) -> BudgetDecision {
    if requested_payment_atomic == 0 {
        return BudgetDecision::DenyInvalidAmount;
    }

    let Some(projected_daily_spend) = spent_today_atomic.checked_add(requested_payment_atomic) else {
        return BudgetDecision::DenyOverflow;
    };

    if projected_daily_spend > daily_service_budget_atomic {
        return BudgetDecision::DenyDailyBudgetExceeded;
    }

    if requested_payment_atomic > service_balance_atomic {
        return BudgetDecision::DenyInsufficientServiceBalance;
    }

    BudgetDecision::Allow
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn p3_enforces_daily_budget_and_overflow() {
        assert_eq!(
            authorize_daily_service_budget(80_000, 20_000, 100_000, 500_000),
            BudgetDecision::Allow
        );
        assert_eq!(
            authorize_daily_service_budget(80_000, 20_001, 100_000, 500_000),
            BudgetDecision::DenyDailyBudgetExceeded
        );
        assert_eq!(
            authorize_daily_service_budget(u64::MAX, 1, u64::MAX, u64::MAX),
            BudgetDecision::DenyOverflow
        );
    }
}
