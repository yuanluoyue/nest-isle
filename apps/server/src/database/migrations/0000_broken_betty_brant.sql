CREATE TABLE "sys_user" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"username" varchar(50) NOT NULL,
	"password" varchar(200),
	"nickname" varchar(50),
	"email" varchar(100),
	"phone" varchar(20),
	"gender" integer DEFAULT 0,
	"avatar" varchar(500),
	"dept_id" uuid,
	"status" integer DEFAULT 0,
	"remark" varchar(500),
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	"deleted_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "sys_role" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(50),
	"code" varchar(50),
	"sort" integer DEFAULT 0,
	"status" integer DEFAULT 0,
	"remark" varchar(500),
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	"deleted_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "sys_menu" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"parent_id" uuid,
	"name" varchar(50),
	"type" integer DEFAULT 0,
	"path" varchar(200),
	"component" varchar(200),
	"permission" varchar(100),
	"icon" varchar(100),
	"sort" integer DEFAULT 0,
	"visible" integer DEFAULT 0,
	"status" integer DEFAULT 0,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	"deleted_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "sys_dept" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"parent_id" uuid,
	"name" varchar(50),
	"sort" integer DEFAULT 0,
	"leader" varchar(50),
	"phone" varchar(20),
	"email" varchar(100),
	"status" integer DEFAULT 0,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	"deleted_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "sys_dict_type" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(50),
	"code" varchar(50),
	"status" integer DEFAULT 0,
	"remark" varchar(500),
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	"deleted_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "sys_dict_item" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"dict_type_id" uuid,
	"label" varchar(100),
	"value" varchar(100),
	"sort" integer DEFAULT 0,
	"color" varchar(50),
	"status" integer DEFAULT 0,
	"extra" jsonb,
	"remark" varchar(500),
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	"deleted_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "sys_config" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(100) NOT NULL,
	"key" varchar(100) NOT NULL,
	"value" text NOT NULL,
	"type" integer DEFAULT 1 NOT NULL,
	"status" integer DEFAULT 0 NOT NULL,
	"remark" varchar(500),
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "sys_user_role" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"role_id" uuid
);
--> statement-breakpoint
CREATE TABLE "sys_role_menu" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"role_id" uuid,
	"menu_id" uuid
);
--> statement-breakpoint
CREATE TABLE "sys_login_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"username" varchar(50),
	"ip" varchar(50),
	"location" varchar(100),
	"browser" varchar(50),
	"os" varchar(50),
	"user_agent" text,
	"status" integer DEFAULT 0,
	"message" varchar(200),
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "sys_operate_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"module" varchar(50),
	"description" varchar(200),
	"method" varchar(50),
	"url" varchar(500),
	"ip" varchar(50),
	"status" integer DEFAULT 0,
	"request" text,
	"response" text,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "sys_job" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(50),
	"group" varchar(50),
	"handler" varchar(200),
	"cron" varchar(50),
	"status" integer DEFAULT 0,
	"remark" varchar(500),
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	"deleted_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "sys_job_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"job_id" uuid,
	"handler" varchar(200),
	"status" integer DEFAULT 0,
	"result" text,
	"error" text,
	"started_at" timestamp,
	"finished_at" timestamp,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "sys_file" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(200),
	"original_name" varchar(200),
	"path" varchar(500),
	"url" varchar(500),
	"size" integer,
	"mime_type" varchar(100),
	"storage" varchar(20) DEFAULT 'minio',
	"bucket" varchar(100),
	"created_by" uuid,
	"created_at" timestamp DEFAULT now(),
	"deleted_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "sys_notice" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" varchar(200) NOT NULL,
	"summary" varchar(500),
	"content" text NOT NULL,
	"category" varchar(50),
	"status" integer DEFAULT 0 NOT NULL,
	"published_at" timestamp,
	"remark" varchar(500),
	"created_by" uuid,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "sys_session" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sid" varchar(64) NOT NULL,
	"user_id" uuid NOT NULL,
	"user_type" varchar(20) NOT NULL,
	"ip" varchar(50),
	"country" varchar(100),
	"city" varchar(100),
	"user_agent" text,
	"browser" varchar(50),
	"os" varchar(50),
	"device" varchar(50),
	"platform" varchar(20),
	"login_at" timestamp DEFAULT now() NOT NULL,
	"last_active_at" timestamp DEFAULT now() NOT NULL,
	"logout_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "sys_session_sid_unique" UNIQUE("sid")
);
--> statement-breakpoint
CREATE TABLE "sys_ai_provider" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(100) NOT NULL,
	"type" varchar(20) NOT NULL,
	"base_url" varchar(500),
	"api_key" varchar(500),
	"enabled" integer DEFAULT 0,
	"priority" integer DEFAULT 0,
	"remark" varchar(500),
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	"deleted_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "sys_ai_model" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider_id" uuid NOT NULL,
	"name" varchar(100) NOT NULL,
	"display_name" varchar(100),
	"model_type" varchar(20) NOT NULL,
	"enabled" integer DEFAULT 0,
	"is_default" integer DEFAULT 0,
	"context_length" integer,
	"input_price" varchar(50),
	"output_price" varchar(50),
	"remark" varchar(500)
);
--> statement-breakpoint
CREATE TABLE "sys_ai_prompt" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(100) NOT NULL,
	"name" varchar(100) NOT NULL,
	"content" text NOT NULL,
	"version" integer DEFAULT 1,
	"enabled" integer DEFAULT 0,
	"remark" varchar(500),
	CONSTRAINT "sys_ai_prompt_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "sys_ai_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider_id" uuid,
	"model_id" uuid,
	"user_id" uuid,
	"prompt_tokens" integer,
	"completion_tokens" integer,
	"total_tokens" integer,
	"duration" integer,
	"status" integer NOT NULL,
	"error" text,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "sys_form" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(100) NOT NULL,
	"code" varchar(100) NOT NULL,
	"description" varchar(500),
	"schema" jsonb,
	"published_schema" jsonb,
	"status" integer DEFAULT 0,
	"created_by" uuid,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	"deleted_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "sys_form_datasource" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(100),
	"code" varchar(100),
	"type" varchar(20),
	"config" jsonb,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "sys_form_record" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"form_id" uuid NOT NULL,
	"data" jsonb,
	"created_by" uuid,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "sys_form_version" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"form_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"schema" jsonb NOT NULL,
	"remark" varchar(500),
	"is_published" integer DEFAULT 0,
	"created_by" uuid,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "sys_notification" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"type" varchar(50),
	"title" varchar(200),
	"content" text,
	"link" varchar(500),
	"payload" jsonb,
	"priority" integer DEFAULT 0,
	"created_by" uuid,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "sys_notification_receiver" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"notification_id" uuid,
	"receiver_id" uuid,
	"status" varchar(20) DEFAULT 'unread',
	"read_at" timestamp,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "sys_search_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"keyword" varchar(200),
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
ALTER TABLE "sys_search_history" ADD CONSTRAINT "sys_search_history_user_id_sys_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."sys_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uniq_sys_user_username" ON "sys_user" USING btree ("username") WHERE "sys_user"."deleted_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "uniq_sys_user_email" ON "sys_user" USING btree ("email") WHERE "sys_user"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "idx_sys_user_status_deleted" ON "sys_user" USING btree ("status","deleted_at");--> statement-breakpoint
CREATE INDEX "idx_sys_user_created_at" ON "sys_user" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_sys_user_dept_id" ON "sys_user" USING btree ("dept_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uniq_sys_role_code" ON "sys_role" USING btree ("code") WHERE "sys_role"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "idx_sys_role_status_deleted" ON "sys_role" USING btree ("status","deleted_at");--> statement-breakpoint
CREATE INDEX "idx_sys_menu_parent_id" ON "sys_menu" USING btree ("parent_id");--> statement-breakpoint
CREATE INDEX "idx_sys_menu_visible" ON "sys_menu" USING btree ("status","type","visible");--> statement-breakpoint
CREATE UNIQUE INDEX "uniq_sys_dict_type_code" ON "sys_dict_type" USING btree ("code") WHERE "sys_dict_type"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "idx_sys_dict_item_type_id" ON "sys_dict_item" USING btree ("dict_type_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uniq_sys_config_key" ON "sys_config" USING btree ("key") WHERE "sys_config"."deleted_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "uniq_sys_user_role" ON "sys_user_role" USING btree ("user_id","role_id");--> statement-breakpoint
CREATE INDEX "idx_sys_user_role_role_id" ON "sys_user_role" USING btree ("role_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uniq_sys_role_menu" ON "sys_role_menu" USING btree ("role_id","menu_id");--> statement-breakpoint
CREATE INDEX "idx_sys_role_menu_menu_id" ON "sys_role_menu" USING btree ("menu_id");--> statement-breakpoint
CREATE INDEX "idx_sys_login_log_created_at" ON "sys_login_log" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_sys_login_log_username" ON "sys_login_log" USING btree ("username");--> statement-breakpoint
CREATE INDEX "idx_sys_operate_log_created_at" ON "sys_operate_log" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_sys_operate_log_user_id" ON "sys_operate_log" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_sys_job_status_deleted" ON "sys_job" USING btree ("status","deleted_at");--> statement-breakpoint
CREATE INDEX "idx_sys_job_log_job_id" ON "sys_job_log" USING btree ("job_id");--> statement-breakpoint
CREATE INDEX "idx_sys_job_log_created_at" ON "sys_job_log" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_sys_file_created_at" ON "sys_file" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_sys_file_created_by" ON "sys_file" USING btree ("created_by");--> statement-breakpoint
CREATE INDEX "idx_sys_notice_status_published" ON "sys_notice" USING btree ("status","published_at");--> statement-breakpoint
CREATE INDEX "idx_sys_notice_created_at" ON "sys_notice" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_sys_session_user_id" ON "sys_session" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_sys_session_last_active_at" ON "sys_session" USING btree ("last_active_at");--> statement-breakpoint
CREATE INDEX "idx_sys_ai_provider_enabled_priority" ON "sys_ai_provider" USING btree ("enabled","priority");--> statement-breakpoint
CREATE UNIQUE INDEX "uniq_sys_ai_model_provider_name" ON "sys_ai_model" USING btree ("provider_id","name");--> statement-breakpoint
CREATE INDEX "idx_sys_ai_model_provider_id" ON "sys_ai_model" USING btree ("provider_id");--> statement-breakpoint
CREATE INDEX "idx_sys_ai_log_created_at" ON "sys_ai_log" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_sys_ai_log_provider_id" ON "sys_ai_log" USING btree ("provider_id");--> statement-breakpoint
CREATE INDEX "idx_sys_ai_log_model_id" ON "sys_ai_log" USING btree ("model_id");--> statement-breakpoint
CREATE INDEX "idx_sys_ai_log_user_id" ON "sys_ai_log" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uniq_sys_form_code" ON "sys_form" USING btree ("code") WHERE "sys_form"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "idx_sys_form_status_deleted" ON "sys_form" USING btree ("status","deleted_at");--> statement-breakpoint
CREATE UNIQUE INDEX "uniq_sys_form_datasource_code" ON "sys_form_datasource" USING btree ("code");--> statement-breakpoint
CREATE INDEX "idx_sys_form_record_form_id" ON "sys_form_record" USING btree ("form_id");--> statement-breakpoint
CREATE INDEX "idx_sys_form_record_created_at" ON "sys_form_record" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_sys_form_version_form_id" ON "sys_form_version" USING btree ("form_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uniq_sys_form_version" ON "sys_form_version" USING btree ("form_id","version");--> statement-breakpoint
CREATE INDEX "idx_sys_notification_created_at" ON "sys_notification" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "uniq_sys_notification_receiver" ON "sys_notification_receiver" USING btree ("notification_id","receiver_id");--> statement-breakpoint
CREATE INDEX "idx_sys_notification_receiver_status" ON "sys_notification_receiver" USING btree ("receiver_id","status");--> statement-breakpoint
CREATE INDEX "idx_sys_search_history_user_created" ON "sys_search_history" USING btree ("user_id","created_at");