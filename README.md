# cervo-web

Web app for Cervo: the landing pages and the dashboard where a person saves links, searches them by meaning and manages a workspace. It is a client of [cervo-api](https://github.com/cervo-link/cervo-api).

TanStack Start · TanStack Router · TanStack Query · React 19 · Tailwind CSS v4 · shadcn · Better Auth · CASL · Orval · Biome · Vitest

## Getting started

You need [Bun](https://bun.sh) and Node at the versions in `.tool-versions`, and cervo-api running (default `http://localhost:8080`).

```bash
bun install
cp .env.example .env
bun run dev        # http://localhost:3000
```

The API refuses browser calls from an origin it does not know. Put this app's address (`http://localhost:3000`) in the API's `FRONTEND_URL` or `TRUSTED_ORIGINS`.

## Environment variables

Every variable is public: it ships to the browser. Do not put a secret here.

| Variable | Required | Description |
|---|---|---|
| `VITE_API_URL` | no | cervo-api base URL. Default `http://localhost:8080` |
| `VITE_CLIENT_ID` | yes | Client id of the Discord application, used to add the bot to a server |
| `VITE_DISCORD_INVITE_URL` | no | Invite to the community server. Without it, `/discord` opens the home page |

Sign-in and account linking go through the API, which holds the provider secrets.

## Commands

```bash
bun run dev          # dev server on port 3000
bun run build        # production build (Vercel output)
bun run preview      # serve the production build

bun run check        # Biome: format, import order and lint, with fixes
bun run check:ci     # the same without writing (what CI runs)
bun run typecheck    # tsc --noEmit
bun run test         # Vitest, once
bun run test:watch

bun run generate     # regenerate src/api from ../cervo-api/src/infra/http/swagger/spec.json
```

Before a pull request: `bun run check`, `bun run typecheck`, `bun run test`, `bun run build`. CI runs the same gates.

## Where things are

```
src/
├── api/          # generated API client (do not edit)
├── routes/       # _landing (public), _auth (sign-in, sign-up), _dashboard (needs a session),
│                 # invite.$token, discord.callback, api.og
├── components/   # ui (shadcn), landing, and the dashboard components
├── hooks/
├── lib/          # api-client, auth-client, safe-redirect, abilities, workspace-context, env
└── tests/        # specs that render the route tree
```

[AGENTS.md](AGENTS.md) has the architecture, the rules that are easy to break, the role matrix, the design system and how to test.

## Deployment

Vercel, through `nitro({ preset: 'vercel' })` in `vite.config.ts`. Set the variables above in the project, and make sure the API lists the deployed origin in `FRONTEND_URL` or `TRUSTED_ORIGINS`.
