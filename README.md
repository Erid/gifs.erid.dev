# GIF Share

A private GIF library with opt-in public links. Sign in with email and password, drop several GIFs onto the library, and search by name or tag. A shared URL serves the GIF directly and stays valid through edits. Deleting the GIF revokes the link.

**Status — phase 2.** Accounts, private uploads (drag and drop or the Upload button, several at once, with a status sheet) and the per-user library work locally. Editing, search and sharing arrive in the next phases of the [delivery plan](docs/plan.md).

## Run it locally

You need Node.js 24 or later, pnpm, and Docker with Compose v2. Check them with:

```sh
sh scripts/doctor.sh
```

Then, from the repository root:

```sh
pnpm install
pnpm run setup   # creates apps/api/.dev.vars, starts Postgres, applies migrations; safe to repeat
pnpm dev         # API on http://localhost:8787, web app on http://localhost:5173
```

Open http://localhost:5173 and create an account. No hosted services, cloud credentials or email inbox are needed.

| URL                                  | What it is                                          |
| ------------------------------------ | --------------------------------------------------- |
| http://localhost:5173                | Web app                                             |
| http://localhost:8787/docs           | API reference (Swagger UI) for the app's own routes |
| http://localhost:8787/openapi.json   | OpenAPI document                                    |
| http://localhost:8787/auth/reference | Authentication endpoints (Better Auth)              |
| http://localhost:8787/health         | Readiness check                                     |

Stop the dev servers with Ctrl+C. `pnpm db:down` stops Postgres and keeps its data. `pnpm db:up` starts it again. Uploaded files are kept by `wrangler dev`'s local R2 simulation in `apps/api/.wrangler/state` (git-ignored). Sample GIFs to drop are in [tests/fixtures](tests/fixtures/README.md).

### Other commands

| Command                            | Does                                                                                      |
| ---------------------------------- | ----------------------------------------------------------------------------------------- |
| `pnpm check`                       | Format check, lint, type checks, tests and production builds                              |
| `pnpm test`                        | Vitest for both apps. API tests need Postgres running and use a throwaway database.       |
| `pnpm db:migrate`                  | Apply pending migrations                                                                  |
| `pnpm generate`                    | Regenerate Worker runtime types                                                           |
| `pnpm db:generate --name <change>` | Create a migration after changing `apps/api/src/db/schema.ts`, then run `pnpm db:migrate` |
| `pnpm fix`                         | Remove unused imports, apply lint fixes and format with Prettier                          |
| `pnpm --filter api fixtures`       | Regenerate the sample files in `tests/fixtures/`                                          |

### Calling the API from another client

Sign up or sign in through `POST /auth/sign-up/email` or `POST /auth/sign-in/email`. Read the `set-auth-token` response header and send it as `Authorization: Bearer <token>`:

```sh
curl -i -X POST http://localhost:8787/auth/sign-up/email \
  -H 'content-type: application/json' \
  -d '{"email":"ada@example.com","password":"correct-horse-1","name":""}'
curl http://localhost:8787/me -H 'authorization: Bearer <token>'
curl -X POST http://localhost:8787/gifs -H 'authorization: Bearer <token>' -F file=@tests/fixtures/sunrise.gif
curl http://localhost:8787/gifs -H 'authorization: Bearer <token>'
```

## Scope notes

- The UI was built from scratch to the brief's layout instead of starting from the sample mockup.
- "10 MB" is enforced as 10,000,000 bytes, the stricter reading.
- Email verification and password reset are not part of the brief. They are planned as an optional later phase.

## Review the design

| Start here                           | What to look for                                                                                                                            |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| [Architecture](docs/architecture.md) | Stack, authentication and authorization, and one file's path from the drop zone to storage and a revocable link.                            |
| [Delivery plan](docs/plan.md)        | The next phase, commands and acceptance checks.                                                                                             |
| [Contributor rules](AGENTS.md)       | How to change the code and verify it. Codex and Antigravity read this file directly. Claude Code imports it through [CLAUDE.md](CLAUDE.md). |

## Five-minute walkthrough once implemented

1. Register locally, sign out and sign back in. Drag files over the main area and check the drop indicator. Drop two GIFs and a text file together. Watch each upload finish independently. Clear the finished rows and confirm the GIFs remain in the library.
2. Click one GIF, rename it and add a unique tag. Use the search bar above the list to find part of its name, then part of the tag. Remove the tag and check the result disappears. Clear the search.
3. Create a link and open it in a private window. Rename the GIF and change its tags. Reload the same link and check that the browser displays the GIF directly.
4. Register a second account in a separate browser session. Its library starts empty. The public link still works.
5. Delete the original GIF as its owner. A fresh request to the shared URL should return HTTP 404.

The submission will include small, redistributable sample files alongside the E2E tests so this walkthrough works from a fresh clone.
