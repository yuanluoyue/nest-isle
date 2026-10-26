ALTER TABLE "sys_dept" ADD COLUMN "code" varchar(50);--> statement-breakpoint
CREATE UNIQUE INDEX "uniq_sys_dept_code" ON "sys_dept" USING btree ("code") WHERE "sys_dept"."deleted_at" is null;