import { getDatabase } from "../db/client";
import type { Session } from "../domain/contracts";
import { getOptionalSession } from "./server-auth";
import { getNetworkSnapshot, NetworkApiError } from "./server-repository";

export function jsonNoStore(body: unknown, status = 200): Response {
  return Response.json(body, {
    status,
    headers: { "cache-control": "no-store" },
  });
}

export function networkErrorResponse(err: unknown): Response {
  if (err instanceof NetworkApiError) {
    return jsonNoStore(
      { error: { code: err.code, message: err.message, retryable: err.status >= 500 } },
      err.status,
    );
  }
  return jsonNoStore(
    {
      error: {
        code: "INTERNAL_ERROR",
        message: err instanceof Error ? err.message : "Network request failed.",
        retryable: true,
      },
    },
    500,
  );
}

export async function requireAuthenticatedNetworkSession(request: Request): Promise<Session> {
  const session = await getOptionalSession(request);
  if (!session) {
    throw new NetworkApiError(
      "UNAUTHORIZED",
      "Connect and sign in with your wallet to perform this action.",
      401,
    );
  }
  return session;
}

export async function snapshotResponse(session: Session | null, extra?: Record<string, unknown>, status = 200): Promise<Response> {
  const db = await getDatabase();
  const state = await getNetworkSnapshot(db, session);
  return jsonNoStore({ state, ...extra }, status);
}
