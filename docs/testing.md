# Testing

## Automated tests

```bash
npm test
```

Runs every `scripts/*.test.mjs` with Node's built-in test runner (`node --test`, TypeScript via `--experimental-strip-types`). No database or network is needed: tests use in-memory fakes. CI runs them on every pull request, together with lint, typecheck, build and `npm audit`.

Three kinds of tests:

- **Unit tests** for pure logic, e.g. `lib/last-performance.ts`, `lib/recent-workouts.ts`, `lib/workout-draft.ts`.
- **Authorization tests** (`scripts/authorization.integration.test.mjs`, `scripts/v2-foundation.test.mjs`): one user can never read or change another user's workouts, sets or private exercises.
- **Structural tests** that read the source and fail when a rule is broken: every write route checks CSRF first, every API route is rate limited, every new table enables RLS, the privacy page never needs a session, pop-ups inside the workout form never contain a nested `<form>`.

## Checking a change in the browser

UI changes are also checked in a real browser at phone size (390 × 844, iPhone 13) before the pull request:

1. `npm run build` and `npx next start` against the **development** database only.
2. A throwaway dev user and session are created by a guarded script (`assertDevelopmentDatabaseTarget` refuses anything but the dev project), with a few sample workouts.
3. Playwright drives the flow and takes screenshots.
4. The throwaway user and everything it created are deleted afterwards.

Production is never used for testing.
