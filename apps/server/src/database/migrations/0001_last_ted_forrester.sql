CREATE TABLE "sys_role_dept" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"role_id" uuid,
	"dept_id" uuid
);
--> statement-breakpoint
CREATE TABLE "sys_order" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_no" varchar(64) NOT NULL,
	"user_id" uuid NOT NULL,
	"plan_id" uuid NOT NULL,
	"billing_cycle" varchar(16) NOT NULL,
	"amount" integer NOT NULL,
	"currency" varchar(8) DEFAULT 'CNY' NOT NULL,
	"status" integer DEFAULT 0 NOT NULL,
	"provider" varchar(32) DEFAULT 'mock' NOT NULL,
	"provider_order_id" varchar(128),
	"affiliate_code" varchar(32),
	"paid_at" timestamp,
	"expires_at" timestamp,
	"raw_payload" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sys_plan" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(50) NOT NULL,
	"name" varchar(100) NOT NULL,
	"description" varchar(500),
	"price_monthly" integer DEFAULT 0 NOT NULL,
	"price_yearly" integer DEFAULT 0 NOT NULL,
	"credits_per_cycle" bigint DEFAULT 0 NOT NULL,
	"max_members" integer DEFAULT 1 NOT NULL,
	"features" jsonb,
	"sort" integer DEFAULT 0 NOT NULL,
	"status" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "sys_subscription" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"plan_id" uuid NOT NULL,
	"order_id" uuid,
	"status" integer DEFAULT 1 NOT NULL,
	"billing_cycle" varchar(16) NOT NULL,
	"current_period_start" timestamp NOT NULL,
	"current_period_end" timestamp NOT NULL,
	"cancel_at_period_end" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sys_credit_account" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"balance" bigint DEFAULT 0 NOT NULL,
	"total_granted" bigint DEFAULT 0 NOT NULL,
	"total_consumed" bigint DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sys_credit_transaction" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"amount" bigint NOT NULL,
	"balance_after" bigint NOT NULL,
	"type" varchar(16) NOT NULL,
	"ref_type" varchar(32),
	"ref_id" varchar(64),
	"idempotency_key" varchar(128),
	"remark" varchar(200),
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sys_affiliate" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"code" varchar(32) NOT NULL,
	"commission_rate" integer DEFAULT 2000 NOT NULL,
	"status" integer DEFAULT 0 NOT NULL,
	"total_earned" bigint DEFAULT 0 NOT NULL,
	"total_settled" bigint DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sys_affiliate_commission" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"affiliate_id" uuid NOT NULL,
	"order_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"order_amount" integer NOT NULL,
	"commission_rate" integer NOT NULL,
	"amount" integer NOT NULL,
	"status" integer DEFAULT 0 NOT NULL,
	"settled_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sys_affiliate_referral" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"affiliate_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"code" varchar(32),
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sys_user" ADD COLUMN "email_verified_at" timestamp;--> statement-breakpoint
ALTER TABLE "sys_role" ADD COLUMN "data_scope" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "uniq_sys_role_dept" ON "sys_role_dept" USING btree ("role_id","dept_id");--> statement-breakpoint
CREATE INDEX "idx_sys_role_dept_dept_id" ON "sys_role_dept" USING btree ("dept_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uniq_sys_order_no" ON "sys_order" USING btree ("order_no");--> statement-breakpoint
CREATE INDEX "idx_sys_order_user_created" ON "sys_order" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_sys_order_status" ON "sys_order" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_sys_order_provider_order" ON "sys_order" USING btree ("provider_order_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uniq_sys_plan_code" ON "sys_plan" USING btree ("code") WHERE "sys_plan"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "idx_sys_plan_status_sort" ON "sys_plan" USING btree ("status","sort");--> statement-breakpoint
CREATE UNIQUE INDEX "uniq_sys_subscription_active" ON "sys_subscription" USING btree ("user_id") WHERE "sys_subscription"."status" in ($1, $2);--> statement-breakpoint
CREATE INDEX "idx_sys_subscription_user" ON "sys_subscription" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_sys_subscription_period_end" ON "sys_subscription" USING btree ("current_period_end");--> statement-breakpoint
CREATE UNIQUE INDEX "uniq_sys_credit_account_user" ON "sys_credit_account" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uniq_sys_credit_tx_idempotency" ON "sys_credit_transaction" USING btree ("idempotency_key");--> statement-breakpoint
CREATE INDEX "idx_sys_credit_tx_user_created" ON "sys_credit_transaction" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_sys_credit_tx_ref" ON "sys_credit_transaction" USING btree ("ref_type","ref_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uniq_sys_affiliate_user" ON "sys_affiliate" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uniq_sys_affiliate_code" ON "sys_affiliate" USING btree ("code");--> statement-breakpoint
CREATE INDEX "idx_sys_affiliate_status" ON "sys_affiliate" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "uniq_sys_affiliate_commission_order" ON "sys_affiliate_commission" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "idx_sys_affiliate_commission_affiliate" ON "sys_affiliate_commission" USING btree ("affiliate_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "uniq_sys_affiliate_referral_user" ON "sys_affiliate_referral" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_sys_affiliate_referral_affiliate" ON "sys_affiliate_referral" USING btree ("affiliate_id");--> statement-breakpoint
CREATE INDEX "idx_sys_dept_parent_id" ON "sys_dept" USING btree ("parent_id");--> statement-breakpoint
CREATE INDEX "idx_sys_dept_status_deleted" ON "sys_dept" USING btree ("status","deleted_at");