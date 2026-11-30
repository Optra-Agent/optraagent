import { NextResponse } from "next/server";
import { getDatabase } from "../../../../lib/db/client";
import { runContinuousHarmonicCycle } from "../../../../lib/harmonic/grading-pipeline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET?.trim();
  const authHeader = req.headers.get("authorization") ?? "";
  if (secret && authHeader !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = await getDatabase();
  const summary = await runContinuousHarmonicCycle(db);
  return NextResponse.json(summary, { headers: { "cache-control": "no-store" } });
}
