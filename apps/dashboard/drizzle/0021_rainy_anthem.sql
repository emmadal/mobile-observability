CREATE TYPE "public"."api_key_framework" AS ENUM('react-native', 'flutter');--> statement-breakpoint
ALTER TABLE "api_keys" ADD COLUMN "framework" "api_key_framework";--> statement-breakpoint
-- Keys created before per-framework scoping belonged to React Native/Expo apps.
UPDATE "api_keys" SET "framework" = 'react-native' WHERE "kind" = 'ingest';--> statement-breakpoint
-- Give every existing project the Flutter key it now needs. The key is public,
-- so it is stored in clear; key_hash is what ingest lookups use. The CTE
-- generates one key per project: a non-correlated LATERAL would reuse the same
-- key for every row and violate the unique index on key_hash.
WITH new_keys AS (
  SELECT
    p."id" AS project_id,
    'mobs_pk_fl_' || replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') AS "key"
  FROM "projects" p
  WHERE NOT EXISTS (
    SELECT 1 FROM "api_keys" a
    WHERE a."project_id" = p."id" AND a."kind" = 'ingest' AND a."framework" = 'flutter'
  )
)
INSERT INTO "api_keys" ("project_id", "kind", "framework", "key_hash", "key_prefix", "public_key")
SELECT
  project_id,
  'ingest',
  'flutter',
  encode(sha256(convert_to("key", 'UTF8')), 'hex'),
  left("key", 17),
  "key"
FROM new_keys;
