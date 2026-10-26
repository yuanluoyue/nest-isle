CREATE TABLE "sys_data_change" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"table_name" varchar(64) NOT NULL,
	"record_id" varchar(64) NOT NULL,
	"record_label" varchar(200),
	"action" varchar(16) NOT NULL,
	"changes" jsonb,
	"operator_id" uuid,
	"operator_name" varchar(50),
	"ip" varchar(50),
	"remark" varchar(500),
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sys_user" ADD COLUMN "must_change_password" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_sys_data_change_record" ON "sys_data_change" USING btree ("table_name","record_id");--> statement-breakpoint
CREATE INDEX "idx_sys_data_change_created_at" ON "sys_data_change" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_sys_data_change_operator" ON "sys_data_change" USING btree ("operator_id");