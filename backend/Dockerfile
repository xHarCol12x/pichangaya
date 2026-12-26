# syntax=docker/dockerfile:1
# Targets: development (docker-compose.yml), migrate (one-off job) and production (API, or worker with
# another command). production is last, so it is what a plain `docker build` returns.
# Debian, not Alpine: there `pnpm install` crashed with this lockfile (exit 139)
FROM node:24-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates openssl \
    && rm -rf /var/lib/apt/lists/* && npm install -g pnpm@12.17.0
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY prisma ./prisma

FROM base AS dependencies
RUN pnpm install --frozen-lockfile

FROM dependencies AS development
COPY nest-cli.json tsconfig*.json ./
COPY src ./src
EXPOSE 3001
CMD ["sh", "-c", "pnpm prisma generate && pnpm run start:dev"]

FROM dependencies AS build
COPY nest-cli.json tsconfig*.json ./
COPY src ./src
RUN pnpm run build

FROM dependencies AS migrate
USER node
CMD ["node_modules/.bin/prisma", "migrate", "deploy"]

FROM base AS production-dependencies
# The generator runs with the version pinned in the lockfile, then stays out of the image
COPY --from=build /app/node_modules ./node_modules
RUN CI=true pnpm prune --prod

FROM node:24-slim AS production
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates openssl \
    && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production
WORKDIR /app
COPY --from=production-dependencies /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./
USER node
EXPOSE 3001
CMD ["node", "dist/main.js"]
