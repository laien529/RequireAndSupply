FROM node:20-bookworm-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl \
  && rm -rf /var/lib/apt/lists/*

ENV PNPM_HOME=/pnpm
ENV PATH="$PNPM_HOME:$PATH"

RUN corepack enable

WORKDIR /app

# Keep dependency installation cacheable while ensuring every workspace manifest is available.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY apps/worker/package.json apps/worker/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN pnpm install --frozen-lockfile

COPY . .
RUN pnpm build \
  && mkdir -p apps/web/.next/standalone/apps/web/.next \
  && cp -a apps/web/.next/static apps/web/.next/standalone/apps/web/.next/static \
  && cp -a apps/web/public apps/web/.next/standalone/apps/web/public

ENV NODE_ENV=production
