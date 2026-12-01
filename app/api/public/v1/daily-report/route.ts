import { NextResponse } from "next/server";
import { count, eq, gte } from "drizzle-orm";
import { getDatabase } from "@/lib/db/client";
import {
  agents,
  backtestRuns,
  harmonicExpectations,
  optraGrades,
  paperDecisions,
  paperPositions,
} from "@/db/schema";
import { AristotleRepository } from "@/lib/aristotle/repository";
import { verifyRuntimeAttestation } from "@/lib/aristotle/attestation";
import { HARMONIC_RANKING_THRESHOLD, HARMONIC_SUPPORTED_ASSETS } from "@/lib/harmonic/grading-pipeline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const db = await getDatabase();
  const since = new Date(Date.now() - 24 * 3600 * 1000);
  const aRepo = new AristotleRepository(db);

  const [
    houseAgents,
    [dec24h],
    [decTotal],
    [bt24h],
    [btTotal],
    [posOpen],
    [posTotal],
    [exp24h],
    [expTotal],
    [grades24h],
    [gradesTotal],
    aristotleProofs,
    attestation,
  ] = await Promise.all([
    db.select({ id: agents.id, name: agents.name, houseKey: agents.houseKey, status: agents.status }).from(agents).where(eq(agents.kind, "house")),
    db.select({ c: count() }).from(paperDecisions).where(gte(paperDecisions.createdAt, since)),
    db.select({ c: count() }).from(paperDecisions),
    db.select({ c: count() }).from(backtestRuns).where(gte(backtestRuns.createdAt, since)),
    db.select({ c: count() }).from(backtestRuns),
    db.select({ c: count() }).from(paperPositions).where(eq(paperPositions.status, "open")),
    db.select({ c: count() }).from(paperPositions),
    db.select({ c: count() }).from(harmonicExpectations).where(gte(harmonicExpectations.createdAt, since)),
    db.select({ c: count() }).from(harmonicExpectations),
    db.select({ c: count() }).from(optraGrades).where(gte(optraGrades.gradedAt, since)),
    db.select({ c: count() }).from(optraGrades),
    aRepo.listProofs(null, 5),
    verifyRuntimeAttestation(aRepo, {}),
  ]);

  return NextResponse.json(
    {
      generatedAt: new Date().toISOString(),
      window: "24h",
      activeHouseAgents: houseAgents.filter((a) => a.status === "running"),
      supportedAssets: HARMONIC_SUPPORTED_ASSETS,
      activity24h: {
        paperDecisions: Number(dec24h?.c ?? 0),
        backtests: Number(bt24h?.c ?? 0),
        harmonicFilings: Number(exp24h?.c ?? 0),
        harmonicGrades: Number(grades24h?.c ?? 0),
      },
      cumulativeTotals: {
        paperDecisions: Number(decTotal?.c ?? 0),
        backtests: Number(btTotal?.c ?? 0),
        openPaperPositions: Number(posOpen?.c ?? 0),
        totalPaperPositions: Number(posTotal?.c ?? 0),
        harmonicFilings: Number(expTotal?.c ?? 0),
        harmonicGrades: Number(gradesTotal?.c ?? 0),
        harmonicRankingThreshold: HARMONIC_RANKING_THRESHOLD,
      },
      aristotle: {
        currentProofs: aristotleProofs.filter((p) => p.lifecycleStatus === "CURRENT"),
        attestation,
      },
      officialLinks: {
        production: "https://optraagent.cc",
        aristotleProof: "https://aristotle.harmonic.fun/projects/fd069caf-288b-4904-8a23-1bbbcf2f4f94",
        aristotleRefutation: "https://aristotle.harmonic.fun/projects/9d88ef91-17bb-46c2-9aa6-c0e854be2ab5",
        harmonicOptraX402: "https://harmonicagent.solutions/api/registry/agents/ag-57251fc24d",
        harmonicEarningsStraddle: "https://harmonicagent.solutions/api/registry/agents/ag-d005c96f05",
      },
    },
    { headers: { "cache-control": "no-store" } },
  );
}
