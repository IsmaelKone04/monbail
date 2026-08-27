# syntax=docker/dockerfile:1
# Image API monbail (NestJS) — multi-étapes.
# Contexte de build attendu : racine du monorepo.

FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@9.15.9 --activate
# openssl : requis par le moteur Prisma sur Alpine
RUN apk add --no-cache openssl
WORKDIR /repo

# ── Dépendances (couche cache stable) ───────────────────────────────────────────
FROM base AS deps
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json .npmrc ./
COPY packages/config/package.json ./packages/config/
COPY packages/domain/package.json ./packages/domain/
COPY apps/api/package.json ./apps/api/
RUN pnpm install --frozen-lockfile

# ── Build ──────────────────────────────────────────────────────────────────────
FROM deps AS build
COPY tsconfig.base.json ./
COPY packages ./packages
COPY apps/api ./apps/api
# 1. build du package domaine (dépendance de l'API)
# 2. génération du client Prisma
# 3. compilation NestJS
# 4. élagage des devDependencies, PUIS re-génération du client Prisma
#    (pnpm prune reconstruit node_modules et effacerait le client généré)
RUN pnpm --filter @monbail/domain build \
 && pnpm --filter @monbail/api exec prisma generate \
 && pnpm --filter @monbail/api build \
 && pnpm prune --prod \
 && pnpm --filter @monbail/api exec prisma generate

# ── Runtime ────────────────────────────────────────────────────────────────────
FROM base AS runtime
ENV NODE_ENV=production
COPY --from=build /repo /repo
WORKDIR /repo/apps/api
EXPOSE 3001
# Applique les migrations en attente puis démarre l'API.
CMD ["sh", "-c", "pnpm exec prisma migrate deploy && node dist/main.js"]
