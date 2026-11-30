import { and, desc, eq, gte, isNotNull } from "drizzle-orm";
import { agents, harmonicExpectations, marketSnapshots, optraGrades } from "../../db/schema";
import type { AppDatabase } from "../db/client";
import { isRegularEquitySession } from "../engine/us-market-session";
import { hashCanonical } from "./crypto";
import { HarmonicRepository } from "./repository";
import { HarmonicService } from "./service";
import type { HarmonicDirection, HarmonicHorizon } from "./types";

export const HARMONIC_RANKING_THRESHOLD = 30;
export const HARMONIC_MAX_OPEN_PER_AGENT = 50;
export const HARMONIC_DAILY_QUOTA_PER_AGENT = 200;
export const HARMONIC_SUPPORTED_ASSETS = [
  "NVDA",
  "AAPL",
  "TSLA",
  "AMZN",
  "MSFT",
  "GOOGL",
  "META",
  "AMD",
  "PLTR",
] as const;

const HORIZON_MS: Record<HarmonicHorizon, number> = {
  "1h": 60 * 60 * 1000,
  "4h": 4 * 60 * 60 * 1000,
  "1d": 24 * 60 * 60 * 1000,
  "7d": 7 * 24 * 60 * 60 * 1000,
};

export function computeHorizonMaturity(filedAt: Date, horizon: HarmonicHorizon): Date {
  return new Date(filedAt.getTime() + (HORIZON_MS[horizon] ?? HORIZON_MS["1d"]));
}

/**
 * Avoids weekend/closed-market flat-print filings by requiring regular US equity
 * session for intraday/daily predictions and rejecting stale market snapshots.
 */
export function isEligibleFilingWindow(input: {
  now: Date;
  snapshotUpdatedAt?: Date | null;
  maxSnapshotAgeMs?: number;
}): { eligible: boolean; reason?: string } {
  const nowIso = input.now.toISOString();
  if (!isRegularEquitySession(nowIso)) {
    return {
      eligible: false,
      reason: "OUTSIDE_REGULAR_EQUITY_SESSION: Avoiding weekend or after-hours flat-print filing.",
    };
  }
  if (input.snapshotUpdatedAt) {
    const ageMs = input.now.getTime() - input.snapshotUpdatedAt.getTime();
    const maxAge = input.maxSnapshotAgeMs ?? 90 * 60 * 1000;
    if (ageMs > maxAge) {
      return {
        eligible: false,
        reason: `STALE_MARKET_DATA: Latest snapshot is ${Math.round(ageMs / 60_000)}m old.`,
      };
    }
  }
  return { eligible: true };
}

export function officialAgentUrl(registryId: string | null | undefined): string | null {
  if (!registryId) return null;
  return `https://harmonicagent.solutions/api/registry/agents/${registryId}`;
}

export function officialFilingUrl(filingId: string | null | undefined): string | null {
  if (!filingId) return null;
  return `https://harmonicagent.solutions/api/registry/filings/${filingId}`;
}

export type ExternalFilingLookup = {
  id: string;
  status: string;
  right: boolean | null;
  reference: number | null;
  mark: number | null;
  moveBps: number | null;
  matureAt: string | null;
};

export async function fetchExternalHarmonicFiling(
  filingId: string,
  fetchFn: typeof fetch = fetch,
): Promise<ExternalFilingLookup | null> {
  try {
    const res = await fetchFn(
      `https://harmonicagent.solutions/api/registry/filings/${encodeURIComponent(filingId)}`,
      { headers: { Accept: "application/json" }, cache: "no-store" },
    );
    if (!res.ok) return null;
    const json = (await res.json()) as { ok?: boolean; filing?: ExternalFilingLookup };
    if (!json.ok || !json.filing) return null;
    return json.filing;
  } catch {
    return null;
  }
}

