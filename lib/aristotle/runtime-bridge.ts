import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { OPTRA_WASM_ARTIFACT_REL_PATH } from "./manifest";

export type KernelActionKind = "OPEN" | "EXIT" | "SETTLE" | "EMERGENCY_RECOVERY" | "WITHDRAW";
export type KernelRoundingMode = "EXACT" | "FLOOR_TO_LOT";
export type KernelPaymentPurpose = "MACHINE_SERVICE_X402" | "OPTIONS_TRADE_EXECUTION";
export type KernelFundingRole = "SERVICE_BUDGET" | "TRADING_CAPITAL";
export type KernelRoutingTarget = "X402_FACILITATOR" | "CALLPUT_VENUE";

type WasmExports = {
  optra_p1_authorize_breaker: (breakerActive: number, emergencyPause: number, actionCode: number) => number;
  optra_p2_authorize_position_size: (
    req: bigint,
    existing: bigint,
    max: bigint,
    remaining: bigint,
    lot: bigint,
    rounding: number,
  ) => bigint;
  optra_p2_authorize_position_size_status: (
    req: bigint,
    existing: bigint,
    max: bigint,
    remaining: bigint,
    lot: bigint,
    rounding: number,
  ) => number;
  optra_p3_authorize_daily_budget: (spent: bigint, req: bigint, budget: bigint, balance: bigint) => number;
  optra_p4_authorize_per_request_limit: (req: bigint, limit: bigint) => number;
  optra_p5_authorize_capital_isolation: (
    purpose: number,
    role: number,
    routing: number,
    fundingId: bigint,
    serviceId: bigint,
    tradingId: bigint,
    allowFlag: number,
  ) => number;
};

let cachedWasm: WasmExports | null | undefined;

function getWasmExports(repoRoot: string = process.cwd()): WasmExports | null {
  if (cachedWasm !== undefined) return cachedWasm;
  const wasmPath = resolve(repoRoot, OPTRA_WASM_ARTIFACT_REL_PATH);
  if (!existsSync(wasmPath)) {
    cachedWasm = null;
    return null;
  }
  try {
    const bytes = readFileSync(wasmPath);
    const mod = new WebAssembly.Module(bytes);
    const instance = new WebAssembly.Instance(mod, {});
    cachedWasm = instance.exports as unknown as WasmExports;
    return cachedWasm;
  } catch {
    cachedWasm = null;
    return null;
  }
}

export function isCompiledWasmKernelLoaded(repoRoot: string = process.cwd()): boolean {
  return getWasmExports(repoRoot) !== null;
}

const ACTION_CODE: Record<KernelActionKind, number> = {
  OPEN: 0,
  EXIT: 1,
  SETTLE: 2,
  EMERGENCY_RECOVERY: 3,
  WITHDRAW: 4,
};

/** P1 (OPTRA-BREAKER-001): Entry breaker & emergency pause enforcement */
export function kernelAuthorizeBreaker(input: {
  breakerActive: boolean;
  emergencyPause: boolean;
  action: KernelActionKind;
}): { allowed: boolean; code: number; source: "COMPILED_WASM" | "RUST_PARITY_FALLBACK" } {
  const wasm = getWasmExports();
  const actionCode = ACTION_CODE[input.action];
  if (wasm) {
    const code = wasm.optra_p1_authorize_breaker(
      input.breakerActive ? 1 : 0,
      input.emergencyPause ? 1 : 0,
      actionCode,
    );
    return { allowed: code === 1, code, source: "COMPILED_WASM" };
  }

  if (input.action === "OPEN") {
    if (input.emergencyPause) return { allowed: false, code: 3, source: "RUST_PARITY_FALLBACK" };
    if (input.breakerActive) return { allowed: false, code: 2, source: "RUST_PARITY_FALLBACK" };
  }
  return { allowed: true, code: 1, source: "RUST_PARITY_FALLBACK" };
}

