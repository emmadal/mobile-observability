ALTER TABLE "organization" ADD COLUMN "retention_grace_days" integer;--> statement-breakpoint
ALTER TABLE "organization" ADD COLUMN "retention_grace_until" timestamp;