import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { users } from "../../db/schema";
import { createDatabase } from "../../lib/db/client";
import type { Session } from "../../lib/domain/contracts";
import { INITIAL_NETWORK_STATE } from "../../lib/network/seed";
import {
  createAllocationServer,
  getNetworkSnapshot,
  NetworkApiError,
  performAllocationActionServer,
  publishAgentServer,
  publishVersionServer,
  toggleFollowServer,
  updateAgentStatusServer,
} from "../../lib/network/server-repository";

function makeSession(id: string, address: `0x${string}`): Session {
  return {
    user: { id, address },
    expiresAt: new Date(Date.now() + 3600_000).toISOString(),
  };
}

describe("OPTRA Network PostgreSQL/Drizzle Persistence & Wallet Isolation", () => {
  it("applies migrations, persists wallet-owned records, and blocks cross-wallet mutations", async () => {
    const dir = mkdtempSync(join(tmpdir(), "optra-net-db-"));
    const conn = await createDatabase({ dataDir: dir, nodeEnv: "test" });

    try {
      const userAId = "11111111-1111-4111-8111-111111111111";
      const userBId = "22222222-2222-4222-8222-222222222222";
      const addrA = "0x1111111111111111111111111111111111111111" as const;
      const addrB = "0x2222222222222222222222222222222222222222" as const;

      await conn.db.insert(users).values([
        { id: userAId, address: addrA },
        { id: userBId, address: addrB },
      ]);

      const sessionA = makeSession(userAId, addrA);
      const sessionB = makeSession(userBId, addrB);

      // 1. Wallet A publishes an agent
      const candidate = INITIAL_NETWORK_STATE.draftCandidates[0]!;
      const { agentSlug } = await publishAgentServer(conn.db, sessionA, {
        candidate,
        displayName: "HOOD Wallet A Guard",
        description: "Wallet A protected put strategy on HOOD.",
        disclosure: "Paper mode only.",
        publicFields: {
          showPerformance: true,
          showRiskMandate: true,
          showEconomics: true,
          showVerification: true,
          showActivity: true,
        },
        maxPerTradeUsd: 300,
        dailyLossCapUsd: 200,
        creatorFeePct: 0.25,
      });

      const snapA = await getNetworkSnapshot(conn.db, sessionA);
      const publishedAgent = snapA.agents.find((a) => a.slug === agentSlug);
      expect(publishedAgent).toBeDefined();

      // 2. Wallet B CANNOT publish a version or change status on Wallet A's agent
      await expect(
        publishVersionServer(conn.db, sessionB, publishedAgent!.id, {
          versionLabel: "v2.0",
          changelog: "Unauthorized hijack attempt.",
          isMaterialChange: true,
        }),
      ).rejects.toThrowError(NetworkApiError);

      await expect(
        updateAgentStatusServer(conn.db, sessionB, publishedAgent!.id, "ARCHIVED"),
      ).rejects.toThrowError(NetworkApiError);

      // 3. Wallet A CAN publish a version on its own agent
      await publishVersionServer(conn.db, sessionA, publishedAgent!.id, {
        versionLabel: "v1.1",
        changelog: "Tightened volatility filter for HOOD.",
        isMaterialChange: false,
      });

      // 4. Wallet A creates an allocation mandate and follows an agent
      await toggleFollowServer(conn.db, sessionA, "AGENT", publishedAgent!.id);
      const { allocationId } = await createAllocationServer(conn.db, sessionA, {
        agentId: publishedAgent!.id,
        maxAllocatedCapitalUsd: 400,
        maxPerTradeCapitalUsd: 25,
        maxOpenPositions: 2,
        maxDailyLossUsd: 50,
        allowedUnderlyings: ["HOOD"],
        autoFollowVersionPolicy: "REQUIRE_APPROVAL",
      });

      // 5. Wallet B CANNOT pause, revoke, or simulate Wallet A's allocation, nor see it in snapshot
      await expect(
        performAllocationActionServer(conn.db, sessionB, allocationId, { action: "pause" }),
      ).rejects.toThrowError(NetworkApiError);

      const snapB = await getNetworkSnapshot(conn.db, sessionB);
      expect(snapB.allocations.some((a) => a.allocationId === allocationId)).toBe(false);
      expect(snapB.follows.length).toBe(0);

      // 6. Wallet A can execute within risk limit and gets blocked above risk limit
      const filled = await performAllocationActionServer(conn.db, sessionA, allocationId, {
        action: "simulate_signal",
        requestedSizeUsd: 20,
        underlying: "HOOD",
      });
      expect(filled.status).toBe("EXECUTED");

      const blocked = await performAllocationActionServer(conn.db, sessionA, allocationId, {
        action: "simulate_signal",
        requestedSizeUsd: 60,
        underlying: "HOOD",
      });
      expect(blocked.status).toBe("REJECTED");
      expect(blocked.rejectionReason).toContain("Blocked by Personal Risk Limit");
    } finally {
      await conn.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
