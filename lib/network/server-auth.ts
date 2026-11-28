import { createWalletAuthService } from "../auth/service";
import { DrizzleAuthRepository } from "../auth/drizzle-repository";
import { getDatabase } from "../db/client";
import type { Session } from "../domain/contracts";

const COOKIE_NAME = "optra_session";

export function readSessionCookie(request: Request): string | undefined {
  const cookieHeader = request.headers.get("cookie");
  if (!cookieHeader) return undefined;
  for (const item of cookieHeader.split(";")) {
    const separator = item.indexOf("=");
    if (separator < 0 || item.slice(0, separator).trim() !== COOKIE_NAME) continue;
    const value = item.slice(separator + 1).trim();
    return value || undefined;
  }
  return undefined;
}

export async function getOptionalSession(request: Request): Promise<Session | null> {
  const token = readSessionCookie(request);
  if (!token) return null;
  const appOrigin =
    process.env.APP_BASE_URL ??
    (process.env.NODE_ENV === "production" ? "https://optraagent.cc" : "http://localhost:3105");
  const db = await getDatabase();
  const repo = new DrizzleAuthRepository(db);
  const service = createWalletAuthService(repo, { appOrigin });
  return service.readSession(token);
}
