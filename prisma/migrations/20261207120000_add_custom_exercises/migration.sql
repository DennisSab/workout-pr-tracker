-- Custom exercises: private per account.
--
-- Shared catalog rows keep "ownerId" NULL; a row with an owner is visible
-- only to that user (the app filters every read by owner). Additive: a
-- nullable column, an index and a partial unique index. Existing rows and
-- the RLS / API-role lockout on this table (#51) are unchanged.
BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

ALTER TABLE "public"."Exercise" ADD COLUMN "ownerId" TEXT;

-- Deleting an account deletes its private exercises. The app deletes the
-- account's sets first, so no other row can still point at them.
ALTER TABLE "public"."Exercise"
  ADD CONSTRAINT "Exercise_ownerId_fkey"
  FOREIGN KEY ("ownerId") REFERENCES "public"."User"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX "Exercise_ownerId_idx" ON "public"."Exercise" ("ownerId");

-- One name per owner, ignoring case and surrounding spaces. The app also
-- normalises hyphens and spaces before checking; this is the backstop for
-- two requests racing.
CREATE UNIQUE INDEX "Exercise_ownerId_name_key"
  ON "public"."Exercise" ("ownerId", lower(btrim("name")))
  WHERE "ownerId" IS NOT NULL;

COMMIT;
