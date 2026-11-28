import { z } from "zod";
import { getDatabase } from "../../../../lib/db/client";
import {
  NetworkApiError,
  toggleFollowServer,
} from "../../../../lib/network/server-repository";
import {
  networkErrorResponse,
  requireAuthenticatedNetworkSession,
  snapshotResponse,
} from "../../../../lib/network/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const FollowSchema = z.object({
  targetType: z.enum(["AGENT", "BUILDER"]),
  targetId: z.string().min(1),
});

export async function POST(request: Request): Promise<Response> {
  try {
    const session = await requireAuthenticatedNetworkSession(request);
    const parsed = FollowSchema.safeParse(await request.json());
    if (!parsed.success) {
      throw new NetworkApiError("VALIDATION_ERROR", "Invalid follow target.", 400);
    }
    const db = await getDatabase();
    await toggleFollowServer(db, session, parsed.data.targetType, parsed.data.targetId);
    return await snapshotResponse(session);
  } catch (err) {
    return networkErrorResponse(err);
  }
}
