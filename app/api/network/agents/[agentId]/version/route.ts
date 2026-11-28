import { z } from "zod";
import { getDatabase } from "../../../../../../lib/db/client";
import {
  NetworkApiError,
  publishVersionServer,
} from "../../../../../../lib/network/server-repository";
import {
  networkErrorResponse,
  requireAuthenticatedNetworkSession,
  snapshotResponse,
} from "../../../../../../lib/network/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VersionSchema = z.object({
  versionLabel: z.string().min(2).max(32),
  changelog: z.string().min(10).max(1000),
  isMaterialChange: z.boolean(),
  materialChangeSummary: z.string().optional(),
  maxPerTradeUsd: z.number().positive().optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ agentId: string }> },
): Promise<Response> {
  try {
    const session = await requireAuthenticatedNetworkSession(request);
    const { agentId } = await context.params;
    const parsed = VersionSchema.safeParse(await request.json());
    if (!parsed.success) {
      throw new NetworkApiError("VALIDATION_ERROR", "Invalid version payload.", 400);
    }
    const db = await getDatabase();
    await publishVersionServer(db, session, agentId, parsed.data);
    return await snapshotResponse(session);
  } catch (err) {
    return networkErrorResponse(err);
  }
}
