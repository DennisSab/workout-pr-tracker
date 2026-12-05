-- #51: lock Supabase's Data API roles out of the app's tables.
--
-- Supabase exposes the public schema over its REST API to the "anon" and
-- "authenticated" roles, which by default hold full privileges on new
-- tables. The app never uses that API: Prisma and Auth.js connect as
-- "postgres", which has BYPASSRLS, so neither change below affects the app.
--
-- 1. Row Level Security on every public table. With no policies, the API
--    roles get no rows.
-- 2. Revoke their privileges on those tables, and on tables created later
--    by postgres, so access stays closed even if RLS were turned off.
BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

DO $$
DECLARE
  t record;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon, authenticated', t.tablename);
  END LOOP;
END
$$;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON TABLES FROM anon, authenticated;

COMMIT;
