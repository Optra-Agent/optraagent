import { and, desc, eq, inArray, isNull, lte, ne, or } from "drizzle-orm";
import { getDatabase } from "../db/client";
import {
  aristotleDecisionEnvelopes,
  aristotlePolicyConfigs,
  aristotleProofArtifacts,
  aristotleVerificationJobs,
  aristotleVerificationManifests,
  harmonicTapeEvents,
} from "../../db/schema";
import type {
  AristotlePropertyStatus,
  AristotleTapeEventType,
  DecisionEnvelope,
  OptraProofArtifactV2,
  OptraProofPropertyResult,
  VerificationJobState,
  VerificationManifest,
  VerificationPolicyMode,
} from "./types";

type Db = Awaited<ReturnType<typeof getDatabase>>;

const ACTIVE_JOB_STATES: VerificationJobState[] = [
  "MANIFEST_CREATED",
  "PROJECT_CREATING",
  "PROJECT_CREATED",
  "RUN_QUEUED",
  "RUNNING",
  "RESULTS_FETCHING",
  "NORMALIZING",
];

export type PolicyConfigRecord = {
  scopeKey: string;
  agentId: string | null;
  mode: VerificationPolicyMode;
  requiredPropertyIds: string[];
  allowUnresolved: boolean;
  allowStale: boolean;
  blockActivationOnRefuted: boolean;
  blockActivationOnError: boolean;
  requireRuntimeHashMatch: boolean;
  pauseVerificationGatedActivation: boolean;
  disableNewAristotleRuns: boolean;
  allowExistingCurrentProofs: boolean;
  updatedBy: string | null;
  updatedAt: string;
};

export const DEFAULT_GLOBAL_POLICY: Omit<PolicyConfigRecord, "updatedAt"> = {
  scopeKey: "global",
  agentId: null,
  mode: "ADVISORY",
  requiredPropertyIds: ["P1", "P2", "P3", "P4", "P5"],
  allowUnresolved: false,
  allowStale: false,
  blockActivationOnRefuted: true,
  blockActivationOnError: true,
  requireRuntimeHashMatch: true,
  pauseVerificationGatedActivation: false,
  disableNewAristotleRuns: false,
  allowExistingCurrentProofs: true,
  updatedBy: null,
};

export class AristotleRepository {
  constructor(private readonly db?: Db) {}

  private async conn(): Promise<Db> {
    return this.db ?? (await getDatabase());
  }

  async saveManifest(manifest: VerificationManifest) {
    const db = await this.conn();
    const [row] = await db
      .insert(aristotleVerificationManifests)
      .values({
        id: manifest.id.startsWith("manifest-") ? undefined : manifest.id,
        agentId: manifest.agentId ?? null,
        agentVersion: manifest.agentVersion ?? null,
        runtimeVersion: manifest.runtimeVersion,
        kernelSetVersion: manifest.kernelSetVersion,
        proofContextHash: manifest.proofContextHash,
        manifestRecordHash: manifest.manifestRecordHash,
        manifestPayload: manifest as unknown as Record<string, unknown>,
      })
      .returning();
    return row;
  }

  async findCurrentProofByContextHash(proofContextHash: string, agentId?: string | null): Promise<OptraProofArtifactV2 | null> {
    const db = await this.conn();
    const conditions = [
      eq(aristotleProofArtifacts.proofContextHash, proofContextHash),
      eq(aristotleProofArtifacts.lifecycleStatus, "CURRENT"),
    ];
    if (agentId) {
      conditions.push(eq(aristotleProofArtifacts.agentId, agentId));
    }
    const [row] = await db
      .select()
      .from(aristotleProofArtifacts)
      .where(and(...conditions))
      .orderBy(desc(aristotleProofArtifacts.requestedAt))
      .limit(1);
    return row ? this.mapProofRow(row) : null;
  }

  async findLatestProofForAgent(agentId: string): Promise<OptraProofArtifactV2 | null> {
    const db = await this.conn();
    const [row] = await db
      .select()
      .from(aristotleProofArtifacts)
      .where(eq(aristotleProofArtifacts.agentId, agentId))
      .orderBy(desc(aristotleProofArtifacts.requestedAt))
      .limit(1);
    return row ? this.mapProofRow(row) : null;
  }

  async listProofs(agentId?: string | null, limit: number = 20): Promise<OptraProofArtifactV2[]> {
    const db = await this.conn();
    const rows = agentId
      ? await db
          .select()
          .from(aristotleProofArtifacts)
          .where(eq(aristotleProofArtifacts.agentId, agentId))
          .orderBy(desc(aristotleProofArtifacts.requestedAt))
          .limit(limit)
      : await db
          .select()
          .from(aristotleProofArtifacts)
          .orderBy(desc(aristotleProofArtifacts.requestedAt))
          .limit(limit);
    return rows.map((r) => this.mapProofRow(r));
  }

