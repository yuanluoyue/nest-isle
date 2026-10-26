CREATE TABLE "sys_tenant" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(50) NOT NULL,
	"name" varchar(100) NOT NULL,
	"logo" varchar(500),
	"brand_color" varchar(20),
	"contact_name" varchar(50),
	"contact_phone" varchar(20),
	"contact_email" varchar(100),
	"config" jsonb,
	"status" integer DEFAULT 0 NOT NULL,
	"remark" varchar(500),
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp
);
--> statement-breakpoint
CREATE UNIQUE INDEX "uniq_sys_tenant_code" ON "sys_tenant" USING btree ("code") WHERE "sys_tenant"."deleted_at" is null;
