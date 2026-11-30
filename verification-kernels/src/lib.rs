pub mod breaker;
pub mod capital_isolation;
pub mod per_request_limit;
pub mod position_sizing;
pub mod service_budget;

use breaker::{authorize_breaker_action, ActionKind, BreakerDecision};
use capital_isolation::{
    authorize_capital_isolation, FundingAccountRole, IsolationDecision, PaymentPurpose,
    RoutingTarget,
};
use per_request_limit::{authorize_per_request_limit, PerRequestDecision};
use position_sizing::{authorize_position_size, PositionSizeStatus, RoundingMode};
use service_budget::{authorize_daily_service_budget, BudgetDecision};

#[no_mangle]
pub extern "C" fn optra_p1_authorize_breaker(
    breaker_active: u8,
    emergency_pause: u8,
    action_code: u8,
) -> u8 {
    let Some(action) = ActionKind::from_u8(action_code) else {
        return BreakerDecision::DenyInvalidInput as u8;
    };
    authorize_breaker_action(breaker_active != 0, emergency_pause != 0, action) as u8
}

#[no_mangle]
pub extern "C" fn optra_p2_authorize_position_size(
    requested_notional_atomic: u64,
    existing_exposure_atomic: u64,
    max_position_notional_atomic: u64,
    remaining_capacity_atomic: u64,
    lot_step_atomic: u64,
    rounding_mode_code: u8,
) -> u64 {
    let rounding = match rounding_mode_code {
        0 => RoundingMode::Exact,
        1 => RoundingMode::FloorToLot,
        _ => return 0,
    };
    let decision = authorize_position_size(
        requested_notional_atomic,
        existing_exposure_atomic,
        max_position_notional_atomic,
        remaining_capacity_atomic,
        lot_step_atomic,
        rounding,
    );
    if matches!(decision.status, PositionSizeStatus::Allow) {
        decision.authorized_notional_atomic
    } else {
        0
    }
}

#[no_mangle]
pub extern "C" fn optra_p2_authorize_position_size_status(
    requested_notional_atomic: u64,
    existing_exposure_atomic: u64,
    max_position_notional_atomic: u64,
    remaining_capacity_atomic: u64,
    lot_step_atomic: u64,
    rounding_mode_code: u8,
) -> u8 {
    let rounding = match rounding_mode_code {
        0 => RoundingMode::Exact,
        1 => RoundingMode::FloorToLot,
        _ => return PositionSizeStatus::DenyZeroOrInvalid as u8,
    };
    authorize_position_size(
        requested_notional_atomic,
        existing_exposure_atomic,
        max_position_notional_atomic,
        remaining_capacity_atomic,
        lot_step_atomic,
        rounding,
    )
    .status as u8
}

#[no_mangle]
pub extern "C" fn optra_p3_authorize_daily_budget(
    spent_today_atomic: u64,
    requested_payment_atomic: u64,
    daily_service_budget_atomic: u64,
    service_balance_atomic: u64,
) -> u8 {
    authorize_daily_service_budget(
        spent_today_atomic,
        requested_payment_atomic,
        daily_service_budget_atomic,
        service_balance_atomic,
    ) as u8
}

#[no_mangle]
pub extern "C" fn optra_p4_authorize_per_request_limit(
    requested_payment_atomic: u64,
    per_request_limit_atomic: u64,
) -> u8 {
    authorize_per_request_limit(requested_payment_atomic, per_request_limit_atomic) as u8
}

#[no_mangle]
pub extern "C" fn optra_p5_authorize_capital_isolation(
    purpose_code: u8,
    funding_role_code: u8,
    routing_target_code: u8,
    funding_account_id: u64,
    service_budget_account_id: u64,
    trading_capital_account_id: u64,
    allow_trading_capital_for_services: u8,
) -> u8 {
    let purpose = match purpose_code {
        0 => PaymentPurpose::MachineServiceX402,
        1 => PaymentPurpose::OptionsTradeExecution,
        _ => return IsolationDecision::DenyInvalidRoutingBoundary as u8,
    };
    let funding_role = match funding_role_code {
        0 => FundingAccountRole::ServiceBudget,
        1 => FundingAccountRole::TradingCapital,
        _ => return IsolationDecision::DenyUnmatchedFundingAccount as u8,
    };
    let routing_target = match routing_target_code {
        0 => RoutingTarget::X402Facilitator,
        1 => RoutingTarget::CallPutVenue,
        _ => return IsolationDecision::DenyInvalidRoutingBoundary as u8,
    };
    authorize_capital_isolation(
        purpose,
        funding_role,
        routing_target,
        funding_account_id,
        service_budget_account_id,
        trading_capital_account_id,
        allow_trading_capital_for_services != 0,
    ) as u8
}