  async createProofArtifact(input: {
    manifestId: string;
    proofContextHash: string;
    manifestRecordHash: string;
    agentId?: string | null;
    agentVersion?: string | null;
    runtimeVersion: string;
    kernelSetVersion: string;
    executableArtifactSha256?: string | null;
    resolvedStatus: AristotlePropertyStatus;
    lifecycleStatus?: "CURRENT" | "STALE";
    properties: OptraProofPropertyResult[];
    providerProjectId?: string | null;
    providerRunId?: string | null;
    providerUrl?: string | null;
    resolvedAt?: Date;
  }): Promise<OptraProofArtifactV2> {
    const db = await this.conn();
    const [row] = await db
      .insert(aristotleProofArtifacts)
      .values({
        verificationProvider: "HARMONIC_ARISTOTLE",
        verifier: "ARISTOTLE",
        manifestId: input.manifestId,
        proofContextHash: input.proofContextHash,
        manifestRecordHash: input.manifestRecordHash,
        agentId: input.agentId ?? null,
        agentVersion: input.agentVersion ?? null,
        runtimeVersion: input.runtimeVersion,
        kernelSetVersion: input.kernelSetVersion,
        executableArtifactSha256: input.executableArtifactSha256 ?? null,
        resolvedStatus: input.resolvedStatus,
        lifecycleStatus: input.lifecycleStatus ?? "CURRENT",
        properties: input.properties,
        providerProjectId: input.providerProjectId ?? null,
        providerRunId: input.providerRunId ?? null,
        providerUrl: input.providerUrl ?? null,
        resolvedAt: input.resolvedAt ?? new Date(),
      })
      .returning();
    return this.mapProofRow(row);
  }

  async markProofsStaleForMismatch(currentContextHash: string, reason: string, agentId?: string | null) {
    const db = await this.conn();
    const conditions = [
      eq(aristotleProofArtifacts.lifecycleStatus, "CURRENT"),
      ne(aristotleProofArtifacts.proofContextHash, currentContextHash),
    ];
    if (agentId) {
      conditions.push(eq(aristotleProofArtifacts.agentId, agentId));
    }
    return db
      .update(aristotleProofArtifacts)
      .set({
        lifecycleStatus: "STALE",
        staleAt: new Date(),
        staleReason: reason,
      })
      .where(and(...conditions))
      .returning();
  }

  async findJobByClientId(clientVerificationId: string) {
    const db = await this.conn();
    const [row] = await db
      .select()
      .from(aristotleVerificationJobs)
      .where(eq(aristotleVerificationJobs.clientVerificationId, clientVerificationId))
      .limit(1);
    return row ?? null;
  }

  async findActiveJobByContextHash(proofContextHash: string) {
    const db = await this.conn();
    const [row] = await db
      .select()
      .from(aristotleVerificationJobs)
      .where(
        and(
          eq(aristotleVerificationJobs.proofContextHash, proofContextHash),
          inArray(aristotleVerificationJobs.state, ACTIVE_JOB_STATES),
        ),
      )
      .orderBy(desc(aristotleVerificationJobs.createdAt))
      .limit(1);
    return row ?? null;
  }

  async createJob(input: {
    clientVerificationId: string;
    manifestId: string;
    proofContextHash: string;
    agentId?: string | null;
    isRefutationFixture?: boolean;
    maxAttempts?: number;
  }) {
    const db = await this.conn();
    const [row] = await db
      .insert(aristotleVerificationJobs)
      .values({
        clientVerificationId: input.clientVerificationId,
        manifestId: input.manifestId,
        proofContextHash: input.proofContextHash,
        agentId: input.agentId ?? null,
        state: "MANIFEST_CREATED",
        isRefutationFixture: input.isRefutationFixture ?? false,
        maxAttempts: input.maxAttempts ?? 5,
      })
      .returning();
    return row;
  }

  async listJobs(limit: number = 25) {
    const db = await this.conn();
    return db
      .select()
      .from(aristotleVerificationJobs)
      .orderBy(desc(aristotleVerificationJobs.createdAt))
      .limit(limit);
  }

  async claimNextJob(workerId: string, lockTtlMs: number = 120_000) {
    const db = await this.conn();
    const now = new Date();
    const staleLockCutoff = new Date(now.getTime() - lockTtlMs);
    const [candidate] = await db
      .select()
      .from(aristotleVerificationJobs)
      .where(
        and(
          inArray(aristotleVerificationJobs.state, ACTIVE_JOB_STATES),
          lte(aristotleVerificationJobs.nextAttemptAt, now),
          or(
            isNull(aristotleVerificationJobs.lockedAt),
            lte(aristotleVerificationJobs.lockedAt, staleLockCutoff),
          ),
        ),
      )
      .orderBy(aristotleVerificationJobs.nextAttemptAt)
      .limit(1);

    if (!candidate) return null;

    const [claimed] = await db
      .update(aristotleVerificationJobs)
      .set({
        lockedAt: now,
        lockedBy: workerId,
        updatedAt: now,
      })
      .where(eq(aristotleVerificationJobs.id, candidate.id))
      .returning();
    return claimed ?? null;
  }