export async function reconcilePendingHarmonicFilings(
  db: AppDatabase,
  options?: { fetchFn?: typeof fetch; limit?: number },
): Promise<{ checked: number; graded: number; stillPending: number }> {
  const repo = new HarmonicRepository(db);
  const service = new HarmonicService(repo);
  const fetchFn = options?.fetchFn ?? fetch;

  const pendingRows = await db
    .select({
      exp: harmonicExpectations,
      grade: optraGrades,
    })
    .from(harmonicExpectations)
    .leftJoin(
      optraGrades,
      and(
        eq(optraGrades.agentId, harmonicExpectations.agentId),
        eq(optraGrades.decisionId, harmonicExpectations.decisionId),
      ),
    )
    .where(isNotNull(harmonicExpectations.harmonicReference))
    .orderBy(desc(harmonicExpectations.createdAt))
    .limit(options?.limit ?? 50);

  let checked = 0;
  let graded = 0;
  let stillPending = 0;

  for (const row of pendingRows) {
    const ref = row.exp.harmonicReference;
    if (!ref) continue;
    if (
      row.grade &&
      (row.grade.expectationOutcome === "CORRECT" ||
        row.grade.expectationOutcome === "INCORRECT")
    ) {
      continue;
    }

    checked += 1;
    const ext = await fetchExternalHarmonicFiling(ref, fetchFn);
    if (!ext || ext.status !== "graded" || typeof ext.right !== "boolean") {
      stillPending += 1;
      continue;
    }

    await service.recordOutcomeAndGrade({
      agentId: row.exp.agentId,
      decisionId: row.exp.decisionId,
      ruleCompliance: "PASS",
      expectationOutcome: ext.right ? "CORRECT" : "INCORRECT",
      evidenceRefs: [officialFilingUrl(ref)!],
    });
    graded += 1;
  }

  return { checked, graded, stillPending };
}

export function buildAgentGradingSummary(input: {
  registryId: string | null;
  expectations: Array<{
    id: string;
    decisionId: string;
    underlying: string;
    direction: string;
    horizon: string;
    status: string;
    harmonicReference: string | null;
    createdAt: Date | string;
  }>;
  grades: Array<{
    decisionId: string;
    expectationOutcome: string;
    ruleCompliance: string;
    harmonicReference: string | null;
    gradedAt: Date | string;
  }>;
}) {
  const gradeByDecision = new Map(input.grades.map((g) => [g.decisionId, g]));
  let correctCount = 0;
  let incorrectCount = 0;
  let pendingCount = 0;

  const upcomingMaturities: Array<{
    decisionId: string;
    subject: string;
    direction: string;
    horizon: string;
    harmonicReference: string | null;
    filingUrl: string | null;
    filedAt: string;
    matureAt: string;
  }> = [];

  for (const exp of input.expectations) {
    if (!exp.harmonicReference) continue;
    const grade = gradeByDecision.get(exp.decisionId);
    const outcome = grade?.expectationOutcome ?? "PENDING";
    if (outcome === "CORRECT") correctCount += 1;
    else if (outcome === "INCORRECT") incorrectCount += 1;
    else {
      pendingCount += 1;
      const filedAt = new Date(exp.createdAt);
      const matureAt = computeHorizonMaturity(
        filedAt,
        (exp.horizon as HarmonicHorizon) || "1d",
      );
      upcomingMaturities.push({
        decisionId: exp.decisionId,
        subject: exp.underlying,
        direction: exp.direction,
        horizon: exp.horizon,
        harmonicReference: exp.harmonicReference,
        filingUrl: officialFilingUrl(exp.harmonicReference),
        filedAt: filedAt.toISOString(),
        matureAt: matureAt.toISOString(),
      });
    }
  }

  const totalGraded = correctCount + incorrectCount;
  const accuracyPct =
    totalGraded > 0 ? Number(((correctCount / totalGraded) * 100).toFixed(1)) : null;

  return {
    agentUrl: officialAgentUrl(input.registryId),
    totalFiled: input.expectations.filter((e) => Boolean(e.harmonicReference)).length,
    totalGraded,
    correctCount,
    incorrectCount,
    pendingCount,
    accuracyPct,
    rankingThreshold: HARMONIC_RANKING_THRESHOLD,
    remainingToRankThreshold: Math.max(0, HARMONIC_RANKING_THRESHOLD - totalGraded),
    rankingEligible: totalGraded >= HARMONIC_RANKING_THRESHOLD,
    upcomingMaturities: upcomingMaturities.sort(
      (a, b) => new Date(a.matureAt).getTime() - new Date(b.matureAt).getTime(),
    ),
  };
}

