# GIF Share

A private GIF library with opt-in public links. Sign in with email and password, drop several GIFs onto the library, and search by name or tag. A shared URL opens a small page with the GIF and a link preview, and stays valid through edits. Deleting the GIF revokes the link.

**Live at https://gifs.erid.dev** (API at https://api.gifs.erid.dev).

**Status — complete.** Every phase in the [delivery plan](docs/plan.md) has passed its exit check. Accounts with usernames, email confirmation, password reset by email and a settings page (username, password, signed-in devices, account deletion); private uploads (drag and drop or the Upload button, several at once, with a status sheet), search by name or tag, editing names and tags, public links (with "Stop sharing") and deletion work locally, with account email caught by a local Mailpit inbox. The UI uses shadcn/ui on Base UI with light and dark themes, readable error messages, undo for deletion, an offline banner and a server-rendered share page. Playwright journeys, Storybook story tests and GitLab CI cover them. The same build runs in production on Cloudflare Workers with Neon Postgres, deployed with one command.

## Demo video

A recorded tour of the finished app: [docs/demo/demo.mp4](docs/demo/demo.mp4) (about 3 minutes). GitLab plays it inline below; if it doesn't play, download it from that link.

![GIF Share demo](docs/demo/demo.mp4)

The recording has some visual artifacts caused by the screen recorder, not by the app. To try the app yourself, use the [live site](https://gifs.erid.dev) and the [five-minute walkthrough](#five-minute-walkthrough) below.

## Run it locally

You need Node.js 24 or later, pnpm, and Docker with Compose v2. Check them with:

```sh
sh scripts/doctor.sh
```

Then, from the repository root:

```sh
pnpm install
pnpm run setup   # creates apps/api/.dev.vars, starts Postgres and Mailpit, applies migrations, installs the
                 # Playwright test browser; safe to repeat
pnpm dev         # API on http://localhost:8787, web app on http://localhost:5173
```

Open http://localhost:5173 and create an account. No hosted services or cloud credentials are needed: account email (confirmation and password reset links) goes to the local Mailpit inbox at http://localhost:8025.

| URL                                  | What it is                                          |
| ------------------------------------ | --------------------------------------------------- |
| http://localhost:5173                | Web app                                             |
| http://localhost:8787/docs           | API reference (Swagger UI) for the app's own routes |
| http://localhost:8787/openapi.json   | OpenAPI document                                    |
| http://localhost:8787/auth/reference | Authentication endpoints (Better Auth)              |
| http://localhost:8787/health         | Readiness check                                     |
| http://localhost:8025                | Mailpit: the local inbox for account email          |

Stop the dev servers with Ctrl+C. `pnpm services:down` stops Postgres and Mailpit; Postgres keeps its data, Mailpit's inbox is emptied. `pnpm services:up` starts them again. Uploaded files are kept by `wrangler dev`'s local R2 simulation in `apps/api/.wrangler/state` (git-ignored). Sample GIFs to drop are in [tests/fixtures](tests/fixtures/README.md).

### Other commands

| Command                            | Does                                                                                            |
| ---------------------------------- | ----------------------------------------------------------------------------------------------- |
| `pnpm check`                       | Format check, lint, type checks, tests, story tests and production builds                       |
| `pnpm test`                        | Vitest for both apps. API tests need Postgres running and use a throwaway database.             |
| `pnpm --filter web storybook`      | Storybook on http://localhost:6006, with sample data and no API needed                          |
| `pnpm --filter web test:stories`   | Every story in Chromium, light and dark, failing on accessibility violations                    |
| `pnpm db:migrate`                  | Apply pending migrations                                                                        |
| `pnpm generate`                    | Regenerate Worker runtime types                                                                 |
| `pnpm db:generate --name <change>` | Create a migration after changing `apps/api/src/db/schema.ts`, then run `pnpm db:migrate`       |
| `pnpm fix`                         | Remove unused imports, apply lint fixes and format with Prettier                                |
| `pnpm --filter api fixtures`       | Regenerate the sample files in `tests/fixtures/`                                                |
| `pnpm --filter api sweep`          | Run the hourly orphan sweep now, against a running `pnpm dev`                                   |
| `pnpm admin:grant <email>`         | Make an existing local account an admin (`--production` for Neon). Admin endpoints are API-only |
| `pnpm e2e`                         | Playwright journeys in Chromium against isolated data (see below)                               |
| `pnpm e2e --grep @smoke`           | Only the quick smoke journey, as merge requests run it                                          |
| `pnpm release`                     | Check, migrate Neon and deploy both apps to production ([deploy guide](docs/deploy.md))         |
| `pnpm release:bootstrap`           | One-time Cloudflare setup for production; safe to repeat                                        |

### Calling the API from another client

Sign up or sign in through `POST /auth/sign-up/email` or `POST /auth/sign-in/email`. Read the `set-auth-token` response header and send it as `Authorization: Bearer <token>`:

```sh
curl -i -X POST http://localhost:8787/auth/sign-up/email \
  -H 'content-type: application/json' \
  -d '{"email":"ada@example.com","password":"correct-horse-1","name":""}'
curl http://localhost:8787/me -H 'authorization: Bearer <token>'
curl -X POST http://localhost:8787/gifs -H 'authorization: Bearer <token>' -F file=@tests/fixtures/sunrise.gif
curl http://localhost:8787/gifs -H 'authorization: Bearer <token>'
curl -X PATCH http://localhost:8787/gifs/<id> -H 'authorization: Bearer <token>' \
  -H 'content-type: application/json' -d '{"name":"Sunrise","tags":["sky"]}'
curl -X POST http://localhost:8787/gifs/<id>/share-link -H 'authorization: Bearer <token>'
curl -i <url from the previous response>   # anonymous: the web app's share page
curl http://localhost:8787/shares/<token>   # anonymous: what that page shows, as JSON
```

### End-to-end tests

`pnpm e2e` needs Postgres and Mailpit running (`pnpm services:up`) and nothing else. It never touches your data:

- It creates a throwaway database (`gifshare_e2e_…`) and a temporary storage folder, and removes both when it finishes, pass or fail.
- It starts its own API on port 8788 and web app on 5174, so `pnpm dev` can keep running.
- When a journey fails, its trace, screenshot and video stay in `tests/e2e/test-results/`. Open the report with `pnpm exec playwright show-report tests/e2e/playwright-report`, or one trace with `pnpm exec playwright show-trace <path>/trace.zip`.

GitLab CI (`.gitlab-ci.yml`) runs `pnpm check` on every merge request and on `main`, the smoke journey on merge requests and every journey on `main`.

## Production

| URL                               | What it is                                 |
| --------------------------------- | ------------------------------------------ |
| https://gifs.erid.dev             | Web app                                    |
| https://api.gifs.erid.dev/docs    | API reference                              |
| https://api.gifs.erid.dev/health  | Readiness check (also checks the database) |
| `https://gifs.erid.dev/s/<token>` | Public share pages                         |

Both apps run on Cloudflare Workers: the web app as static assets plus a small Worker that server-renders share pages, the API with R2, rate limiting, an hourly cron and Hyperdrive in front of Neon Postgres. Deploys run from a maintainer's machine with `pnpm release`; the repository and CI hold no production secrets. [Infrastructure](docs/infrastructure.md) explains each piece and what is tied to Cloudflare. [Deploy](docs/deploy.md) has the one-time setup, the release steps and operations.

## Scope notes

- The UI was built from scratch to the brief's layout instead of starting from the sample mockup.
- "10 MB" is enforced as 10,000,000 bytes, the stricter reading.
- Usernames, email confirmation, password reset and the settings page go beyond the brief. Confirmation is soft: unconfirmed accounts work normally and see a banner. The interface shows usernames, never email addresses, except to their owner in Settings.

## Review the design

| Start here                               | What to look for                                                                                                                            |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| [Architecture](docs/architecture.md)     | Stack, authentication and authorization, and one file's path from the drop zone to storage and a revocable link.                            |
| [Infrastructure](docs/infrastructure.md) | Production topology, why Hyperdrive, where secrets live, and what is tied to Cloudflare.                                                    |
| [Delivery plan](docs/plan.md)            | The phases as delivered, with their commands, acceptance checks and findings.                                                               |
| [Contributor rules](AGENTS.md)           | How to change the code and verify it. Codex and Antigravity read this file directly. Claude Code imports it through [CLAUDE.md](CLAUDE.md). |

## Five-minute walkthrough

Run these steps on the [live app](https://gifs.erid.dev) or locally at http://localhost:5173.

1. Register, sign out and sign back in. Drag files over the main area and check the drop indicator. Drop two GIFs and a text file together. Watch each upload finish independently. Clear the finished rows and confirm the GIFs remain in the library.
2. Click one GIF, rename it and add a unique tag. Use the search bar above the list to find part of its name, then part of the tag. Remove the tag and check the result disappears. Clear the search.
3. Create a link and open it in a private window. Rename the GIF and change its tags. Reload the same link and check that the page shows the new name.
4. Register a second account in a separate browser session. Its library starts empty. The public link still works.
5. In Settings, change the username and see the header follow.
6. Switch to the dark theme from the account menu and reload. Delete the original GIF as its owner, then press Undo in the toast: it comes back. Delete it again and wait for the toast to close. Reload the shared URL: it shows a "This link doesn’t work anymore" page with HTTP 404.

Sample GIFs for the walkthrough, including a disguised text file and a truncated GIF, are in [tests/fixtures](tests/fixtures/README.md). `pnpm e2e` automates these steps, and also deletes an account from Settings and checks its links stop working.

### Account email (optional)

Email confirmation and password reset are extras beyond the brief, unconfirmed accounts work normally. On the live app the mail arrives in your real inbox. Locally it goes to Mailpit:

1. Open http://localhost:8025 and follow the "Confirm your GIF Share email" link. The library confirms it and the banner goes.
2. Sign out, choose "Forgot password?", and set a new password from the emailed link.
