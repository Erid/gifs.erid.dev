# Architecture

[README](../README.md) · [Infrastructure](infrastructure.md) · [Deploy](deploy.md)

A React single-page app talks to a Hono REST API. The API owns authentication (Better Auth), metadata in Postgres and GIF bytes in private object storage. Any other client, such as a mobile app, can use the same API with bearer tokens and the published OpenAPI document. The API never depends on the web build.

## Stack

| Concern  | Choice                                              | Notes                                                                                                                                               |
| -------- | --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| API      | Hono on Cloudflare Workers                          | Runs under `wrangler dev` locally. The app itself is plain Hono and also runs on Node.                                                              |
| Auth     | Better Auth at `/auth/*`                            | Email/password, hashed passwords, expiring sessions, rate limiting. Browsers use httpOnly cookies, other clients use `Authorization: Bearer`.       |
| Database | Postgres via one `DATABASE_URL`                     | Docker container locally, Neon in production behind Hyperdrive (caching off). Drizzle ORM with committed SQL migrations.                            |
| Files    | `FileStorage` interface, R2 adapter first           | `wrangler dev` simulates R2 on local disk. Another provider (S3) is one new adapter file.                                                           |
| Contract | `@hono/zod-openapi`                                 | Zod schemas validate input and generate `/openapi.json`; Swagger UI at `/docs`. Better Auth documents its routes at `/auth/reference`.              |
| Web      | Vite, React, Tailwind, TanStack Query, React Router | Typed calls through Hono's `hc` client.                                                                                                             |
| Email    | `Mailer` interface                                  | Mailpit (Compose) locally, in E2E and CI; Resend in production; memory in tests. HTTP APIs only: Workers can't speak SMTP. Bodies are never logged. |

Production runs at https://gifs.erid.dev (web) and https://api.gifs.erid.dev (API) on Workers Paid ($5/month), Neon free tier and R2 free tier. The free Workers plan's CPU limit is too small for password hashing. [Infrastructure](infrastructure.md) describes the topology and [Deploy](deploy.md) the release.

## Keep the code independent of the deployment