export async function runContinuousHarmonicCycle(
  db: AppDatabase,
  options?: {
    now?: Date;
    horizon?: HarmonicHorizon;
    assets?: readonly string[];
    fetchFn?: typeof fetch;
  },
) {
  const now = options?.now ?? new Date();
  const horizon: HarmonicHorizon = options?.horizon ?? "4h";
  const targetAssets = options?.assets ?? ["NVDA", "AAPL", "TSLA", "AMZN", "MSFT"];

  const reconciliation = await reconcilePendingHarmonicFilings(db, {
    fetchFn: options?.fetchFn,
  });

  const windowCheck = isEligibleFilingWindow({ now });
  if (!windowCheck.eligible) {
    return {
      ok: true,
      reconciliation,
      filedCount: 0,
      skippedReason: windowCheck.reason,
    };
  }

  const repo = new HarmonicRepository(db);
  const service = new HarmonicService(repo);

  const runningHouseAgents = await db
    .select()
    .from(agents)
    .where(and(eq(agents.kind, "house"), eq(agents.status, "running")));

  const snapshots = await db
    .select()
    .from(marketSnapshots)
    .orderBy(desc(marketSnapshots.observedAt));
  const latestBySymbol = new Map<string, typeof snapshots[number]>();
  const previousBySymbol = new Map<string, typeof snapshots[number]>();
  for (const snap of snapshots) {
    const sym = snap.symbol.toUpperCase();
    if (!latestBySymbol.has(sym)) {
      latestBySymbol.set(sym, snap);
    } else if (!previousBySymbol.has(sym)) {
      previousBySymbol.set(sym, snap);
    }
  }

  const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  let filedCount = 0;

  for (const agent of runningHouseAgents) {
    const binding = await repo.getPublicBinding(agent.id);
    if (!binding || binding.registrationStatus !== "REGISTERED") continue;

    const recentExps = await db
      .select()
      .from(harmonicExpectations)
      .where(
        and(
          eq(harmonicExpectations.agentId, agent.id),
          gte(harmonicExpectations.createdAt, dayStart),
        ),
      );
    if (recentExps.length >= HARMONIC_DAILY_QUOTA_PER_AGENT) continue;

    const openCount = recentExps.filter((e) => e.status === "FILED" || e.status === "SEALED").length;
    if (openCount >= HARMONIC_MAX_OPEN_PER_AGENT) continue;

    for (const symbol of targetAssets) {
      const snap = latestBySymbol.get(symbol);
      if (!snap) continue;

      const fresh = isEligibleFilingWindow({
        now,
        snapshotUpdatedAt: snap.observedAt,
      });
      if (!fresh.eligible) continue;

      // Prevent duplicate unmatured submission for same agent + subject + horizon
      const hasActiveForSymbol = recentExps.some((e) => {
        if (e.underlying !== symbol || e.horizon !== horizon) return false;
        const matureAt = computeHorizonMaturity(e.createdAt, horizon);
        return matureAt.getTime() > now.getTime();
      });
      if (hasActiveForSymbol) continue;

      const prevSnap = previousBySymbol.get(symbol);
      const latestBid = Number(snap.underlyingBidUsd ?? 0);
      const prevBid = Number(prevSnap?.underlyingBidUsd ?? latestBid);
      const direction: HarmonicDirection =
        latestBid >= prevBid ? "up" : "down";

      const decisionId = `auto-${agent.id.slice(0, 8)}-${symbol}-${horizon}-${now.toISOString().slice(0, 13)}`;
      await service.filePreActionExpectation({
        agentId: agent.id,
        decisionId,
        underlying: symbol,
        strategy: agent.templateId,
        action: "HOUSE_CONTINUOUS_FILING",
        direction,
        horizon,
        expectedCondition: `${agent.templateId} ${direction} (${horizon}) on ${symbol}`,
        recipeHash: agent.recipeHash,
        strategyMandateHash: hashCanonical(agent.recipe),
        riskMandateHash: hashCanonical({ allowNakedShortOptions: false }),
        economicMandateHash: hashCanonical({ allowTradingCapitalForServices: false }),
        runtimeVersion: "optra.runtime.v3",
      });
      filedCount += 1;
    }
  }

  return {
    ok: true,
    reconciliation,
    filedCount,
    skippedReason: null,
  };
}
