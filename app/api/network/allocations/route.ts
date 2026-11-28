import { z } from "zod";
import { getDatabase } from "../../../../lib/db/client";
import {
  createAllocationServer,
  NetworkApiError,
} from "../../../../lib/network/server-repository";
import {
  networkErrorResponse,
  requireAuthenticatedNetworkSession,
  snapshotResponse,
} from "../../../../lib/network/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const AllocationSchema = z.object({
  agentId: z.string().min(1),
  maxAllocatedCapitalUsd: z.number().min(50),
  maxPerTradeCapitalUsd: z.number().positive(),
  maxOpenPositions: z.number().int().min(1).max(10),
  maxDailyLossUsd: z.number().positive(),
  allowedUnderlyings: z.array(z.string().min(1)).min(1),
  autoFollowVersionPolicy: z.enum(["PIN_VERSION", "REQUIRE_APPROVAL", "AUTO_NON_MATERIAL_ONLY"]),
});

export async function POST(request: Request): Promise<Response> {
  try {
    const session = await requireAuthenticatedNetworkSession(request);
    const parsed = AllocationSchema.safeParse(await request.json());
    if (!parsed.success) {
      throw new NetworkApiError("VALIDATION_ERROR", "Invalid allocation mandate.", 400);
    }
    const db = await getDatabase();
    const { allocationId } = await createAllocationServer(db, session, parsed.data);
    return await snapshotResponse(session, { allocationId }, 201);
  } catch (err) {
    return networkErrorResponse(err);
  }
}
