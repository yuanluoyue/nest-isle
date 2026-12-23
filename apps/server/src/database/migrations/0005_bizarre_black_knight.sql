ALTER TABLE "sys_user" ADD COLUMN "seed_key" varchar(100);--> statement-breakpoint
ALTER TABLE "sys_role" ADD COLUMN "seed_key" varchar(100);--> statement-breakpoint
ALTER TABLE "sys_dept" ADD COLUMN "seed_key" varchar(100);--> statement-breakpoint
ALTER TABLE "sys_ai_prompt" ADD COLUMN "seed_key" varchar(100);--> statement-breakpoint
ALTER TABLE "sys_plan" ADD COLUMN "seed_key" varchar(100);--> statement-breakpoint
ALTER TABLE "sys_tenant" ADD COLUMN "seed_key" varchar(100);