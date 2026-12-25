# The API, and the commands that run on a server (migrations, storage, first Super Admin).
# Build from the repo root: docker build -f apps/api/Dockerfile .
FROM node:24.22.3-trixie-slim AS build
WORKDIR /repo
RUN corepack enable pnpm
# Packages first: they are downloaded again only when the lockfile changes.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm fetch
COPY . .
RUN pnpm install --offline --frozen-lockfile --filter "api..." --filter academic-classes
RUN pnpm turbo run build --filter=api
# Copies the API with only the packages that it needs to run, in the versions of the lockfile.
RUN pnpm deploy --config.inject-workspace-packages=true --prefer-offline --filter api --prod /app

FROM node:24.22.3-trixie-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app ./
USER node
EXPOSE 4000
CMD ["node", "--enable-source-maps", "dist/main.js"]
