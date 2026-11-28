import { z } from "zod";
import { getDatabase } from "../../../../../../lib/db/client";
import {
  NetworkApiError,
  updateAgentStatusServer,
} from "../../../../../../lib/network/server-repository";
import {
  networkErrorResponse,
  requireAuthenticatedNetworkSession,
  snapshotResponse,
} from "../../../../../../lib/network/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const StatusSchema = z.object({
  status: z.enum(["LIVE", "PAUSED", "ARCHIVED"]),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ agentId: string }> },
): Promise<Response> {
  try {
    const session = await requireAuthenticatedNetworkSession(request);
    const { agentId } = await context.params;
    const parsed = StatusSchema.safeParse(await request.json());
    if (!parsed.success) {
      throw new NetworkApiError("VALIDATION_ERROR", "Invalid status payload.", 400);
    }
    const db = await getDatabase();
    await updateAgentStatusServer(db, session, agentId, parsed.data.status);
    return await snapshotResponse(session);
  } catch (err) {
    return networkErrorResponse(err);
  }
}
