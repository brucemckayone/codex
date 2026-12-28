ALTER TABLE "email_audit_logs" ADD COLUMN "service" varchar(20);--> statement-breakpoint
ALTER TABLE "email_audit_logs" ADD COLUMN "message_id" varchar(255);--> statement-breakpoint
CREATE INDEX "idx_email_audit_logs_message_id" ON "email_audit_logs" USING btree ("message_id");