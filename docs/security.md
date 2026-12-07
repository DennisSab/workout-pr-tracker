# Security

Current state of WorkoutPR's security controls and known gaps. Updated 2026-12-05.

## In place

- **Authentication and authorization.** Workout, set and exercise API routes require an Auth.js session (Google OAuth, database sessions). Workout and set reads and writes are scoped to the authenticated user. Cross-user access is covered by `scripts/authorization.integration.test.mjs` and `scripts/v2-foundation.test.mjs`.
- **CSRF.** Every state-changing route handler calls `rejectCrossOriginRequest` (`lib/request-origin.ts`) first. It returns 403 unless `Sec-Fetch-Site` is `same-origin` and `Origin` (when present) matches the request's own origin. Requests with neither header fail closed. `scripts/request-origin.test.mjs` includes a structural test that fails if a write handler in `app/api` skips the guard (#14).
- **Exercise catalog and private exercises.** The shared catalog (`Exercise.ownerId` null) can't be changed over HTTP; it changes only through migrations. `POST /api/exercises` creates a **private** exercise owned by the session user (CSRF, auth, rate limit, validation, 100 per user, no duplicates of anything that user can already see). Every exercise read and write is filtered by `visibleTo(userId)` in `lib/exercise-catalog.ts` (shared, or owned by the user): the exercise list, saving a workout or a set, and the exercise details page. Another account's private exercise is treated as unknown. `scripts/authorization.integration.test.mjs` covers each of those paths and fails if app code writes to exercises anywhere except the user-scoped create and the account deletion (#59).
- **Supabase Data API locked out.** Every `public` table has Row Level Security enabled with no policies, and the `anon` / `authenticated` roles have no privileges on them, including on future tables created by `postgres`. The app connects as `postgres` (BYPASSRLS), so it is unaffected. A test fails if a later migration creates a table without enabling RLS (#51).
- **Database TLS.** PostgreSQL connections load the Supabase CA from `SUPABASE_DB_CA_CERT` or `SUPABASE_DB_CA_CERT_PATH` and require certificate and hostname verification. Prisma CLI always uses `sslmode=verify-full`; the path form also supplies `sslrootcert` for Supabase's private CA. Never add `sslmode` to the base connection URLs or disable `rejectUnauthorized`. The shared TLS helper fails closed when its CA configuration is absent or invalid.
- **Backups.** Take an encrypted production backup, and verify it, before any migration or production-data operation. The runbook is in `docs/database-environments.md`.
- **Legacy data.** Workout creation uses the authenticated user's ID. V1 workouts are never claimed automatically (no matching by email or `findFirst()`). The owner's V1 workouts were moved once with the guarded, dry-run-first `scripts/move-legacy-workouts.mjs` (#19, #22).
- **Dependencies.** CI runs `npm audit --audit-level=high`; advisories are patched in focused PRs (#18, #23).
- **Account data.** Signed-in users can export their workouts as CSV (free text is escaped against spreadsheet formulas) and delete their account. Both act only on the session's user; deletion also requires a same-origin request and typed confirmation, and runs in one transaction (#38).
- **Rate limiting.** Every API route is limited per signed-in user (writes 30 / 10 min, JSON reads 120 / min, CSV export 10 / hour), and the Auth.js routes per client IP (30 / 10 min). Over the limit the route returns `429` with `Retry-After`. Counters live in the `RateLimit` table (one atomic upsert per request, so limits hold across serverless instances), with IPs stored only as a truncated SHA-256 hash and rows older than a day pruned. Each limit can be changed with `RATE_LIMIT_WRITE`, `RATE_LIMIT_READ`, `RATE_LIMIT_EXPORT` or `RATE_LIMIT_AUTH` as `limit/seconds`. Windows are fixed, so a burst straddling a window boundary can reach up to twice the limit. If the counter can't be reached, requests are allowed rather than failing the app (#4).
- **Secrets.** Production secrets live only in Vercel environment variables; local ones live in git-ignored `.env.local`.

## Known gaps

- No error tracking or alerting in production (#24).
- Production reuses the development Google OAuth client (#20).
