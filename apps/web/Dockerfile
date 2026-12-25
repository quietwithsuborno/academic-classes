# The web app. Build from the repo root: docker build -f apps/web/Dockerfile .
FROM node:24.22.3-trixie-slim AS build
WORKDIR /repo
RUN corepack enable pnpm
# Packages first: they are downloaded again only when the lockfile changes.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm fetch
COPY . .
RUN pnpm install --offline --frozen-lockfile --filter web --filter academic-classes
# Next.js writes both addresses into its settings while building. An image is for one place only.
ARG API_ORIGIN
ARG STORAGE_PUBLIC_URL
ENV API_ORIGIN=$API_ORIGIN STORAGE_PUBLIC_URL=$STORAGE_PUBLIC_URL
ENV NEXT_OUTPUT=standalone NEXT_TELEMETRY_DISABLED=1
RUN pnpm --filter web build

FROM node:24.22.3-trixie-slim
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
WORKDIR /app
COPY --from=build --chown=node:node /repo/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=node:node /repo/apps/web/public ./apps/web/public
USER node
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
