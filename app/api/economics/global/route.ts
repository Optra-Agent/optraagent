import { NextResponse } from "next/server";
import { getDatabase } from "../../../../lib/db/client";
import { DrizzleEconomicRepository } from "../../../../lib/economics/drizzle-repository";
import { AristotleRepository } from "../../../../lib/aristotle/repository";
import { invalidateStaleProofs } from "../../../../lib/aristotle/invalidation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const db = await getDatabase();
  const repo = new DrizzleEconomicRepository(db);
  const aristotleRepo = new AristotleRepository(db);
  const [globalControls, providers, aristotlePolicy] = await Promise.all([
    repo.getGlobalControls(),
    repo.listServiceProviders(),
    aristotleRepo.getPolicyConfig(null),
  ]);
  return Response.json(
    { globalControls, providers, aristotlePolicy },
    { headers: { "cache-control": "no-store" } },
  );
}

export async function POST(req: Request): Promise<Response> {
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const db = await getDatabase();
  const aristotleRepo = new AristotleRepository(db);

  if (body.action === "forceReverification") {
    const res = await invalidateStaleProofs(aristotleRepo, {
      reason: "Global Risk Desk forced reverification",
    });
    return NextResponse.json({ ok: true, ...res });
  }

  const updated = await aristotleRepo.upsertPolicyConfig({
    scopeKey: "global",
    agentId: null,
    mode:
      body.mode === "OFF" || body.mode === "ADVISORY" || body.mode === "STRICT"
        ? body.mode
        : undefined,
    requireRuntimeHashMatch:
      typeof body.requireRuntimeHashMatch === "boolean"
        ? body.requireRuntimeHashMatch
        : undefined,
    pauseVerificationGatedActivation:
      typeof body.pauseVerificationGatedActivation === "boolean"
        ? body.pauseVerificationGatedActivation
        : undefined,
    disableNewAristotleRuns:
      typeof body.disableNewAristotleRuns === "boolean"
        ? body.disableNewAristotleRuns
        : undefined,
    allowExistingCurrentProofs:
      typeof body.allowExistingCurrentProofs === "boolean"
        ? body.allowExistingCurrentProofs
        : undefined,
    updatedBy: typeof body.updatedBy === "string" ? body.updatedBy : "risk-desk",
  });

  return NextResponse.json({ ok: true, aristotlePolicy: updated });
}
