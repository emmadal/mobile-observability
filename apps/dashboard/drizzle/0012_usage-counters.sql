CREATE TABLE "usage_counters" (
	"organization_id" text NOT NULL,
	"period" date NOT NULL,
	"items" bigint DEFAULT 0 NOT NULL,
	CONSTRAINT "usage_counters_organization_id_period_pk" PRIMARY KEY("organization_id","period")
);
--> statement-breakpoint
ALTER TABLE "usage_counters" ADD CONSTRAINT "usage_counters_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;