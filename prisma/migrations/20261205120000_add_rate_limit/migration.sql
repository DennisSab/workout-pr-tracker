-- #4: request counters for rate limiting, one row per policy and subject.
--
-- "key" is e.g. "write:user:<id>" or "auth:ip:<sha256 of the IP>"; raw IPs
-- are never stored. Each row holds the current fixed window and its count,
-- so the table stays small: one row per active key, old rows pruned by the
-- app. Additive: a new table only.
BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

CREATE TABLE "public"."RateLimit" (
    "key" TEXT NOT NULL,
    "windowStart" TIMESTAMPTZ NOT NULL,
    "count" INTEGER NOT NULL,

    CONSTRAINT "RateLimit_pkey" PRIMARY KEY ("key")
);

CREATE INDEX "RateLimit_windowStart_idx" ON "public"."RateLimit" ("windowStart");

-- Like every app table (#51): no access for Supabase's Data API roles.
ALTER TABLE "public"."RateLimit" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "public"."RateLimit" FROM anon, authenticated;

COMMIT;