- **One composition root per runtime.** `apps/api/src/worker.ts` is the only file that knows about Cloudflare. It reads `env`, parses `Config`, creates the adapters (database, storage, mailer) and calls `createApp(deps)`.
- **`createApp(deps)` is runtime-agnostic.** Tests call it on Node with a test database and in-memory storage. A future `src/node.ts` could run the same app in a container with an S3 adapter without touching feature code.
- **Interfaces live next to their callers.** `src/storage/file-storage.ts` holds the interface, and its adapters live in `src/storage/adapters/`; mail and rate limits follow the same layout. No Cloudflare types appear outside `worker.ts` and adapter files.
- **`FileStorage`** has four methods: `put(key, bytes, contentType)`, `get(key)` returning `{ body: ReadableStream, size }` or `null`, `delete(keys)`, where an already missing key counts as success, and `list({ prefix, cursor })` returning one page of `{ key, uploadedAt }` plus the next cursor. `adapters/r2.ts` and `adapters/memory.ts` pass the same contract test (`storage.contract.test.ts`, R2 through wrangler's local platform proxy).
- **Tools run only through package scripts.** wrangler, drizzle-kit, the Better Auth CLI and Docker Compose are called from scripts named by intent (`dev`, `deploy`, `db:migrate`, `services:up`, `auth:schema`). `scripts/setup.sh` and root scripts call those names.
- **Deployment config stays at the edges.** `apps/api/wrangler.jsonc` (local settings at the top level, production in `env.production`), `apps/web/wrangler.jsonc` and the release scripts are never imported by app code. In production `worker.ts` passes Hyperdrive's connection string as the database URL, so the app only ever sees a URL. Replacing wrangler with another deploy tool changes only these files ([what is tied to Cloudflare](infrastructure.md#seams-what-is-tied-to-cloudflare)).
- **Migrations stay additive.** Each deploy applies migrations before the new API goes live, while the previous version still serves. Add tables and nullable columns; remove old ones in a later release.
- **Per-request resources.** Create database clients and the Better Auth instance per request. Workers do not allow sharing I/O objects across requests.

## Authentication and authorization

**Authentication** is Better Auth. The `requireUser` middleware calls `auth.api.getSession({ headers })`, which accepts the session cookie or a bearer token, and sets `c.var.user`. Missing, invalid or expired credentials return 401. A non-browser client reads the token from the `set-auth-token` response header after sign-in and sends it as `Authorization: Bearer <token>`.

**Authorization** is ours and deliberately simple: each user owns their GIFs.

- All GIF data access goes through `features/gifs/lib/repository.ts`. Every function requires `ownerId` and adds it to every select, update and delete.
- Absent and foreign IDs both return 404.
- The browser never reaches Postgres or storage directly. Storage has no public access and its keys never leave the server.
- The `admin` role from Better Auth's admin plugin manages accounts only, at `/admin/accounts` or through `/auth/admin/*`. It cannot read other users' GIFs through the API.
- Cross-user tests prove the isolation.

**Cross-site requests.** Multipart uploads are "simple" requests that CORS does not preflight, so a cookie alone is not proof of intent. `rejectForeignOrigin` (`http/origin-check.ts`) returns 403 `FORBIDDEN_ORIGIN` for any non-GET request whose `Origin` header is present and is not the web origin. Bearer clients send no `Origin` and pass. Better Auth applies its own origin check on `/auth/*`.

## Account management

| Feature                                                   | How                                                                                                                                                                                                                                                                                 |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Admin role: list users, ban, revoke sessions, remove user | Better Auth `admin()` plugin. `pnpm admin:grant <email>` sets the role (`--production` for Neon); it applies to existing sessions at once. Web screen at `/admin/accounts` (`apps/web/src/features/admin/`).                                                                        |
| Change password, list and revoke sessions, delete account | `/settings` (`apps/web/src/features/settings/`): username, password change (signs out other devices), signed-in devices with sign-out, and deletion behind a password dialog. Better Auth built-ins; GIF rows cascade on user deletion and objects follow the storage cleanup path. |
| Forgot/reset password, email verification                 | Better Auth callbacks through `Mailer`. Mailpit inbox locally, Resend in production.                                                                                                                                                                                                |

How the email flows work (`apps/api/src/auth/auth.ts`):

- **Mail never delays a response.** Callbacks hand the message to `waitUntil` and return, so a reset request for an unknown address takes as long as one for a real account, and both answer `{"status":true}`. A failed send is logged with the service's status only; bodies carry tokens.
- **Links are built on the server.** The reset link opens `WEB_ORIGIN/reset-password?token=…`; the page posts the token and new password to `/auth/reset-password`, which signs out every session. The verification link goes to `/auth/verify-email` with a fixed callback of `WEB_ORIGIN/?verified=1` (with `&error=…` when the token is bad), whatever the client asked for.
- **One layout for account email.** `auth/emails.ts` describes each email as content (heading, intro, one action, notes) and renders both the HTML and the plain-text body from it, so they always carry the same link. The HTML uses tables and inline styles. Its Loopshelf header is drawn without images, and the full URL is repeated under the button for clients that drop styles.
- **Verification is soft.** Sign-up sends the link and signs the user in; nothing is blocked while the address is unverified.
- **Deleting an account needs the password.** A `before` hook returns 400 `PASSWORD_REQUIRED` without it, because Better Auth would otherwise accept a recently created session. GIF rows and share links cascade with the user, so links answer 404 at once; stored files go in the hourly orphan sweep.
- **Usernames** come from Better Auth's `username` plugin (migration `0003_usernames`): unique and case-insensitive, 3–30 letters, digits, `_` or `.`. `username` is stored lowercase and `displayUsername` keeps the spelling as typed; a rename that sends only `username` updates both. They are for display only: `/auth/sign-in/username` is disabled. Sign-up requires one (400 `USERNAME_REQUIRED`). Accounts from before usernames have neither, and clients show the part of the email before the "@" (`displayName` in the web app). The web shell never shows the email. Better Auth also requires a `name` column on every user; Loopshelf always sends an empty string and never reads it, so the username is the only name.
- **The admin screen** only adds an interface; Better Auth checks the role on every request. `RequireAdmin` in `routes.tsx` shows other users the not-found page and requests nothing.
  - Search matches the email or the username, chosen beside the box, because `list-users` can't match both at once. Searches stay out of the URL and results leave the cache when the screen closes, as they hold other people's emails.
  - `list-users` answers a failed database query with 200 and an empty list. A real answer repeats `limit`, so one without it is treated as an error.
  - A ban ends every session and blocks sign-in until lifted, but keeps GIFs and shared links. Removing an account cascades like deleting one's own. The confirmations say so.
  - Changes appear once the server has confirmed them, never before, and fail at once while offline rather than running later. Admins can act on other admins, with a warning; the server refuses to ban or remove one's own account.
- **Rate limits.** `/auth/request-password-reset` and `/auth/send-verification-email` allow 3 requests a minute per address, on top of Better Auth's defaults.

## Client flow

The web app has three layers:

| Layer        | Library                                                                                                                          | Job                                                                      |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Transport    | Hono `hc<AppType>` (`credentials: "include"`), Better Auth client for `/auth/*`, one `XMLHttpRequest` upload helper for progress | Send requests, parse responses and the error envelope.                   |
| Server state | TanStack Query                                                                                                                   | In-memory cache, loading and error states, invalidation after mutations. |
| URL state    | React Router (`createBrowserRouter`, one catch-all route around `AppRoutes`)                                                     | Screen, search query, open GIF.                                          |

- Query keys start with the user ID: `["user", userId, "gifs", "list", { search }]` for a search and `["user", userId, "gifs", "detail", id]` for the editor. Invalidating `["user", userId, "gifs"]` refreshes both. Sign-out also clears the cache, so data from one account never appears in another. The one public query, a shared GIF, is keyed `["shared", token]`: it is the same for everyone.
- Search is debounced and keeps the previous results while loading. Responses for an older query are discarded by key.
- Uploads, edits, sharing and deletion are mutations. Lists are cached as the pages loaded so far, and changes write to those pages instead of reloading them, as a refresh fetches every loaded page again. Each finished upload goes first in the whole library, so files appear as they finish; searches reload, as only the server decides what matches. Sharing and stopping set `isShared` on the cached GIF. If a list request was already in flight, it is sent again, because its answer would overwrite the change. Edits are optimistic: every cached list and the detail entry change at once, take the server's version when it answers, and are restored if it refuses. Searches then reload, as a new name or tag can change what they match. The editor dialog stays open until the server answers, so a failed edit keeps its input for correction.
- Unsaved edits are never dropped or published without a decision. Every way out of the editor (Escape, the close button, an outside click, Cancel, browser Back) is a navigation, which `useLeaveGuard` (`features/editor/use-leave-guard.ts`) holds with React Router's `useBlocker` to offer Save, Discard or Keep editing. Edits don't save by themselves, because anyone with a GIF's link would see them half-typed. Text still in the tag field counts as an edit and is saved as a tag; invalid edits can only be corrected or discarded. While a save runs, the editor stays open and its fields are read-only. Unchanged or reverted edits close at once, and Delete doesn't ask, as it can be undone. Reloading or closing the tab shows the browser's own warning, which some mobile browsers skip; drafts are not stored on the device.
- Deletion has no confirmation; it can be undone for 6 seconds (`features/library/deferred-deletes.ts`). The GIF is hidden at once (filtered out of the grid, so refetches cannot bring it back) and the `DELETE` is sent when the window ends, before sign-out, or on `pagehide` with `keepalive`. If the request fails, the GIF reappears with an error toast.
- Errors reach the screen through `describeError` (`api/describe-error.ts`): no response becomes "Can't reach Loopshelf", 429 says how long to wait (CORS exposes `Retry-After`), 503 says the service is busy, other 5xx stay generic, and refusals keep the API's own message. Successes that close a screen (save, copy, stop sharing, delete) confirm with a toast.
- While the browser is offline a banner says so, and queued uploads wait until it is back.
- The cache stays in memory only. Persisting it would keep private metadata on the device after sign-out.

| Route                          | Screen                              |
| ------------------------------ | ----------------------------------- |
| `/sign-in`                     | Sign-in and sign-up form            |
| `/`                            | Library, with search in `?q=`       |
| `/gifs/:id`                    | Editor dialog over the library      |
| `/settings`, `/reset-password` | Account settings and password reset |
| `/admin/accounts`              | Account management, for admins      |
| `/s/:token`                    | Public share page, for anyone       |

`RequireSession` redirects signed-out visitors to `/sign-in`; the share page sits outside it. Static hosting needs an SPA fallback to `index.html`.

### Loading screens on demand

A first visit downloads only what its screen needs. `src/routes.tsx` fetches the signed-in screens on demand, through `onDemand` (`src/lib/on-demand.tsx`):

- The library and the editor come as one file (`features/library/library-screens.ts`), so opening a GIF never waits for code or fails for want of it. Settings and account management are one file each.
- The sign-in and password pages stay in the entry; splitting them saves almost nothing. The share page has to stay there: the Worker renders it with `renderToString`, which can't wait for code to load.
- `RequireSession` starts fetching the screen while the session check runs, so returning visitors don't wait for one and then the other. The next screens then follow in the background: the library while someone fills in the sign-in form, and settings once they are signed in, plus account management for admins. Code that has arrived renders at once, without a loading page.
- `LazyScreen` (`src/components/`) shows "Loading…" until the code arrives. If it can't be loaded, or the screen crashes, it offers a reload. Importing again isn't enough: browsers can remember a failed import, and after a deploy the old file names are gone (the SPA fallback answers them with `index.html`).
- React has its own file (`codeSplitting` in `vite.config.ts`). It changes only when React is upgraded, so returning visitors can reuse it across deploys.

In December 2026 this took the JavaScript needed to show `/sign-in` from 633 to 450 kB (203 to 146 kB gzipped); the library follows in the background. The library needs 626 kB (205 kB gzipped), about as before: most of it is React DOM and Base UI's menus and dialogs. Moving to `createBrowserRouter`, which the editor needs to intercept Back, then added about 59 kB (18 kB gzipped) to every first visit: `/sign-in` now takes 510 kB (166 kB gzipped) and the library 691 kB (227 kB gzipped). `vite build` warns when a file passes 500 kB.

### Server-rendered share page

Share links point at the web app, so the page a visitor opens uses the same components as the rest of it. The web app is a Worker with static assets: every path is a plain file except `/s/*`, which reaches `apps/web/worker/index.ts` first (`run_worker_first`). That file only wires Cloudflare's bindings into `renderSharePage` (`features/share/render-share-page.tsx`), which runs anywhere:

1. It reads `GET /shares/:token` through the typed client, forwarding the visitor's `cf-connecting-ip` so the API's per-address rate limit still applies. In production the request goes through a service binding (Workers on one zone can't reach each other with `fetch`); locally it is plain HTTP to `VITE_API_URL`.
2. It renders the app's own provider tree (`src/app.tsx`) and routes with `StaticRouter` to a string, and fills the built `index.html`: the title and Open Graph tags (escaped) in the head, the markup in `#root`, and the query cache, dehydrated, in a `<script type="application/json" id="ssr-state">` with `<` escaped.
3. `main.tsx` seeds the cache from that block and hydrates instead of rendering from scratch, so the browser shows the same page without fetching again.

Dead links render the same page's "doesn't work anymore" state with a 404. If the API rate-limits (429) or fails, the Worker sends the plain app with that status, and the page fetches and explains the failure itself. The response sends `Content-Security-Policy` with scripts from `'self'` plus the inline theme script by hash, images from `'self'` and the API, `frame-ancestors 'none'`; and `Referrer-Policy: no-referrer`, `X-Robots-Tag: noindex`, `Cache-Control: no-store`.

`@cloudflare/vite-plugin` runs the Worker inside `vite dev` and builds it with `vite build`; `build:production` selects the production environment, which adds the service binding and the custom domain. Vitest and Storybook leave the plugin out.

Distinguish loading, empty library, no matches and request failure. The editor has name, removable tags, Save, Cancel (which asks about unsaved edits), Create or copy link, and Delete with undo. Keep failed edits available for correction.

### UI layer

Components come from shadcn/ui on Base UI primitives, generated into `apps/web/src/components/ui/` by `pnpm --filter web ui:add` and kept as generated apart from small, commented edits. Design tokens are CSS variables in `src/index.css`, with a `.dark` set; text colours are chosen to pass WCAG AA contrast in both themes. `ThemeProvider` stores light, dark or system in `localStorage` (a display preference, not private data), and an inline script in `index.html` applies it before the first paint. Toasts use sonner. Focus moves deliberately: the editor returns focus to its card, a deleted card hands focus to its neighbour or the Upload button.

Storybook (`apps/web/.storybook/`) shows every screen and component with stories beside their components. A read-only fixture API on Storybook's own dev server (`fixture-api.ts`) serves a session, sample GIFs and their bytes from `tests/fixtures/`, so the screen stories run the real routes without mocks or network. Each story runs as a Vitest browser test in Chromium, once per theme, and fails on any axe violation, including in portals such as dialogs and menus.

## Testing

| Layer                        | Runs                                                                                                                | Covers                                                                                                                                                                                                                                                                                                                                                                                                       |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| API unit and route tests     | Vitest on Node, `createApp(deps)` with memory storage and memory rate limits, a throwaway Postgres database per run | Validation, search, editing rules, ownership, sharing, deletion, sweep, rate limits, storage contract (memory and local R2), account email through a memory mailer, mail adapters with a stubbed `fetch`                                                                                                                                                                                                     |
| Web component and hook tests | Vitest with jsdom; the real typed client against a stubbed `fetch`                                                  | Upload queue, drop zone, grid states, search box, editor, optimistic updates and rollback, undo delete, error messages                                                                                                                                                                                                                                                                                       |
| Story tests                  | Vitest browser mode in Chromium, every story in light and dark, through Storybook's fixture API                     | Rendering of every state and screen, interactions in play functions, accessibility (axe) including contrast                                                                                                                                                                                                                                                                                                  |
| End-to-end journeys          | Playwright in Chromium against `wrangler dev` and Vite                                                              | Mixed drops, keyboard upload, the share page and dead links, stop sharing, undo and deletion with separate sessions, a failed save, keyboard focus, a small screen, offline uploads, theme persistence, slow and failed screen loads, account email through Mailpit (confirmation, password reset), username and password changes signing out another device, account deletion, an admin managing an account |

`pnpm e2e` (`tests/e2e/run.ts`) owns its data. It creates a `loopshelf_e2e_…` database and a temporary storage folder, passes them to `wrangler dev` with `--var` and `--persist-to`, and removes both afterwards, keeping Playwright's traces on failure. Its servers use ports 8788 and 5174, and Vite runs in its own `e2e` mode, so it never collides with `pnpm dev`. CI (GitHub Actions) runs `pnpm check` everywhere, the `@smoke` journey on pull requests and every journey on `main`, then deploys `main`.

## Where code lives

| Path                       | Responsibility                                                                                                                             |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `apps/api/src/worker.ts`   | Cloudflare composition root.                                                                                                               |
| `apps/api/src/app.ts`      | `createApp(deps)`: middleware, error handling, routes, OpenAPI.                                                                            |
| `apps/api/src/config.ts`   | Parse and validate configuration.                                                                                                          |
| `apps/api/src/db/`         | Drizzle client and every table, one file each. Migrations live in `apps/api/drizzle/`.                                                     |
| `apps/api/src/auth/`       | Better Auth setup and its emails, `/auth/*` mount, `requireUser`, `GET /me`.                                                               |
| `apps/api/src/features/`   | One folder per feature: `contract.ts` (zod schemas, types, route definitions), `routes.ts` (handlers), tests; larger ones add `lib/`.      |
| `apps/api/src/storage/`    | `FileStorage` interface; R2 and memory adapters in `adapters/`.                                                                            |
| `apps/api/src/rate-limit/` | `RateLimiter` interface, the `rateLimit` middleware; adapters in `adapters/`.                                                              |
| `apps/api/src/mail/`       | `Mailer` interface; Mailpit, Resend and memory adapters in `adapters/`.                                                                    |
| `apps/web/src/api/`        | Everything that talks to the API: typed and auth clients, GIF queries and mutations, error parsing and wording, query keys, upload helper. |
| `apps/web/src/components/` | App shell (header, offline banner, on-demand screens), shared form fields and generated UI primitives (`ui/`).                             |
| `apps/web/worker/`         | Cloudflare entry for the web app: server-renders share pages.                                                                              |
| `apps/web/src/lib/`        | Small shared helpers: formatting, online status.                                                                                           |
| `apps/web/.storybook/`     | Storybook config and the read-only fixture API for stories.                                                                                |
| `apps/web/src/features/`   | Auth, library, upload queue, editor, settings and the share page.                                                                          |
| `tests/e2e/`               | Playwright journeys and small fixtures.                                                                                                    |

Use strict TypeScript in both workspaces. Map database rows to responses explicitly.

## HTTP contract

GIF routes require authentication; share routes are anonymous. `GET /health` is public and returns 200 when the database answers, 503 otherwise. Ownership comes from the authenticated user. Return 401 for missing or invalid credentials and 404 for absent or foreign resources. Errors from our routes use `{"error":{"code":"INVALID_GIF","message":"Choose a valid GIF."}}` with a stable code and a safe message. Use 400 for invalid input, 429 for rate limits and 503 for temporary storage outages. Better Auth routes use Better Auth's own error format, documented at `/auth/reference`.

A GIF item contains `id` (UUID), `name` (string), `tags` (string array), `sizeBytes` (integer), `width` and `height` (pixels, `null` for GIFs uploaded before sizes were recorded) and `createdAt` (UTC ISO timestamp). List responses are one page: `{"items":[...],"nextCursor":"…"}`, where `nextCursor` is `null` on the last page. To get the next page, send it back as `cursor`. Cursors are opaque and record the last GIF's exact `created_at` (microseconds) and `id`, so uploads and deletes between pages never skip or repeat a GIF. `limit` is 1–100, default 50. Items also carry `isShared` (boolean); the link itself is never in an item. Upload and edit return the item directly. Sharing returns `{"url":"https://gifs.example.org/s/…"}`, a page on the web app.

Use multipart field `file` exactly once. Start with the filename stripped of path components and an empty tag list. PATCH accepts one or both of `name` and `tags`; omitted fields keep their values. Trim names and require 1–255 characters. Accept up to 20 tags of up to 50 characters each after trimming. Preserve the first spelling of case-insensitive duplicates. Reject unknown fields. Validate on the server and mirror the rules in the editor.

| Method and path                                                                                                                                                                                                          | Result                                                                                                                                                                                                        |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /auth/sign-up/email`, `POST /auth/sign-in/email`, `POST /auth/sign-out`, `GET /auth/get-session`                                                                                                                   | Better Auth. See `/auth/reference`.                                                                                                                                                                           |
| `POST /auth/request-password-reset`, `POST /auth/reset-password`, `GET /auth/verify-email`, `POST /auth/send-verification-email`, `POST /auth/delete-user`, `POST /auth/is-username-available`, `POST /auth/update-user` | Better Auth, configured as described in [account management](#account-management).                                                                                                                            |
| `GET /me`                                                                                                                                                                                                                | 200 with `{"user":{"id","email","username","displayName"}}`: `username` as its owner spelled it (null for accounts from before usernames), `displayName` the username or the part of the email before the "@" |
| `GET /gifs?search=cat&cursor=…&limit=50`                                                                                                                                                                                 | 200 with the owner's matching items, newest first                                                                                                                                                             |
| `POST /gifs`                                                                                                                                                                                                             | One multipart file. 201 with the saved item, 413 for excess size, 415 for invalid GIF content                                                                                                                 |
| `GET /gifs/:id`                                                                                                                                                                                                          | 200 with one of the owner's items (the editor after a refresh)                                                                                                                                                |
| `GET /gifs/:id/content`                                                                                                                                                                                                  | 200 with private GIF bytes for the owner                                                                                                                                                                      |
| `PATCH /gifs/:id`                                                                                                                                                                                                        | 200 with the updated item. An empty tag array clears tags. Blank names and unknown fields return 400                                                                                                          |
| `DELETE /gifs/:id`                                                                                                                                                                                                       | 204 once the item and its share link are inaccessible                                                                                                                                                         |
| `POST /gifs/:id/share-link`                                                                                                                                                                                              | 200 with the same URL on repeated or concurrent requests                                                                                                                                                      |
| `DELETE /gifs/:id/share-link`                                                                                                                                                                                            | 204; the old link returns 404 and sharing again creates a new URL                                                                                                                                             |
| `GET /shares/:token`                                                                                                                                                                                                     | Anonymous. The shared GIF for the web app's share page: `name`, `tags`, `width`, `height`, and absolute `imageUrl` and `downloadUrl`; 404 for an unknown or revoked link                                      |
| `GET /s/:token/image.gif`                                                                                                                                                                                                | Anonymous. The GIF's bytes; with `?download`, as an attachment named after the GIF. 404 for an unknown or revoked link                                                                                        |
| `GET /openapi.json`, `GET /docs`                                                                                                                                                                                         | API description and Swagger UI                                                                                                                                                                                |

## Trace an upload

1. The drop zone highlights while files hover over the library. Dropping files and the keyboard-accessible picker feed one queue. Each entry has its own ID, so duplicate filenames work. At most three requests run at once. The queue (`features/upload/upload-queue.ts`) is a small framework-free store that React reads through `useSyncExternalStore`. It owns concurrency and per-upload abort controllers, which a reducer could not hold.
2. The collapsible bottom sheet shows queued, uploading with percentage, processing, uploaded and failed. Finished rows stay until cleared. Client-side rejections also get a failed row. "Clear finished" removes successes and failures and keeps active work. Sign-out resets the queue.
3. The API enforces **10,000,000 bytes per file**, including the boundary. `bodyLimit` stops larger request bodies before parsing, and the file size is checked again after parsing. It rejects missing or extra files (400), then malformed or truncated GIFs and disguised formats (415) with a structural parser (`validate-gif.ts`) that walks every block without decoding pixels. It allows at most 8192 px per side and 10,000 frames. Names and MIME headers are untrusted.
4. The API writes the bytes to storage under an opaque key (`gifs/<random UUID>`), then saves metadata. A storage failure returns 503 `STORAGE_UNAVAILABLE`. If the insert fails, it deletes the object. A scheduled sweep removes objects with no row.
5. The API returns the saved item and the client adds it to the top of the cached library (and reloads an open search). Private bytes are served with `Cache-Control: private, no-store` and `X-Content-Type-Options: nosniff`. The SPA shows them with a plain `<img src="{API}/gifs/:id/content">`: web and API are same-site (localhost, or subdomains of one domain in production), so the browser sends the session cookie with the image request. Bearer clients send their header. No blobs or object URLs to manage.

## Data and access

One row per GIF: UUID, owner ID referencing the auth user (cascade on delete), immutable unique storage key, display name, text array of tags, byte count, pixel width and height (read by the validator; nullable for older rows), creation time and nullable unique share token. Index owner and creation time. Trim edits, discard blank tags and deduplicate. Keep the token and storage key out of list and edit responses.

Search scopes by owner first, then tests whether the lowercased input occurs in the lowercased name or in any single tag, using a literal substring operation. Empty input lists everything the caller owns. Percent and underscore are literal.

## Share and delete

On the first share request, generate 32 cryptographically random bytes encoded as URL-safe text. Set the token atomically if absent and return the stored value. Build links from the web origin (`WEB_ORIGIN`) and image URLs from the API's public origin. Editing metadata leaves the key and token intact.

Every public request resolves the token against live metadata. The share URL (`/s/:token`) opens the web app's [server-rendered share page](#server-rendered-share-page): the GIF, its name and tags, "Open image" and "Download" links, and Open Graph tags so chat apps show a preview. Sharing therefore also reveals the GIF's name, which its owner chose. The page reads `GET /shares/:token`; the bytes come from the API at `/s/:token/image.gif`, streamed with `Content-Type: image/gif`, `Cache-Control: no-store` and `X-Content-Type-Options: nosniff`. Browsers ignore the `download` attribute on another origin's links, so `?download` adds `Content-Disposition: attachment` with the GIF's name: an ASCII fallback with quotes, backslashes and control characters replaced, and the exact name in `filename*`. Both API routes answer dead links with the JSON 404 envelope and share the per-address rate limit. Never log the token. "Stop sharing" clears the token; sharing again generates a new one.

Deleting removes the owner-scoped row first, so the link fails immediately, even if storage is down. The API then deletes the object as a best effort. An already missing object counts as success. Account deletion follows the same path through the cascade.

**Orphan sweep.** A Cron Trigger (`17 * * * *` in `wrangler.jsonc`) calls the Worker's `scheduled` handler, which runs `sweepOrphanedObjects` (`features/gifs/lib/sweep.ts`). It pages through objects under `gifs/`, skips any younger than one hour (an upload stores bytes a moment before its row exists), asks the repository which keys still have rows and deletes the rest. Locally, `pnpm --filter api sweep` triggers it against `pnpm dev`.

## Rate limits

`RateLimiter` (`src/rate-limit/`) has one method, `limit(key)`, and `rateLimit(name, keyOf)` (`rate-limit/middleware.ts`) applies it to a route, returning 429 `RATE_LIMITED` with `Retry-After: 60`. CORS exposes `Retry-After` so the web app can say how long to wait.

| Limit         | Key                | Production setting                     |
| ------------- | ------------------ | -------------------------------------- |
| `uploads`     | Signed-in user ID  | 60 per minute (`UPLOAD_LIMITER`)       |
| `publicLinks` | `cf-connecting-ip` | 120 per minute (`PUBLIC_LINK_LIMITER`) |

In production the adapter is Cloudflare's rate-limiting binding, configured in `wrangler.jsonc` and simulated by `wrangler dev`. It counts per Cloudflare location and agrees only eventually, and windows are 10 or 60 seconds: good for abuse protection, not for exact quotas. Tests use an in-memory adapter. A Postgres or Durable Object adapter can replace it without touching routes. Better Auth rate-limits `/auth/*` separately.
