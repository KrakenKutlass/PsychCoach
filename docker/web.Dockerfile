# syntax=docker/dockerfile:1.7
# PsychCoach web + API (Next.js) — multi-stage production image.
# Build from the repository root:  docker build -f docker/web.Dockerfile -t psycoach-web .
#
# Behind a TLS-inspecting corporate proxy, pass its CA as a BuildKit secret (never stored in a layer):
#   docker build --secret id=ca_bundle,src=/path/to/ca.crt ...
# HTTPS_PROXY / NO_PROXY are standard Docker build args and are not persisted in the image.
ARG NODE_IMAGE=node:22-bookworm-slim

FROM ${NODE_IMAGE} AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH NEXT_TELEMETRY_DISABLED=1 CI=1
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
RUN --mount=type=secret,id=ca_bundle,required=false \
  if [ -f /run/secrets/ca_bundle ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/ca_bundle; fi; \
  corepack enable && corepack prepare pnpm@10.28.0 --activate
WORKDIR /app

# ---- Dependencies (web, shared, ui, prisma; the Android app is excluded) ----
FROM base AS deps
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json .npmrc ./
COPY apps/web/package.json apps/web/
COPY apps/mobile/package.json apps/mobile/
COPY packages/shared/package.json packages/shared/
COPY packages/ui/package.json packages/ui/
COPY prisma/schema.prisma prisma/
RUN --mount=type=cache,id=pnpm,target=/pnpm/store --mount=type=secret,id=ca_bundle,required=false \
  if [ -f /run/secrets/ca_bundle ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/ca_bundle npm_config_cafile=/run/secrets/ca_bundle; fi; \
  pnpm install --frozen-lockfile --filter '!@psycoach/mobile' --ignore-scripts \
  && pnpm rebuild prisma @prisma/engines @prisma/client esbuild

# ---- Build ----
FROM deps AS builder
COPY . .
RUN pnpm exec prisma generate && pnpm --filter @psycoach/web build

# ---- One-shot migration + seed job (has the Prisma CLI and tsx) ----
FROM builder AS migrate
USER node
CMD ["sh", "-c", "./node_modules/.bin/prisma migrate deploy && ./node_modules/.bin/tsx prisma/seed.ts"]

# ---- Runtime: minimal standalone server, non-root ----
FROM ${NODE_IMAGE} AS runner
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=builder --chown=node:node /app/apps/web/.next/standalone ./
COPY --from=builder --chown=node:node /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=builder --chown=node:node /app/apps/web/public ./apps/web/public
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "apps/web/server.js"]
