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
# Cache du magasin pnpm : une reprise après coupure réseau ne re-télécharge
# que les paquets manquants. `network-concurrency=1` : le réseau de la VM Docker
# supporte mal les téléchargements parallèles (coupures TLS).
ENV npm_config_network_concurrency=1
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile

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
# Le code et les dépendances appartiennent à root et sont seulement lus :
# le processus tourne sous l'utilisateur non privilégié `node` (uid 1000).
COPY --from=build /repo /repo
WORKDIR /repo/apps/api
USER node
EXPOSE 3001
HEALTHCHECK --interval=15s --timeout=5s --start-period=40s --retries=6 \
  CMD node -e "require('http').get('http://localhost:3001/api/health/live',r=>process.exit(r.statusCode===200?0:1)).on('error',()=>process.exit(1))"
# Applique les migrations en attente puis démarre l'API. On appelle le binaire
# Prisma directement (pas via pnpm) pour ne rien écrire hors du conteneur, et
# `exec` pour que SIGTERM aille droit au process Node (arrêt propre).
CMD ["sh", "-c", "node_modules/.bin/prisma migrate deploy && exec node dist/main.js"]
