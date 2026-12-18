# syntax=docker/dockerfile:1.7
# Production image for WorkoutPR (#54).
#   docker build -t workoutpr .
# Configuration is runtime-only (env vars); nothing secret is baked in.
# See docs/docker.md.

# Pinned by digest so a re-tagged base image can't change the build.
ARG NODE_IMAGE=node:22.24.0-bookworm-slim@sha256:bb1bfa8eeb0ecbb463fc52f1b689d147b73f53cc57ab6cf0d22eb27504e27070

# ---- dependencies: cached until package*.json change ----
FROM ${NODE_IMAGE} AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund

# ---- build ----
FROM ${NODE_IMAGE} AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# The build imports the Prisma client, whose TLS guard needs a syntactically
# valid URL and CA. Nothing connects during the build, so these are
# placeholders (the CA is a public root that ships with Node) and they only
# exist for this RUN step, not in any image layer's config.
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build \
    SUPABASE_DB_CA_CERT="$(node -p 'require("tls").rootCertificates[0]')" \
    AUTH_SECRET=build-placeholder-not-a-secret \
    sh -c 'npx prisma generate && npx next build'

# ---- runtime: only the standalone server and its assets ----
FROM ${NODE_IMAGE} AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
# The server only runs `node server.js`, so npm (and its vulnerable bundled
# packages) is removed from the runtime image to shrink the attack surface.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/healthz').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"
CMD ["node", "server.js"]
