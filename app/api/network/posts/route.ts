import { z } from "zod";
import { getDatabase } from "../../../../lib/db/client";
import {
  createPostServer,
  NetworkApiError,
} from "../../../../lib/network/server-repository";
import {
  networkErrorResponse,
  requireAuthenticatedNetworkSession,
  snapshotResponse,
} from "../../../../lib/network/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PostSchema = z.object({
  title: z.string().min(4).max(200),
  body: z.string().min(10).max(4000),
  category: z.enum(["STRATEGY_UPDATE", "COMMENTARY", "RESEARCH_NOTE", "VERSION_NOTE"]),
  networkAgentId: z.string().optional(),
  underlyings: z.array(z.string().min(1)).default(["NVDA"]),
});

export async function POST(request: Request): Promise<Response> {
  try {
    const session = await requireAuthenticatedNetworkSession(request);
    const parsed = PostSchema.safeParse(await request.json());
    if (!parsed.success) {
      throw new NetworkApiError("VALIDATION_ERROR", "Invalid post payload.", 400);
    }
    const db = await getDatabase();
    await createPostServer(db, session, parsed.data);
    return await snapshotResponse(session, undefined, 201);
  } catch (err) {
    return networkErrorResponse(err);
  }
}
