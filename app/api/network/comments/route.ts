import { z } from "zod";
import { getDatabase } from "../../../../lib/db/client";
import {
  addCommentServer,
  NetworkApiError,
} from "../../../../lib/network/server-repository";
import {
  networkErrorResponse,
  requireAuthenticatedNetworkSession,
  snapshotResponse,
} from "../../../../lib/network/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CommentSchema = z.object({
  targetId: z.string().min(1),
  body: z.string().min(1).max(1000),
});

export async function POST(request: Request): Promise<Response> {
  try {
    const session = await requireAuthenticatedNetworkSession(request);
    const parsed = CommentSchema.safeParse(await request.json());
    if (!parsed.success) {
      throw new NetworkApiError("VALIDATION_ERROR", "Comment cannot be empty.", 400);
    }
    const db = await getDatabase();
    await addCommentServer(db, session, parsed.data.targetId, parsed.data.body);
    return await snapshotResponse(session, undefined, 201);
  } catch (err) {
    return networkErrorResponse(err);
  }
}
