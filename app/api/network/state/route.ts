import { getOptionalSession } from "../../../../lib/network/server-auth";
import { networkErrorResponse, snapshotResponse } from "../../../../lib/network/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  try {
    const session = await getOptionalSession(request);
    return await snapshotResponse(session);
  } catch (err) {
    return networkErrorResponse(err);
  }
}
