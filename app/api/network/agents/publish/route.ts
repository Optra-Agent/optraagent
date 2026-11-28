import { z } from "zod";
import { getDatabase } from "../../../../../lib/db/client";
import {
  NetworkApiError,
  publishAgentServer,
} from "../../../../../lib/network/server-repository";
import {
  networkErrorResponse,
  requireAuthenticatedNetworkSession,
  snapshotResponse,
} from "../../../../../lib/network/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PublishSchema = z.object({
  candidate: z.object({
    id: z.string().min(1),
    optraAgentId: z.string().min(1),
    displayName: z.string().min(1),
    strategyType: z.enum([
      "PROTECTIVE_PUT",
      "COVERED_CALL",
      "CASH_SECURED_PUT",
      "EARNINGS_STRADDLE",
      "COLLAR",
    ]),
    primaryUnderlying: z.string().min(1),
    allowedUnderlyings: z.array(z.string().min(1)).min(1),
    description: z.string().min(1),
    recipeHash: z.string().min(1),
    strategyMandateHash: z.string().min(1),
    riskMandateHash: z.string().min(1),
    hasValidStrategyMandate: z.boolean(),
    hasValidRiskMandate: z.boolean(),
    noNakedShort: z.boolean(),
    paperExecutions: z.number().int().nonnegative(),
    sourceLabel: z.string().min(1),
  }),
  displayName: z.string().min(3).max(120),
  description: z.string().min(10).max(2000),
  disclosure: z.string().min(5).max(1000),
  publicFields: z.object({
    showPerformance: z.boolean(),
    showRiskMandate: z.boolean(),
    showEconomics: z.boolean(),
    showVerification: z.boolean(),
    showActivity: z.boolean(),
  }),
  maxPerTradeUsd: z.number().positive(),
  dailyLossCapUsd: z.number().positive(),
  creatorFeePct: z.number().min(0).max(2),
});

export async function POST(request: Request): Promise<Response> {
  try {
    const session = await requireAuthenticatedNetworkSession(request);
    const parsed = PublishSchema.safeParse(await request.json());
    if (!parsed.success) {
      throw new NetworkApiError("VALIDATION_ERROR", "Invalid publication payload.", 400);
    }
    const db = await getDatabase();
    const { agentSlug } = await publishAgentServer(db, session, parsed.data);
    return await snapshotResponse(session, { agentSlug }, 201);
  } catch (err) {
    return networkErrorResponse(err);
  }
}
