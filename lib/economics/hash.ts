import { createHash } from "node:crypto";
import type { EconomicMandate } from "./types";

export function canonicalEconomicMandateHash(mandate: EconomicMandate): string {
  const normalized = {
    enabled: mandate.enabled,
    settlementAsset: mandate.settlementAsset,
    dailyServiceBudgetAtomic: mandate.dailyServiceBudgetAtomic,
    perRequestLimitAtomic: mandate.perRequestLimitAtomic,
    approvedProviders: [...mandate.approvedProviders].sort(),
    approvedServiceCategories: [...mandate.approvedServiceCategories].sort(),
    requireKnownProvider: mandate.requireKnownProvider,
    maxRequestsPerHour: mandate.maxRequestsPerHour,
    onBudgetExhausted: mandate.onBudgetExhausted,
    onUnknownProvider: mandate.onUnknownProvider,
    budgetReset: mandate.budgetReset,
    allowTradingCapitalForServices: mandate.allowTradingCapitalForServices,
  };
  const digest = createHash("sha256").update(JSON.stringify(normalized)).digest("hex");
  return `sha256:${digest}`;
}
