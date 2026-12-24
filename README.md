# Academic Classes

Monorepo for the Academic Classes LMS (pnpm workspaces and Turborepo).

| Path | What it is |
|---|---|
| `apps/web` | Next.js frontend |
| `apps/api` | NestJS API |
| `packages/db` | PostgreSQL connection and migrations (Drizzle) |
| `packages/contracts` | Types and Zod schemas shared by the web app, the API and the Question Bank |
| `packages/question-bank` | Question Bank, kept independent of the rest of the API |
| `packages/testing` | Starts throwaway PostgreSQL and Valkey containers for tests |
| `compose.yaml` | PostgreSQL and Valkey for local development |

## Setup

Requires Node.js 24 and pnpm (run `corepack enable pnpm` once).

```
pnpm install
pnpm dev
```

For the database, start Docker Desktop, copy `.env.example` to `.env`, then:

```
pnpm services:up
pnpm db:migrate
pnpm storage:setup
pnpm --filter api sample-data
```

The last command adds sample classes, courses and mentors. It works once, and only on a database on your own computer.

`pnpm dev` starts the web app on port 3000 and the API on port 4000 (`/health/ready` shows whether it is working).

PostgreSQL listens on port 5433, Valkey on 6379 and the image storage on 9000. `pnpm services:down` stops them and keeps the data.

## The API client of the web app

After changing a route or a schema of the API:

```
pnpm api-client
```

It writes `apps/api/openapi.json` and, from that, the types in `apps/web/src/lib/api/schema.d.ts`. Commit both. CI fails when they do not match the API.

## Checks

```
pnpm typecheck
pnpm lint
pnpm boundaries
pnpm test
pnpm build
```

`pnpm boundaries` checks which part of the code may import which. The rules are in `.dependency-cruiser.cjs`.

`pnpm test` needs Docker running. It uses its own temporary containers, never the development database.

GitHub Actions runs lint, typecheck, boundaries and tests on every push to `main` and on every pull request.
