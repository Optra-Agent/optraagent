export type AristotlePropertyStatus = "PROVED" | "REFUTED" | "UNRESOLVED" | "ERROR";
export type ProofLifecycleStatus = "CURRENT" | "STALE";
export type VerificationPolicyMode = "OFF" | "ADVISORY" | "STRICT";

export type VerificationJobState =
  | "MANIFEST_CREATED"
  | "PROJECT_CREATING"
  | "PROJECT_CREATED"
  | "RUN_QUEUED"
  | "RUNNING"
  | "RESULTS_FETCHING"
  | "NORMALIZING"
  | "RESOLVED"
  | "FAILED"
  | "UNKNOWN_SUBMISSION";

export type AristotleTapeEventType =
  | "VERIFICATION_MANIFEST_CREATED"
  | "ARISTOTLE_PROJECT_CREATED"
  | "ARISTOTLE_RUN_SUBMITTED"
  | "ARISTOTLE_RUN_STARTED"
  | "ARISTOTLE_PROPERTY_PROVED"
  | "ARISTOTLE_PROPERTY_REFUTED"
  | "ARISTOTLE_PROPERTY_UNRESOLVED"
  | "ARISTOTLE_RUN_ERROR"
  | "ARISTOTLE_RUN_RESOLVED"
  | "OPTRA_PROOF_CREATED"
  | "OPTRA_PROOF_REUSED"
  | "OPTRA_PROOF_STALE"
  | "RUNTIME_PROOF_MATCH"
  | "RUNTIME_PROOF_MISMATCH"
  | "AGENT_ACTIVATION_VERIFICATION_PASSED"
  | "AGENT_ACTIVATION_VERIFICATION_BLOCKED";

export type KernelFileDigest = {
  kernelId: string;
  kernelName: string;
  language: "RUST" | "C";
  sourcePath: string;
  sourceSha256: string;
  specPath: string;
  specSha256: string;
  semanticVersion: string;
};

export type VerificationPropertySpec = {
  propertyId: string;
  title: string;
  requirement: string;
  severity: "CRITICAL" | "HIGH" | "NORMAL";
  requiredForActivation: boolean;
  kernelId: string;
};

export type DeterministicProofContext = {
  runtimeVersion: string;
  kernelSetVersion: string;
  compilerTarget: string;
  compilerConfigHash: string;
  aristotleTomlSha256: string;
  executableArtifactSha256: string | null;
  kernels: KernelFileDigest[];
  properties: VerificationPropertySpec[];
  assumptions: string[];
  recipeHash: string | null;
  strategyMandateHash: string | null;
  riskMandateHash: string | null;
  economicMandateHash: string | null;
  provider: "HARMONIC_ARISTOTLE";
};

export type VerificationManifest = DeterministicProofContext & {
  id: string;
  agentId?: string;
  agentVersion?: string;
  proofContextHash: string;
  manifestRecordHash: string;
  createdAt: string;
};

export type OptraProofPropertyResult = {
  propertyId: string;
  status: AristotlePropertyStatus;
  assumptions: string[];
  summary?: string;
  counterexample?: {
    summary?: string;
    artifactRef?: string;
  };
  evidenceRefs: string[];
};

export type OptraProofArtifactV2 = {
  id: string;
  verificationProvider: "HARMONIC_ARISTOTLE";
  verifier: "ARISTOTLE";
  verificationManifestId: string;
  verificationManifestHash: string;
  proofContextHash: string;
  agentId?: string;
  agentVersion?: string;
  runtimeVersion: string;
  kernelSetVersion: string;
  resolvedStatus: AristotlePropertyStatus;
  lifecycleStatus: ProofLifecycleStatus;
  properties: OptraProofPropertyResult[];
  providerProjectId?: string;
  providerRunId?: string;
  providerUrl?: string;
  requestedAt: string;
  resolvedAt?: string;
  staleAt?: string;
  staleReason?: string;
};

export type RuntimeAttestation = {
  runtimeVersion: string;
  kernelSetVersion: string;
  attestationMode: "COMPILED_WASM_ATTESTED" | "SOURCE_VERIFIED_FALLBACK";
  compiledArtifactPresent: boolean;
  executableArtifactSha256: string | null;
  sourceBundleSha256: string;
  proofContextHash: string;
  matchedProofId: string | null;
  matched: boolean;
  reason: string;
  checkedAt: string;
};

export type DecisionEnvelope = {
  decisionId: string;
  agentId: string;
  agentVersion: string;
  runtimeVersion: string;
  recipeHash: string;
  strategyMandateHash: string;
  riskMandateHash: string;
  economicMandateHash: string;
  applicableProofIds: string[];
  x402PaymentId?: string;
  x402TxHash?: string;
  harmonicAgentId?: string;
  harmonicFilingId?: string;
  createdAt: string;
};

export type CreateVerificationProjectInput = {
  name: string;
  prompt: string;
  projectDir: string;
};

export type VerificationProject = {
  projectId: string;
  webUrl: string;
  initialRun?: VerificationRun;
};

export type VerificationRun = {
  projectId: string;
  runId: string;
  status: string;
  percentComplete?: number | null;
  budgetFailureReason?: string | null;
  outputSummary?: string | null;
  webUrl?: string | null;
};

export type ProviderProperty = {
  declarationId: string;
  name: string;
  status: "PROVED" | "REFUTED" | "IN_PROGRESS" | "UNRESOLVED" | "ERROR";
  rawStatus: string;
  failureReason?: string;
  description?: string | null;
  sourceFile?: string | null;
  sourceLine?: number | null;
  counterexample?: {
    summary?: string | null;
    artifactRef?: string | null;
    evidenceType?: string | null;
  } | null;
  evidenceRefs: string[];
};

export interface FormalVerificationProvider {
  checkConnectivity(): Promise<{ ok: boolean; authenticated: boolean; sdk: string; error?: string }>;
  createProject(input: CreateVerificationProjectInput): Promise<VerificationProject>;
  startRun(input: { projectId: string; prompt: string; projectDir?: string }): Promise<VerificationRun>;
  getRun(projectId: string, runId: string): Promise<{ run: VerificationRun; properties: ProviderProperty[] }>;
  cancelRun(projectId: string, runId: string): Promise<void>;
}
