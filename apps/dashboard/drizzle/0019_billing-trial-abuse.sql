CREATE TABLE "trial_cards" (
	"fingerprint" text PRIMARY KEY NOT NULL,
	"organization_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "organization" ADD COLUMN "trial_used_at" timestamp;--> statement-breakpoint
ALTER TABLE "organization" ADD COLUMN "first_paid_at" timestamp;--> statement-breakpoint
ALTER TABLE "trial_cards" ADD CONSTRAINT "trial_cards_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
-- Workspaces that already had a subscription used their trial; an active one has paid.
UPDATE "organization" SET "trial_used_at" = coalesce("trial_ends_at", now()) WHERE "stripe_subscription_id" IS NOT NULL;--> statement-breakpoint
UPDATE "organization" SET "first_paid_at" = now() WHERE "subscription_status" = 'active';
