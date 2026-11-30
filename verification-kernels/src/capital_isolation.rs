/// OPTRA-ISOLATION-001 (P5): Capital Separation Kernel
///
/// Enforces BOTH account-role and concrete funding-account / payment-routing boundaries:
/// - Machine-service payments MUST be funded exclusively by `FundingAccountRole::ServiceBudget`
/// - `funding_account_id` MUST equal `service_budget_account_id`
/// - `funding_account_id` MUST NOT equal `trading_capital_account_id`
/// - `service_budget_account_id` MUST NOT equal `trading_capital_account_id`
/// - `routing_target` for machine-service payments MUST be `RoutingTarget::X402Facilitator`
/// - `allow_trading_capital_for_services` MUST be `false`

#[repr(u8)]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
pub enum PaymentPurpose {
    MachineServiceX402 = 0,
    OptionsTradeExecution = 1,
}

#[repr(u8)]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
pub enum FundingAccountRole {
    ServiceBudget = 0,
    TradingCapital = 1,
}

#[repr(u8)]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
pub enum RoutingTarget {
    X402Facilitator = 0,
    CallPutVenue = 1,
}

#[repr(u8)]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
pub enum IsolationDecision {
    Allow = 1,
    DenyTradingCapitalForServices = 2,
    DenyAccountIdCollision = 3,
    DenyUnmatchedFundingAccount = 4,
    DenyInvalidRoutingBoundary = 5,
    DenyPolicyFlagViolation = 6,
}

pub const fn authorize_capital_isolation(
    purpose: PaymentPurpose,
    funding_role: FundingAccountRole,
    routing_target: RoutingTarget,
    funding_account_id: u64,
    service_budget_account_id: u64,
    trading_capital_account_id: u64,
    allow_trading_capital_for_services: bool,
) -> IsolationDecision {
    if allow_trading_capital_for_services {
        return IsolationDecision::DenyPolicyFlagViolation;
    }

    if service_budget_account_id == 0
        || trading_capital_account_id == 0
        || service_budget_account_id == trading_capital_account_id
    {
        return IsolationDecision::DenyAccountIdCollision;
    }

    match purpose {
        PaymentPurpose::MachineServiceX402 => {
            if !matches!(funding_role, FundingAccountRole::ServiceBudget) {
                return IsolationDecision::DenyTradingCapitalForServices;
            }
            if funding_account_id == trading_capital_account_id {
                return IsolationDecision::DenyTradingCapitalForServices;
            }
            if funding_account_id != service_budget_account_id {
                return IsolationDecision::DenyUnmatchedFundingAccount;
            }
            if !matches!(routing_target, RoutingTarget::X402Facilitator) {
                return IsolationDecision::DenyInvalidRoutingBoundary;
            }
            IsolationDecision::Allow
        }
        PaymentPurpose::OptionsTradeExecution => {
            if !matches!(funding_role, FundingAccountRole::TradingCapital) {
                return IsolationDecision::DenyUnmatchedFundingAccount;
            }
            if funding_account_id == service_budget_account_id {
                return IsolationDecision::DenyAccountIdCollision;
            }
            if funding_account_id != trading_capital_account_id {
                return IsolationDecision::DenyUnmatchedFundingAccount;
            }
            if !matches!(routing_target, RoutingTarget::CallPutVenue) {
                return IsolationDecision::DenyInvalidRoutingBoundary;
            }
            IsolationDecision::Allow
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn p5_prevents_trading_capital_funding_machine_services() {
        assert_eq!(
            authorize_capital_isolation(
                PaymentPurpose::MachineServiceX402,
                FundingAccountRole::ServiceBudget,
                RoutingTarget::X402Facilitator,
                1001,
                1001,
                2002,
                false
            ),
            IsolationDecision::Allow
        );

        // Even if role claims ServiceBudget, matching trading_capital_account_id is denied
        assert_eq!(
            authorize_capital_isolation(
                PaymentPurpose::MachineServiceX402,
                FundingAccountRole::ServiceBudget,
                RoutingTarget::X402Facilitator,
                2002,
                1001,
                2002,
                false
            ),
            IsolationDecision::DenyTradingCapitalForServices
        );

        // TradingCapital role for MachineServiceX402 is denied
        assert_eq!(
            authorize_capital_isolation(
                PaymentPurpose::MachineServiceX402,
                FundingAccountRole::TradingCapital,
                RoutingTarget::X402Facilitator,
                2002,
                1001,
                2002,
                false
            ),
            IsolationDecision::DenyTradingCapitalForServices
        );
    }
}
