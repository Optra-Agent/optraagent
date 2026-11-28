import { z } from "zod";
import { getDatabase } from "../../../../../../lib/db/client";
import {
  NetworkApiError,
  performAllocationActionServer,
} from "../../../../../../lib/network/server-repository";
import {
  networkErrorResponse,
  requireAuthenticatedNetworkSession,
  snapshotResponse,
} from "../../../../../../lib/network/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("pause") }),
  z.object({ action: z.literal("resume") }),
  z.object({ action: z.literal("revoke") }),
  z.object({ action: z.literal("withdraw") }),
  z.object({ action: z.literal("approve_version") }),
  z.object({
    action: z.literal("simulate_signal"),
    requestedSizeUsd: z.number().positive(),
    underlying: z.string().min(1),
  }),
]);

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    const session = await requireAuthenticatedNetworkSession(request);
    const { id } = await context.params;
    const parsed = ActionSchema.safeParse(await request.json());
    if (!parsed.success) {
      throw new NetworkApiError("VALIDATION_ERROR", "Invalid allocation action.", 400);
    }
    const db = await getDatabase();
    const outcome = await performAllocationActionServer(db, session, id, parsed.data);
    return await snapshotResponse(session, outcome);
  } catch (err) {
    return networkErrorResponse(err);
  }
}
