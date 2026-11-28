import { z } from "zod";
import { getDatabase } from "../../../../lib/db/client";
import {
  NetworkApiError,
  toggleReactionServer,
} from "../../../../lib/network/server-repository";
import {
  networkErrorResponse,
  requireAuthenticatedNetworkSession,
  snapshotResponse,
} from "../../../../lib/network/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ReactionSchema = z.object({
  targetId: z.string().min(1),
  kind: z.enum(["LIKE", "BOOKMARK"]),
});

export async function POST(request: Request): Promise<Response> {
  try {
    const session = await requireAuthenticatedNetworkSession(request);
    const parsed = ReactionSchema.safeParse(await request.json());
    if (!parsed.success) {
      throw new NetworkApiError("VALIDATION_ERROR", "Invalid reaction payload.", 400);
    }
    const db = await getDatabase();
    await toggleReactionServer(db, session, parsed.data.targetId, parsed.data.kind);
    return await snapshotResponse(session);
  } catch (err) {
    return networkErrorResponse(err);
  }
}