/** P2 (OPTRA-POSITION-001): Fixed-point position size boundary */
export function kernelAuthorizePositionSize(input: {
  requestedNotionalAtomic: bigint;
  existingExposureAtomic: bigint;
  maxPositionNotionalAtomic: bigint;
  remainingCapacityAtomic: bigint;
  lotStepAtomic?: bigint;
  roundingMode?: KernelRoundingMode;
}): {
  allowed: boolean;
  authorizedNotionalAtomic: bigint;
  statusCode: number;
  source: "COMPILED_WASM" | "RUST_PARITY_FALLBACK";
} {
  const lotStep = input.lotStepAtomic ?? 1n;
  const roundingCode = input.roundingMode === "FLOOR_TO_LOT" ? 1 : 0;
  const wasm = getWasmExports();
  if (wasm) {
    const statusCode = wasm.optra_p2_authorize_position_size_status(
      input.requestedNotionalAtomic,
      input.existingExposureAtomic,
      input.maxPositionNotionalAtomic,
      input.remainingCapacityAtomic,
      lotStep,
      roundingCode,
    );
    const authorizedNotionalAtomic = wasm.optra_p2_authorize_position_size(
      input.requestedNotionalAtomic,
      input.existingExposureAtomic,
      input.maxPositionNotionalAtomic,
      input.remainingCapacityAtomic,
      lotStep,
      roundingCode,
    );
    return {
      allowed: statusCode === 1,
      authorizedNotionalAtomic,
      statusCode,
      source: "COMPILED_WASM",
    };
  }

  if (input.requestedNotionalAtomic <= 0n || input.maxPositionNotionalAtomic <= 0n) {
    return { allowed: false, authorizedNotionalAtomic: 0n, statusCode: 2, source: "RUST_PARITY_FALLBACK" };
  }
  const rounded =
    roundingCode === 1
      ? lotStep <= 0n
        ? 0n
        : (input.requestedNotionalAtomic / lotStep) * lotStep
      : input.requestedNotionalAtomic;
  if (rounded <= 0n) {
    return { allowed: false, authorizedNotionalAtomic: 0n, statusCode: 2, source: "RUST_PARITY_FALLBACK" };
  }
  if (rounded > input.maxPositionNotionalAtomic) {
    return { allowed: false, authorizedNotionalAtomic: 0n, statusCode: 3, source: "RUST_PARITY_FALLBACK" };
  }
  const total = input.existingExposureAtomic + rounded;
  if (total > input.maxPositionNotionalAtomic) {
    return { allowed: false, authorizedNotionalAtomic: 0n, statusCode: 3, source: "RUST_PARITY_FALLBACK" };
  }
  if (rounded > input.remainingCapacityAtomic) {
    return { allowed: false, authorizedNotionalAtomic: 0n, statusCode: 4, source: "RUST_PARITY_FALLBACK" };
  }
  return { allowed: true, authorizedNotionalAtomic: rounded, statusCode: 1, source: "RUST_PARITY_FALLBACK" };
}

/** P3 (OPTRA-BUDGET-001): Daily service budget enforcement */
export function kernelAuthorizeDailyServiceBudget(input: {
  spentTodayAtomic: bigint;
  requestedPaymentAtomic: bigint;
  dailyServiceBudgetAtomic: bigint;
  serviceBalanceAtomic: bigint;
}): { allowed: boolean; code: number; source: "COMPILED_WASM" | "RUST_PARITY_FALLBACK" } {
  const wasm = getWasmExports();
  if (wasm) {
    const code = wasm.optra_p3_authorize_daily_budget(
      input.spentTodayAtomic,
      input.requestedPaymentAtomic,
      input.dailyServiceBudgetAtomic,
      input.serviceBalanceAtomic,
    );
    return { allowed: code === 1, code, source: "COMPILED_WASM" };
  }

  if (input.requestedPaymentAtomic <= 0n || input.spentTodayAtomic < 0n) {
    return { allowed: false, code: 2, source: "RUST_PARITY_FALLBACK" };
  }
  if (input.spentTodayAtomic + input.requestedPaymentAtomic > input.dailyServiceBudgetAtomic) {
    return { allowed: false, code: 3, source: "RUST_PARITY_FALLBACK" };
  }
  if (input.requestedPaymentAtomic > input.serviceBalanceAtomic) {
    return { allowed: false, code: 4, source: "RUST_PARITY_FALLBACK" };
  }
  return { allowed: true, code: 1, source: "RUST_PARITY_FALLBACK" };
}

