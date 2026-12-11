ALTER TABLE "organization" ADD COLUMN "created_by" text;--> statement-breakpoint
ALTER TABLE "organization" ADD CONSTRAINT "organization_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
-- The workspace's first member created it (its owner joined at creation).
UPDATE "organization" o
SET "created_by" = first_member.user_id
FROM (
  SELECT organization_id, user_id,
         row_number() OVER (PARTITION BY organization_id ORDER BY created_at, id) AS rn
  FROM "member"
) first_member
WHERE first_member.organization_id = o.id AND first_member.rn = 1;