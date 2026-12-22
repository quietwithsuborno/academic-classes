# Academic Classes

Monorepo for the Academic Classes LMS (pnpm workspaces and Turborepo).

| Path | What it is |
|---|---|
| `apps/web` | Next.js frontend |
| `packages/db` | PostgreSQL connection and migrations (Drizzle) |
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
```

PostgreSQL listens on port 5433 and Valkey on 6379. `pnpm services:down` stops them and keeps the data.

## Checks

```
pnpm typecheck
pnpm lint
pnpm build
```
