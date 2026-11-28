CREATE TABLE "network_activities" (
	"id" text PRIMARY KEY NOT NULL,
	"agent_id" text NOT NULL,
	"source_tape_event_id" text NOT NULL,
	"activity_type" varchar(32) NOT NULL,
	"headline" varchar(240) NOT NULL,
	"summary" text NOT NULL,
	"underlying" varchar(16) NOT NULL,
	"strategy_version" varchar(32) NOT NULL,
	"evidence_status" varchar(48) NOT NULL,
	"execution_status" varchar(48) NOT NULL,
	"public_payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"integrity_hash" varchar(80) NOT NULL,
	"linked_evidence_url" text,
	"provenance" varchar(32) DEFAULT 'RUNTIME_PAPER' NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "network_agent_versions" (
	"id" text PRIMARY KEY NOT NULL,
	"network_agent_id" text NOT NULL,
	"version" varchar(32) NOT NULL,
	"recipe_hash" varchar(80) NOT NULL,
	"strategy_mandate_hash" varchar(80) NOT NULL,
	"risk_mandate_hash" varchar(80) NOT NULL,
	"economic_mandate_hash" varchar(80),
	"verification_state" varchar(24) NOT NULL,
	"verifier_label" varchar(32) NOT NULL,
	"runtime_version" varchar(48) NOT NULL,
	"changelog" text NOT NULL,
	"is_material_change" boolean DEFAULT false NOT NULL,
	"material_change_summary" text,
	"max_position_pct" integer DEFAULT 5 NOT NULL,
	"allowed_underlyings" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"provenance" varchar(32) DEFAULT 'RUNTIME_PAPER' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"activated_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "network_agents" (
	"id" text PRIMARY KEY NOT NULL,
	"owner_user_id" uuid,
	"owner_address" varchar(42) NOT NULL,
	"optra_agent_id" text NOT NULL,
	"slug" varchar(120) NOT NULL,
	"display_name" varchar(120) NOT NULL,
	"description" text NOT NULL,
	"disclosure" text NOT NULL,
	"builder_id" text NOT NULL,
	"strategy_type" varchar(32) NOT NULL,
	"primary_underlying" varchar(16) NOT NULL,
	"allowed_underlyings" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"visibility" varchar(16) DEFAULT 'PUBLIC' NOT NULL,
	"status" varchar(16) DEFAULT 'LIVE' NOT NULL,
	"eligibility" varchar(32) DEFAULT 'PUBLIC_EXPERIMENTAL' NOT NULL,
	"current_version_id" text NOT NULL,
	"is_house_agent" boolean DEFAULT false NOT NULL,
	"provenance" varchar(32) DEFAULT 'RUNTIME_PAPER' NOT NULL,
	"public_fields" jsonb NOT NULL,
	"risk_mandate" jsonb NOT NULL,
	"economics" jsonb NOT NULL,
	"reputation_badges" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"harmonic_agent_id" text,
	"harmonic_filing_id" text,
	"mainnet_tx_ref" text,
	"metrics_by_timeframe" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"published_at" timestamp with time zone,
	"archived_at" timestamp with time zone,
	CONSTRAINT "network_agents_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "network_allocations" (
	"allocation_id" text PRIMARY KEY NOT NULL,
	"owner_user_id" uuid,
	"follower_address" varchar(42) NOT NULL,
	"network_agent_id" text NOT NULL,
	"strategy_version_id" text NOT NULL,
	"strategy_version_label" varchar(32) NOT NULL,
	"pending_version_id" text,
	"pending_version_label" varchar(32),
	"max_allocated_capital_usd" integer NOT NULL,
	"used_capital_usd" integer DEFAULT 0 NOT NULL,
	"available_capital_usd" integer NOT NULL,
	"max_per_trade_capital_usd" integer NOT NULL,
	"max_open_positions" integer NOT NULL,
	"max_daily_loss_usd" integer NOT NULL,
	"daily_loss_used_usd" integer DEFAULT 0 NOT NULL,
	"allowed_underlyings" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"auto_follow_version_policy" varchar(32) NOT NULL,
	"creator_fee_pct" varchar(16) NOT NULL,
	"platform_fee_pct" varchar(16) NOT NULL,
	"paused" boolean DEFAULT false NOT NULL,
	"revoked" boolean DEFAULT false NOT NULL,
	"simulated_pnl_usd" varchar(24) DEFAULT '0' NOT NULL,
	"provenance" varchar(32) DEFAULT 'DEMO_SIMULATION' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "network_builders" (
	"id" text PRIMARY KEY NOT NULL,
	"owner_user_id" uuid,
	"wallet_address" varchar(42) NOT NULL,
	"handle" varchar(64) NOT NULL,
	"display_name" varchar(120) NOT NULL,
	"bio" text DEFAULT '' NOT NULL,
	"verified_links" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"published_agent_count" integer DEFAULT 0 NOT NULL,
	"provenance" varchar(32) DEFAULT 'RUNTIME_PAPER' NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "network_builders_wallet_address_unique" UNIQUE("wallet_address"),
	CONSTRAINT "network_builders_handle_unique" UNIQUE("handle")
);
--> statement-breakpoint
CREATE TABLE "network_capacities" (
	"agent_id" text PRIMARY KEY NOT NULL,
	"soft_capacity_usd" integer DEFAULT 25000 NOT NULL,
	"hard_capacity_usd" integer DEFAULT 40000 NOT NULL,
	"allocated_capital_usd" integer DEFAULT 0 NOT NULL,
	"status" varchar(24) DEFAULT 'OPEN' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "network_comments" (
	"id" text PRIMARY KEY NOT NULL,
	"target_id" text NOT NULL,
	"owner_user_id" uuid,
	"owner_address" varchar(42) NOT NULL,
	"author_handle" varchar(64) NOT NULL,
	"author_name" varchar(120) NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "network_executions" (
	"id" text PRIMARY KEY NOT NULL,
	"allocation_id" text NOT NULL,
	"network_agent_id" text NOT NULL,
	"signal_id" text NOT NULL,
	"action" varchar(48) NOT NULL,
	"underlying" varchar(16) NOT NULL,
	"status" varchar(24) NOT NULL,
	"rejection_reason" text,
	"signal_price_usd" varchar(24) NOT NULL,
	"builder_fill_usd" varchar(24) NOT NULL,
	"follower_fill_usd" varchar(24) NOT NULL,
	"requested_size_usd" varchar(24) NOT NULL,
	"approved_size_usd" varchar(24) NOT NULL,
	"slippage_bps" integer DEFAULT 0 NOT NULL,
	"execution_delay_ms" integer DEFAULT 0 NOT NULL,
	"creator_fee_usd" varchar(24) DEFAULT '0' NOT NULL,
	"platform_fee_usd" varchar(24) DEFAULT '0' NOT NULL,
	"venue_fee_usd" varchar(24) DEFAULT '0' NOT NULL,
	"simulated_pnl_delta_usd" varchar(24) DEFAULT '0' NOT NULL,
	"strategy_version" varchar(32) NOT NULL,
	"provenance" varchar(32) DEFAULT 'DEMO_SIMULATION' NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "network_follows" (
	"id" text PRIMARY KEY NOT NULL,
	"follower_user_id" text NOT NULL,
	"target_type" varchar(16) NOT NULL,
	"target_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "network_positions" (
	"id" text PRIMARY KEY NOT NULL,
	"allocation_id" text NOT NULL,
	"network_agent_id" text NOT NULL,
	"underlying" varchar(16) NOT NULL,
	"option_label" varchar(80) NOT NULL,
	"side" varchar(24) NOT NULL,
	"notional_usd" varchar(24) NOT NULL,
	"entry_price_usd" varchar(24) NOT NULL,
	"mark_price_usd" varchar(24) NOT NULL,
	"unrealized_pnl_usd" varchar(24) NOT NULL,
	"status" varchar(16) DEFAULT 'OPEN' NOT NULL,
	"provenance" varchar(32) DEFAULT 'DEMO_SIMULATION' NOT NULL,
	"opened_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "network_posts" (
	"id" text PRIMARY KEY NOT NULL,
	"owner_user_id" uuid,
	"owner_address" varchar(42) NOT NULL,
	"builder_id" text NOT NULL,
	"network_agent_id" text,
	"category" varchar(32) NOT NULL,
	"title" varchar(200) NOT NULL,
	"body" text NOT NULL,
	"underlyings" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"linked_evidence_url" text,
	"linked_evidence_label" text,
	"provenance" varchar(32) DEFAULT 'DEMO_SIMULATION' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "network_reactions" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"target_id" text NOT NULL,
	"kind" varchar(16) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "network_agent_versions" ADD CONSTRAINT "network_agent_versions_network_agent_id_network_agents_id_fk" FOREIGN KEY ("network_agent_id") REFERENCES "public"."network_agents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "network_agents" ADD CONSTRAINT "network_agents_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "network_agents" ADD CONSTRAINT "network_agents_builder_id_network_builders_id_fk" FOREIGN KEY ("builder_id") REFERENCES "public"."network_builders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "network_allocations" ADD CONSTRAINT "network_allocations_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "network_builders" ADD CONSTRAINT "network_builders_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "network_capacities" ADD CONSTRAINT "network_capacities_agent_id_network_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."network_agents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "network_comments" ADD CONSTRAINT "network_comments_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "network_executions" ADD CONSTRAINT "network_executions_allocation_id_network_allocations_allocation_id_fk" FOREIGN KEY ("allocation_id") REFERENCES "public"."network_allocations"("allocation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "network_positions" ADD CONSTRAINT "network_positions_allocation_id_network_allocations_allocation_id_fk" FOREIGN KEY ("allocation_id") REFERENCES "public"."network_allocations"("allocation_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "network_posts" ADD CONSTRAINT "network_posts_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "network_versions_agent_idx" ON "network_agent_versions" USING btree ("network_agent_id","created_at");--> statement-breakpoint
CREATE INDEX "network_agents_owner_idx" ON "network_agents" USING btree ("owner_user_id");--> statement-breakpoint
CREATE INDEX "network_agents_builder_idx" ON "network_agents" USING btree ("builder_id");--> statement-breakpoint
CREATE INDEX "network_allocations_owner_idx" ON "network_allocations" USING btree ("owner_user_id");--> statement-breakpoint
CREATE INDEX "network_comments_target_idx" ON "network_comments" USING btree ("target_id","created_at");--> statement-breakpoint
CREATE INDEX "network_executions_alloc_idx" ON "network_executions" USING btree ("allocation_id","occurred_at");--> statement-breakpoint
CREATE UNIQUE INDEX "network_follows_unique_idx" ON "network_follows" USING btree ("follower_user_id","target_type","target_id");--> statement-breakpoint
CREATE INDEX "network_positions_alloc_idx" ON "network_positions" USING btree ("allocation_id");--> statement-breakpoint
CREATE UNIQUE INDEX "network_reactions_unique_idx" ON "network_reactions" USING btree ("user_id","target_id","kind");