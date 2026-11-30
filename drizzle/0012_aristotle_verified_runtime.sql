CREATE TABLE "aristotle_decision_envelopes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"decision_id" varchar(256) NOT NULL,
	"agent_id" uuid NOT NULL,
	"agent_version" varchar(64) NOT NULL,
	"runtime_version" varchar(64) NOT NULL,
	"recipe_hash" varchar(71) NOT NULL,
	"strategy_mandate_hash" varchar(71) NOT NULL,
	"risk_mandate_hash" varchar(71) NOT NULL,
	"economic_mandate_hash" varchar(71) NOT NULL,
	"applicable_proof_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"verification_mode" varchar(16) NOT NULL,
	"verification_decision" varchar(24) NOT NULL,
	"x402_payment_id" varchar(128),
	"x402_tx_hash" varchar(128),
	"harmonic_agent_id" varchar(128),
	"harmonic_filing_id" varchar(128),
	"callput_order_id" varchar(128),
	"execution_result" varchar(32),
	"outcome_grade" varchar(32),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "aristotle_policy_configs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"scope_key" varchar(64) NOT NULL,
	"agent_id" uuid,
	"mode" varchar(16) DEFAULT 'ADVISORY' NOT NULL,
	"required_property_ids" jsonb DEFAULT '["P1","P2","P3","P4","P5"]'::jsonb NOT NULL,
	"allow_unresolved" boolean DEFAULT false NOT NULL,
	"allow_stale" boolean DEFAULT false NOT NULL,
	"block_activation_on_refuted" boolean DEFAULT true NOT NULL,
	"block_activation_on_error" boolean DEFAULT true NOT NULL,
	"require_runtime_hash_match" boolean DEFAULT true NOT NULL,
	"pause_verification_gated_activation" boolean DEFAULT false NOT NULL,
	"disable_new_aristotle_runs" boolean DEFAULT false NOT NULL,
	"allow_existing_current_proofs" boolean DEFAULT true NOT NULL,
	"updated_by" varchar(128),
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "aristotle_proof_artifacts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"verification_provider" varchar(32) DEFAULT 'HARMONIC_ARISTOTLE' NOT NULL,
	"verifier" varchar(32) DEFAULT 'ARISTOTLE' NOT NULL,
	"manifest_id" uuid NOT NULL,
	"proof_context_hash" varchar(71) NOT NULL,
	"manifest_record_hash" varchar(71) NOT NULL,
	"agent_id" uuid,
	"agent_version" varchar(64),
	"runtime_version" varchar(64) NOT NULL,
	"kernel_set_version" varchar(64) NOT NULL,
	"executable_artifact_sha256" varchar(71),
	"resolved_status" varchar(24) NOT NULL,
	"lifecycle_status" varchar(16) DEFAULT 'CURRENT' NOT NULL,
	"properties" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"provider_project_id" varchar(128),
	"provider_run_id" varchar(128),
	"provider_url" text,
	"requested_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone,
	"stale_at" timestamp with time zone,
	"stale_reason" text
);
--> statement-breakpoint
CREATE TABLE "aristotle_verification_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_verification_id" varchar(128) NOT NULL,
	"manifest_id" uuid NOT NULL,
	"proof_context_hash" varchar(71) NOT NULL,
	"agent_id" uuid,
	"state" varchar(32) DEFAULT 'MANIFEST_CREATED' NOT NULL,
	"provider_project_id" varchar(128),
	"provider_run_id" varchar(128),
	"provider_url" text,
	"attempt_count" integer DEFAULT 0 NOT NULL,
	"max_attempts" integer DEFAULT 5 NOT NULL,
	"next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL,
	"locked_at" timestamp with time zone,
	"locked_by" varchar(128),
	"last_error" text,
	"is_refutation_fixture" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "aristotle_verification_manifests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"agent_id" uuid,
	"agent_version" varchar(64),
	"runtime_version" varchar(64) NOT NULL,
	"kernel_set_version" varchar(64) NOT NULL,
	"proof_context_hash" varchar(71) NOT NULL,
	"manifest_record_hash" varchar(71) NOT NULL,
	"manifest_payload" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "aristotle_decision_envelopes" ADD CONSTRAINT "aristotle_decision_envelopes_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aristotle_policy_configs" ADD CONSTRAINT "aristotle_policy_configs_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aristotle_proof_artifacts" ADD CONSTRAINT "aristotle_proof_artifacts_manifest_id_aristotle_verification_manifests_id_fk" FOREIGN KEY ("manifest_id") REFERENCES "public"."aristotle_verification_manifests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aristotle_proof_artifacts" ADD CONSTRAINT "aristotle_proof_artifacts_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aristotle_verification_jobs" ADD CONSTRAINT "aristotle_verification_jobs_manifest_id_aristotle_verification_manifests_id_fk" FOREIGN KEY ("manifest_id") REFERENCES "public"."aristotle_verification_manifests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aristotle_verification_jobs" ADD CONSTRAINT "aristotle_verification_jobs_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aristotle_verification_manifests" ADD CONSTRAINT "aristotle_verification_manifests_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "aristotle_envelopes_decision_idx" ON "aristotle_decision_envelopes" USING btree ("decision_id");--> statement-breakpoint
CREATE INDEX "aristotle_envelopes_agent_idx" ON "aristotle_decision_envelopes" USING btree ("agent_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "aristotle_policy_scope_idx" ON "aristotle_policy_configs" USING btree ("scope_key");--> statement-breakpoint
CREATE INDEX "aristotle_proofs_context_idx" ON "aristotle_proof_artifacts" USING btree ("proof_context_hash","lifecycle_status");--> statement-breakpoint
CREATE INDEX "aristotle_proofs_agent_idx" ON "aristotle_proof_artifacts" USING btree ("agent_id","requested_at");--> statement-breakpoint
CREATE UNIQUE INDEX "aristotle_jobs_client_id_idx" ON "aristotle_verification_jobs" USING btree ("client_verification_id");--> statement-breakpoint
CREATE INDEX "aristotle_jobs_context_state_idx" ON "aristotle_verification_jobs" USING btree ("proof_context_hash","state");--> statement-breakpoint
CREATE INDEX "aristotle_jobs_next_attempt_idx" ON "aristotle_verification_jobs" USING btree ("state","next_attempt_at");--> statement-breakpoint
CREATE INDEX "aristotle_manifests_context_idx" ON "aristotle_verification_manifests" USING btree ("proof_context_hash");--> statement-breakpoint
CREATE INDEX "aristotle_manifests_agent_idx" ON "aristotle_verification_manifests" USING btree ("agent_id","created_at");