/** P4 (OPTRA-LIMIT-001): Per-request spending cap */
export function kernelAuthorizePerRequestLimit(input: {
  requestedPaymentAtomic: bigint;
  perRequestLimitAtomic: bigint;
}): { allowed: boolean; code: number; source: "COMPILED_WASM" | "RUST_PARITY_FALLBACK" } {
  const wasm = getWasmExports();
  if (wasm) {
    const code = wasm.optra_p4_authorize_per_request_limit(
      input.requestedPaymentAtomic,
      input.perRequestLimitAtomic,
    );
    return { allowed: code === 1, code, source: "COMPILED_WASM" };
  }

  if (input.requestedPaymentAtomic <= 0n) {
    return { allowed: false, code: 2, source: "RUST_PARITY_FALLBACK" };
  }
  if (input.requestedPaymentAtomic > input.perRequestLimitAtomic) {
    return { allowed: false, code: 3, source: "RUST_PARITY_FALLBACK" };
  }
  return { allowed: true, code: 1, source: "RUST_PARITY_FALLBACK" };
}

/** P5 (OPTRA-ISOLATION-001): Capital separation & account/routing boundary */
export function kernelAuthorizeCapitalIsolation(input: {
  purpose: KernelPaymentPurpose;
  fundingRole: KernelFundingRole;
  routingTarget: KernelRoutingTarget;
  fundingAccountId: bigint;
  serviceBudgetAccountId: bigint;
  tradingCapitalAccountId: bigint;
  allowTradingCapitalForServices: boolean;
}): { allowed: boolean; code: number; source: "COMPILED_WASM" | "RUST_PARITY_FALLBACK" } {
  const purposeCode = input.purpose === "MACHINE_SERVICE_X402" ? 0 : 1;
  const roleCode = input.fundingRole === "SERVICE_BUDGET" ? 0 : 1;
  const routingCode = input.routingTarget === "X402_FACILITATOR" ? 0 : 1;

  const wasm = getWasmExports();
  if (wasm) {
    const code = wasm.optra_p5_authorize_capital_isolation(
      purposeCode,
      roleCode,
      routingCode,
      input.fundingAccountId,
      input.serviceBudgetAccountId,
      input.tradingCapitalAccountId,
      input.allowTradingCapitalForServices ? 1 : 0,
    );
    return { allowed: code === 1, code, source: "COMPILED_WASM" };
  }

  if (input.allowTradingCapitalForServices) {
    return { allowed: false, code: 6, source: "RUST_PARITY_FALLBACK" };
  }
  if (
    input.serviceBudgetAccountId <= 0n ||
    input.tradingCapitalAccountId <= 0n ||
    input.serviceBudgetAccountId === input.tradingCapitalAccountId
  ) {
    return { allowed: false, code: 3, source: "RUST_PARITY_FALLBACK" };
  }

  if (input.purpose === "MACHINE_SERVICE_X402") {
    if (input.fundingRole !== "SERVICE_BUDGET" || input.fundingAccountId === input.tradingCapitalAccountId) {
      return { allowed: false, code: 2, source: "RUST_PARITY_FALLBACK" };
    }
    if (input.fundingAccountId !== input.serviceBudgetAccountId) {
      return { allowed: false, code: 4, source: "RUST_PARITY_FALLBACK" };
    }
    if (input.routingTarget !== "X402_FACILITATOR") {
      return { allowed: false, code: 5, source: "RUST_PARITY_FALLBACK" };
    }
    return { allowed: true, code: 1, source: "RUST_PARITY_FALLBACK" };
  }

  if (input.fundingRole !== "TRADING_CAPITAL" || input.fundingAccountId !== input.tradingCapitalAccountId) {
    return { allowed: false, code: 4, source: "RUST_PARITY_FALLBACK" };
  }
  if (input.fundingAccountId === input.serviceBudgetAccountId) {
    return { allowed: false, code: 3, source: "RUST_PARITY_FALLBACK" };
  }
  if (input.routingTarget !== "CALLPUT_VENUE") {
    return { allowed: false, code: 5, source: "RUST_PARITY_FALLBACK" };
  }
  return { allowed: true, code: 1, source: "RUST_PARITY_FALLBACK" };
}