  async updateJob(
    jobId: string,
    patch: Partial<{
      state: VerificationJobState;
      providerProjectId: string | null;
      providerRunId: string | null;
      providerUrl: string | null;
      attemptCount: number;
      nextAttemptAt: Date;
      lockedAt: Date | null;
      lockedBy: string | null;
      lastError: string | null;
      resolvedAt: Date | null;
    }>,
  ) {
    const db = await this.conn();
    const [row] = await db
      .update(aristotleVerificationJobs)
      .set({
        ...patch,
        updatedAt: new Date(),
      })
      .where(eq(aristotleVerificationJobs.id, jobId))
      .returning();
    return row;
  }

  async getManifestById(manifestId: string): Promise<VerificationManifest | null> {
    const db = await this.conn();
    const [row] = await db
      .select()
      .from(aristotleVerificationManifests)
      .where(eq(aristotleVerificationManifests.id, manifestId))
      .limit(1);
    if (!row) return null;
    return row.manifestPayload as unknown as VerificationManifest;
  }

  async getPolicyConfig(agentId?: string | null): Promise<PolicyConfigRecord> {
    const db = await this.conn();
    if (agentId) {
      const [agentRow] = await db
        .select()
        .from(aristotlePolicyConfigs)
        .where(eq(aristotlePolicyConfigs.scopeKey, `agent:${agentId}`))
        .limit(1);
      if (agentRow) return this.mapPolicyRow(agentRow);
    }
    const [globalRow] = await db
      .select()
      .from(aristotlePolicyConfigs)
      .where(eq(aristotlePolicyConfigs.scopeKey, "global"))
      .limit(1);
    if (globalRow) return this.mapPolicyRow(globalRow);
    return {
      ...DEFAULT_GLOBAL_POLICY,
      updatedAt: new Date(0).toISOString(),
    };
  }

  async upsertPolicyConfig(input: Partial<PolicyConfigRecord> & { scopeKey: string; agentId?: string | null }) {
    const db = await this.conn();
    const existing = await this.getPolicyConfig(input.agentId);
    const values = {
      scopeKey: input.scopeKey,
      agentId: input.agentId ?? null,
      mode: input.mode ?? existing.mode,
      requiredPropertyIds: input.requiredPropertyIds ?? existing.requiredPropertyIds,
      allowUnresolved: input.allowUnresolved ?? existing.allowUnresolved,
      allowStale: input.allowStale ?? existing.allowStale,
      blockActivationOnRefuted: input.blockActivationOnRefuted ?? existing.blockActivationOnRefuted,
      blockActivationOnError: input.blockActivationOnError ?? existing.blockActivationOnError,
      requireRuntimeHashMatch: input.requireRuntimeHashMatch ?? existing.requireRuntimeHashMatch,
      pauseVerificationGatedActivation:
        input.pauseVerificationGatedActivation ?? existing.pauseVerificationGatedActivation,
      disableNewAristotleRuns: input.disableNewAristotleRuns ?? existing.disableNewAristotleRuns,
      allowExistingCurrentProofs: input.allowExistingCurrentProofs ?? existing.allowExistingCurrentProofs,
      updatedBy: input.updatedBy ?? null,
      updatedAt: new Date(),
    };
    const [row] = await db
      .insert(aristotlePolicyConfigs)
      .values(values)
      .onConflictDoUpdate({
        target: aristotlePolicyConfigs.scopeKey,
        set: values,
      })
      .returning();
    return this.mapPolicyRow(row);
  }

