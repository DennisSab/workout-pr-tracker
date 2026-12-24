# Docker image

WorkoutPR builds into a small production image (#54). Vercel remains the
production host; the image is for self-hosting and the Kubernetes track
(#55). It runs Next.js's standalone server (`output: "standalone"`).

## Build

```bash
docker build -t workoutpr .
```

- Multi-stage: `npm ci` → `prisma generate` + `next build` → runtime with only `.next/standalone`, `.next/static` and `public`
- Base image pinned by digest (`node:22.24.0-bookworm-slim`)
- npm is removed from the runtime stage: the server only runs `node server.js`, so npm and its bundled dependencies would only add vulnerabilities
- `.dockerignore` keeps `.env*`, certificates, `.git`, docs, data and scripts out of the build context
- The build uses placeholder `DATABASE_URL` / CA / `AUTH_SECRET` values in one `RUN` step only; nothing connects to a database and nothing secret ends up in the image

## Published image

CI (`.github/workflows/image.yml`) builds the same image on every pull request and push to `main`:

- **Pull requests:** build, scan and smoke test (`/healthz`). Nothing is pushed.
- **`main`:** the same, then push to `ghcr.io/dennissab/workout-pr-tracker:sha-<full commit SHA>`. Tags are immutable commit SHAs, never `latest`.
- **Scan:** Trivy fails the job on CRITICAL vulnerabilities that have a fix, and reports HIGH ones without failing.

```bash
docker pull ghcr.io/dennissab/workout-pr-tracker:sha-<commit SHA>
```

## Run

All configuration comes from environment variables at runtime:

| Variable | Notes |
|---|---|
| `DATABASE_URL` | Postgres URL **without** `sslmode` |
| `SUPABASE_DB_CA_CERT_PATH` or `SUPABASE_DB_CA_CERT` | Supabase CA. Mount the file read-only (`--env-file` can't hold multi-line PEM) |
| `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | Auth.js |
| `AUTH_URL` | Public URL, e.g. `https://workoutpr.example`. Required off Vercel: Auth.js only trusts the request host when this (or `AUTH_TRUST_HOST=true`) is set |
| `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` | Needed with **more than one replica**: base64 AES key (`openssl rand -base64 32`), the same on every instance, or sign-in/out server actions fail across instances |
| `RATE_LIMIT_*` | Optional, see `docs/security.md` |

Local run against the **development** database:

```bash
docker run --rm -p 3200:3000 \
  --env-file /path/to/container.env \
  -v /path/to/supabase-ca.crt:/run/secrets/supabase-ca.crt:ro \
  --read-only --tmpfs /tmp --tmpfs /app/.next/cache:uid=1000,gid=1000 \
  --cap-drop ALL --security-opt no-new-privileges \
  workoutpr
```

The Google OAuth client also needs the matching redirect URI, e.g.
`http://localhost:3200/api/auth/callback/google`.

## Runtime properties

- Runs as the unprivileged `node` user (uid 1000) and works with a read-only root filesystem (writable `/tmp` and `/app/.next/cache`)
- Listens on `0.0.0.0:3000`
- `GET /healthz` is a liveness check with no database or auth; the image's `HEALTHCHECK` uses it
- Stops cleanly on `SIGTERM` (about 0.6 s in testing)
- Behind a reverse proxy or ingress, the CSRF check accepts the browser's origin from the `Host` header and `X-Forwarded-Proto` (`lib/request-origin.ts`)

## Size

About 404 MB, mostly the Debian slim base and Node. A distroless or Alpine
base could shrink it later.
