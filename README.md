<div align="center">

<img src="public/icons/icon-192.png" width="88" alt="WorkoutPR icon">

# WorkoutPR

**Log your workouts, track your personal records, and see your progress.**
Mobile-first, and installable to your phone's home screen.

[![CI](https://github.com/DennisSab/workout-pr-tracker/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/DennisSab/workout-pr-tracker/actions/workflows/ci.yml)
![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-7-2D3748?logo=prisma&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Supabase-4169E1?logo=postgresql&logoColor=white)
![Vercel](https://img.shields.io/badge/deployed%20on-Vercel-000000?logo=vercel&logoColor=white)

**[Open the live app →](https://workout-pr-tracker-pi.vercel.app)**

</div>

<p align="center">
  <img src="docs/images/mobile-dashboard.png" width="200" alt="Dashboard with quick actions and a workout consistency calendar">
  <img src="docs/images/mobile-workouts.png" width="200" alt="Workout history with sets, bodyweight sets and PR badges">
  <img src="docs/images/mobile-workout-edit.png" width="200" alt="Workout form with weight and reps fields per set">
  <img src="docs/images/mobile-progress.png" width="200" alt="Progress card with personal record, volume and change since the previous session">
</p>

## Features

- **Log workouts.** Each workout has a date and notes, plus any number of exercises and sets. Sets are *weighted* (kg × reps) or *bodyweight* (reps).
- **Fast exercise search.** Type a few letters to find an exercise; results are grouped by muscle group.
- **Your own exercises.** Missing one? Create it from the search box. It is private to your account.
- **Last time at a glance.** Choosing an exercise shows your previous sets as hints, with one tap to repeat them.
- **Last workouts.** A pop-up shows what you did last time on the same kind of day (e.g. Push), in order, so you know what comes next. One tap adds an exercise, or **Add all** starts the whole workout.
- **Never lose a workout in progress.** Every change is kept on your phone until you save, so it survives iOS closing the app in the background.
- **Personal records.** Every exercise shows its PR, and the set that set it is highlighted in the history.
- **Progress per exercise.** PR, total volume, sets, sessions, last trained, and the change from the previous session.
- **Charts.** Top set weight and volume over time for every exercise, with trend sparklines.
- **Your data.** Download everything as CSV, or delete your account.
- **Consistency calendar.** A contribution-style heatmap of workout days, with current and longest streaks.
- **Edit and delete** any workout.
- **Google sign-in.** Each user sees only their own data.
- **Built for phones.** Layout tested at 375 to 430 px, 16 px inputs (no iOS zoom), 44 px touch targets.
- **Installable (PWA).** Add it to your home screen and it opens full screen, like an app.

## Tech stack

| Layer | Technology |
|---|---|
| Framework | [Next.js 16](https://nextjs.org) App Router: Server Components, Server Actions, Route Handlers |
| UI | React 19 with the React Compiler, Tailwind CSS 4 |
| Language | TypeScript |
| Auth | [Auth.js v5](https://authjs.dev): Google OAuth with database sessions |
| Data | [Prisma 7](https://www.prisma.io) with the `pg` driver adapter, PostgreSQL on [Supabase](https://supabase.com) (EU) |
| Hosting | [Vercel](https://vercel.com): production deploys from `main` |
| CI | GitHub Actions: lint, typecheck, tests, build, dependency audit |
| Container | Multi-stage Docker image (standalone Next.js, non-root, health check), published to GHCR from `main` with SHA tags and a Trivy scan, see [`docs/docker.md`](docs/docker.md) |
| Tests | Node's built-in test runner (`node --test`) |

## Architecture

```mermaid
flowchart LR
  user["📱 Phone / browser<br/>(installable PWA)"]

  subgraph vercel["Vercel"]
    app["Next.js 16<br/>Server Components<br/>Server Actions + Route Handlers"]
    auth["Auth.js<br/>database sessions"]
  end

  google["Google OAuth"]
  db[("PostgreSQL<br/>Supabase, EU")]

  user -- HTTPS --> app
  app --- auth
  auth -- sign-in --> google
  app -- "Prisma 7 + pg<br/>TLS verified against Supabase CA" --> db
```

- Pages are **Server Components** that read through Prisma on the server. The workout form posts to Route Handlers under `app/api/`.
- Every read and write is **scoped to the signed-in user** (`lib/auth-user.ts`, `lib/workout-read.ts`, `lib/workout-write.ts`).
- PRs, volume, streaks and the calendar are computed in plain, unit-tested modules (`lib/workout-progress.ts`, `lib/workout-calendar.ts`, `lib/workout-history.ts`).

## Security and engineering practices

| Practice | Where |
|---|---|
| Per-user authorization on every workout and set read/write, with cross-user tests | [`scripts/authorization.integration.test.mjs`](scripts/authorization.integration.test.mjs), [`scripts/v2-foundation.test.mjs`](scripts/v2-foundation.test.mjs) |
| CSRF protection: state-changing API requests must be same-origin, and a structural test fails if a new write handler skips the check | [#14](https://github.com/DennisSab/workout-pr-tracker/pull/14), [`lib/request-origin.ts`](lib/request-origin.ts) |
| Shared exercise catalog is read-only over HTTP; custom exercises are private to their owner, with cross-user tests | [`lib/exercise-catalog.ts`](lib/exercise-catalog.ts), [#60](https://github.com/DennisSab/workout-pr-tracker/pull/60) |
| Row Level Security on every table, and no Supabase Data API access for `anon`/`authenticated` | [#52](https://github.com/DennisSab/workout-pr-tracker/pull/52) |
| Rate limiting on API and auth routes (Postgres counter, hashed IPs) | [`lib/rate-limit.ts`](lib/rate-limit.ts), [#53](https://github.com/DennisSab/workout-pr-tracker/pull/53) |
| Database TLS verified against Supabase's CA; fails closed if the CA is missing | [`lib/postgres-tls.mjs`](lib/postgres-tls.mjs) |
| Guarded database scripts: write operations refuse anything but the declared development project | [`scripts/database-safety.mjs`](scripts/database-safety.mjs), [`docs/database-environments.md`](docs/database-environments.md) |
| Encrypted production backup before every production change, with a tested restore runbook; data moves use dry run, explicit approval and a single transaction | [#22](https://github.com/DennisSab/workout-pr-tracker/pull/22), [backup runbook](docs/database-environments.md#production-backup-and-tested-restore-runbook) |
| Dependency audit in CI; advisories patched in focused PRs | [#18](https://github.com/DennisSab/workout-pr-tracker/pull/18), [#23](https://github.com/DennisSab/workout-pr-tracker/pull/23) |
| Protected `main`: every change goes through a PR with green CI | [CI workflow](.github/workflows/ci.yml) |
| Secrets live only in Vercel and git-ignored local files; nothing in the repo | [`docs/database-environments.md`](docs/database-environments.md) |
| Public privacy policy | [`/privacy`](https://workout-pr-tracker-pi.vercel.app/privacy) |

## Getting started

**Prerequisites:** Node.js 22, a Supabase **development** project (never production), and a Google OAuth client with `http://localhost:3000/api/auth/callback/google` as a redirect URI.

```bash
git clone https://github.com/DennisSab/workout-pr-tracker.git
cd workout-pr-tracker
npm install
```

Create `.env.local`. It's git-ignored; never commit it. [`docs/database-environments.md`](docs/database-environments.md) explains each value and how to verify the target before running anything.

```dotenv
DATABASE_ENV=development
SUPABASE_PROJECT_REF=your-dev-project-ref
DATABASE_URL=postgresql://...        # transaction pooler, no sslmode
DIRECT_URL=postgresql://...          # direct or session pooler, no sslmode
SUPABASE_DB_CA_CERT_PATH=/absolute/path/to/supabase-ca.crt
AUTH_URL=http://localhost:3000
AUTH_SECRET=...                      # openssl rand -base64 32
AUTH_GOOGLE_ID=...
AUTH_GOOGLE_SECRET=...
```

```bash
npm run db:identify        # read-only check that you're pointed at the dev project
npm run db:migrate:dev     # apply migrations (guarded: development only)
npm run dev                # http://localhost:3000
```

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server (checks the database target first) |
| `npm test` | Unit and structural tests |
| `npm run lint` / `npx tsc --noEmit` | Lint and typecheck |
| `npm run build` | Generate the Prisma client and build for production |
| `npm run db:identify` | Read-only database identity check |

## How this project is developed

Work is tracked in [issues](https://github.com/DennisSab/workout-pr-tracker/issues), grouped under the [V2 epic](https://github.com/DennisSab/workout-pr-tracker/issues/9). Each change follows the same flow:

**issue → short-lived branch → pull request → CI (lint, typecheck, test, build, audit) → merge → Vercel deploys `main`**

Commits follow [Conventional Commits](https://www.conventionalcommits.org) (`feat:`, `fix:`, `docs:` …) and explain the *why*.

## Roadmap

- [x] Rate limiting on API and auth routes ([#4](https://github.com/DennisSab/workout-pr-tracker/issues/4))
- [x] Production Docker image ([#54](https://github.com/DennisSab/workout-pr-tracker/issues/54))
- [ ] Rename and delete your own exercises ([#61](https://github.com/DennisSab/workout-pr-tracker/issues/61))
- [ ] Error tracking with Sentry ([#24](https://github.com/DennisSab/workout-pr-tracker/issues/24))
- [ ] Custom domain and a dedicated production OAuth client ([#20](https://github.com/DennisSab/workout-pr-tracker/issues/20))
- [x] Image published to GHCR from CI, scanned with Trivy ([#76](https://github.com/DennisSab/workout-pr-tracker/issues/76))
- [ ] DevOps track: Kubernetes (local kind cluster first) → Helm → Argo CD → observability → Terraform ([#55](https://github.com/DennisSab/workout-pr-tracker/issues/55))

## License

No license has been chosen yet, so all rights are reserved by the author.