  async saveDecisionEnvelope(
    envelope: DecisionEnvelope & {
      verificationMode: VerificationPolicyMode;
      verificationDecision: string;
      callputOrderId?: string;
      executionResult?: string;
      outcomeGrade?: string;
    },
  ) {
    const db = await this.conn();
    const [row] = await db
      .insert(aristotleDecisionEnvelopes)
      .values({
        decisionId: envelope.decisionId,
        agentId: envelope.agentId,
        agentVersion: envelope.agentVersion,
        runtimeVersion: envelope.runtimeVersion,
        recipeHash: envelope.recipeHash,
        strategyMandateHash: envelope.strategyMandateHash,
        riskMandateHash: envelope.riskMandateHash,
        economicMandateHash: envelope.economicMandateHash,
        applicableProofIds: envelope.applicableProofIds,
        verificationMode: envelope.verificationMode,
        verificationDecision: envelope.verificationDecision,
        x402PaymentId: envelope.x402PaymentId ?? null,
        x402TxHash: envelope.x402TxHash ?? null,
        harmonicAgentId: envelope.harmonicAgentId ?? null,
        harmonicFilingId: envelope.harmonicFilingId ?? null,
        callputOrderId: envelope.callputOrderId ?? null,
        executionResult: envelope.executionResult ?? null,
        outcomeGrade: envelope.outcomeGrade ?? null,
      })
      .onConflictDoUpdate({
        target: aristotleDecisionEnvelopes.decisionId,
        set: {
          applicableProofIds: envelope.applicableProofIds,
          verificationMode: envelope.verificationMode,
          verificationDecision: envelope.verificationDecision,
          x402PaymentId: envelope.x402PaymentId ?? null,
          x402TxHash: envelope.x402TxHash ?? null,
          harmonicAgentId: envelope.harmonicAgentId ?? null,
          harmonicFilingId: envelope.harmonicFilingId ?? null,
          callputOrderId: envelope.callputOrderId ?? null,
          executionResult: envelope.executionResult ?? null,
          outcomeGrade: envelope.outcomeGrade ?? null,
        },
      })
      .returning();
    return row;
  }

  async listDecisionEnvelopes(agentId: string, limit: number = 25) {
    const db = await this.conn();
    return db
      .select()
      .from(aristotleDecisionEnvelopes)
      .where(eq(aristotleDecisionEnvelopes.agentId, agentId))
      .orderBy(desc(aristotleDecisionEnvelopes.createdAt))
      .limit(limit);
  }

  async appendTapeEvent(input: {
    decisionId: string;
    agentId: string;
    eventType: AristotleTapeEventType;
    status: string;
    reason: string;
    recipeHash?: string | null;
    strategyMandateHash?: string | null;
    riskMandateHash?: string | null;
    economicMandateHash?: string | null;
    kernelHash?: string | null;
    externalUrl?: string | null;
    metadata?: Record<string, unknown>;
  }) {
    const db = await this.conn();
    const [row] = await db
      .insert(harmonicTapeEvents)
      .values({
        decisionId: input.decisionId,
        agentId: input.agentId,
        eventType: input.eventType,
        recipeHash: input.recipeHash ?? null,
        strategyMandateHash: input.strategyMandateHash ?? null,
        riskMandateHash: input.riskMandateHash ?? null,
        economicMandateHash: input.economicMandateHash ?? null,
        kernelHash: input.kernelHash ?? null,
        harmonicReference: null,
        status: input.status,
        externalUrl: input.externalUrl ?? null,
        reason: input.reason,
        metadata: input.metadata ?? {},
      })
      .returning();
    return row;
  }

  private mapProofRow(row: typeof aristotleProofArtifacts.$inferSelect): OptraProofArtifactV2 {
    return {
      id: row.id,
      verificationProvider: "HARMONIC_ARISTOTLE",
      verifier: "ARISTOTLE",
      verificationManifestId: row.manifestId,
      verificationManifestHash: row.manifestRecordHash,
      proofContextHash: row.proofContextHash,
      agentId: row.agentId ?? undefined,
      agentVersion: row.agentVersion ?? undefined,
      runtimeVersion: row.runtimeVersion,
      kernelSetVersion: row.kernelSetVersion,
      resolvedStatus: row.resolvedStatus as AristotlePropertyStatus,
      lifecycleStatus: row.lifecycleStatus as "CURRENT" | "STALE",
      properties: row.properties,
      providerProjectId: row.providerProjectId ?? undefined,
      providerRunId: row.providerRunId ?? undefined,
      providerUrl: row.providerUrl ?? undefined,
      requestedAt: row.requestedAt.toISOString(),
      resolvedAt: row.resolvedAt?.toISOString(),
      staleAt: row.staleAt?.toISOString(),
      staleReason: row.staleReason ?? undefined,
    };
  }

  private mapPolicyRow(row: typeof aristotlePolicyConfigs.$inferSelect): PolicyConfigRecord {
    return {
      scopeKey: row.scopeKey,
      agentId: row.agentId,
      mode: row.mode as VerificationPolicyMode,
      requiredPropertyIds: row.requiredPropertyIds,
      allowUnresolved: row.allowUnresolved,
      allowStale: row.allowStale,
      blockActivationOnRefuted: row.blockActivationOnRefuted,
      blockActivationOnError: row.blockActivationOnError,
      requireRuntimeHashMatch: row.requireRuntimeHashMatch,
      pauseVerificationGatedActivation: row.pauseVerificationGatedActivation,
      disableNewAristotleRuns: row.disableNewAristotleRuns,
      allowExistingCurrentProofs: row.allowExistingCurrentProofs,
      updatedBy: row.updatedBy,
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}
