ALTER TABLE "lists" ADD COLUMN "external_id" text;--> statement-breakpoint
CREATE UNIQUE INDEX "lists_user_external_idx" ON "lists" USING btree ("user_id","external_id");--> statement-breakpoint
CREATE UNIQUE INDEX "tasks_user_google_idx" ON "tasks" USING btree ("user_id","external_id") WHERE "tasks"."source" = 'google_tasks';