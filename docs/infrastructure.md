# Infrastructure

[README](../README.md) · [Architecture and API](architecture.md) · [Deploy](deploy.md)

What runs in production, why each piece is there, and what would change if we moved to another deploy tool or host. The step-by-step setup and release commands are in [deploy.md](deploy.md).

## Production at a glance

```text
Browser ──► gifs.erid.dev        Worker with static assets (the SPA); renders /s/* share pages
   │             │
   │             └─ service binding API ─┐
   │                                     ▼
   └──────► api.gifs.erid.dev    Worker running the Hono API
                 │  ├─ R2 bucket gif-share-gifs           private GIF bytes
                 │  ├─ rate-limit bindings                uploads, public links
                 │  └─ Cron Trigger, hourly               orphan sweep
                 └──► Hyperdrive gif-share-db ──► Neon Postgres
```

Cost: Workers Paid ($5/month) covers both Workers, Hyperdrive and the rate limiters. Neon and R2 stay on their free tiers at this scale.

## Why each piece

- **Two Workers on subdomains of one domain.** The SPA and the API both use paths such as `/gifs/:id`, so they live on separate hosts rather than one. Both are under `erid.dev`, so the browser treats them as same-site: the session cookie is first-party and plain `<img>` tags can load private GIFs with it. The API's CORS and origin checks allow exactly `https://gifs.erid.dev`.
- **A web Worker for share pages.** Share links point at `gifs.erid.dev/s/<token>`, rendered on the server with the app's own components so link previews and the first paint need no script. Every other path is a static file, served without running the Worker (`run_worker_first: ["/s/*"]`). The Worker reads the GIF from the API through a **service binding**: Workers on one zone can't call each other with `fetch`, and the binding stays inside Cloudflare. It forwards the visitor's `cf-connecting-ip`, which visitors can't set themselves, so the API's rate limit still counts per visitor. Calls through a service binding aren't billed as extra requests.
- **Workers Paid.** Better Auth hashes passwords with scrypt, which needs more CPU time per request than the free plan allows.
- **Neon.** Managed Postgres with a free tier and a plain connection string, so the app uses the same `pg` driver and Drizzle migrations as locally.
- **Hyperdrive.** A Worker can't keep database connections open between requests, so without Hyperdrive every request would open a new TCP and TLS connection to Neon. That costs several round trips before the first query runs. Hyperdrive keeps a pool of open connections near Neon, and the Worker connects to it quickly. Query caching is **disabled**. Otherwise, repeated reads could be answered from a cache for up to a minute: a deleted GIF's link would keep working, and a revoked session would still be accepted.
- **Smart Placement.** Every request makes several queries in a row, so the API Worker runs near the database rather than near each visitor.
- **R2.** Object storage with no egress fees. The bucket has no public access; bytes leave only through the API's authenticated or share-link routes.
- **Resend.** Sends account email (confirmation and password reset) over HTTPS from `mail.erid.dev`; Workers can't open SMTP connections. The key can only send from that domain.
- **Cloudflare rate limiting.** A binding with no extra service to run. It's approximate (counted per location), which is enough for abuse protection. See [rate limits](architecture.md#rate-limits).

## Secrets and where they live

| Value                      | Stored                                                                                       | Who can read it                                                      |
| -------------------------- | -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `BETTER_AUTH_SECRET`       | Cloudflare Worker secret                                                                     | Only the running Worker                                              |
| Neon connection string     | Hyperdrive config (encrypted), `apps/api/.prod.vars`, GitHub `production` environment secret | Hyperdrive; your machine and the deploy job, for migrations          |
| `RESEND_API_KEY`           | Cloudflare Worker secret, copied by bootstrap from `apps/api/.prod.vars`                     | The running Worker; your machine                                     |
| Hyperdrive ID, bucket name | `apps/api/wrangler.jsonc` (committed)                                                        | Anyone; useless outside the account                                  |
| Users' sessions and tokens | Neon `session` table                                                                         | The API                                                              |
| Cloudflare API token       | GitHub `production` environment secret                                                       | The deploy job on `main`; can deploy Workers, not read their secrets |

The repository holds no production secret. In CI, only the deploy job sees secrets: GitHub hands the `production` environment to `main` alone, so pull requests, forks included, never reach them.

## Seams: what is tied to Cloudflare

The application doesn't know where it runs. Runtime-specific code is limited to a few files:

| Concern            | Cloudflare-specific file                                   | App code depends on             |
| ------------------ | ---------------------------------------------------------- | ------------------------------- |
| Entry point, cron  | `apps/api/src/worker.ts`                                   | `createApp(deps)`               |
| Share page server  | `apps/web/worker/index.ts`                                 | `renderSharePage(deps)`         |
| Database URL       | `readConfig` in `worker.ts` (Hyperdrive or `DATABASE_URL`) | a connection string in `Config` |
| File storage       | `apps/api/src/storage/adapters/r2.ts`                      | `FileStorage`                   |
| Rate limiting      | `apps/api/src/rate-limit/adapters/cloudflare.ts`           | `RateLimiter`                   |
| Resources, domains | `apps/api/wrangler.jsonc`, `apps/web/wrangler.jsonc`       | nothing                         |
| Release commands   | `scripts/deploy.sh`, `release.sh`, `release-bootstrap.sh`  | nothing                         |

**Switching the deploy tool (for example to SST):** add an `sst.config.ts` declaring the same two Workers, bucket, Hyperdrive config, rate limits, cron and domains. Then make `scripts/deploy.sh` call `sst deploy` instead of the two `wrangler deploy` steps, and drop `env.production` from `apps/api/wrangler.jsonc`, keeping the top level for `wrangler dev`. Application code, migrations and tests don't change. We chose wrangler alone for now because it already describes every binding, and `wrangler dev` runs the same file locally. SST would describe them a second time and add its own state.

**Leaving Cloudflare (for example Node on a container host):** write a Node entry point next to `worker.ts` that builds `createApp` with an S3 `FileStorage`, a Postgres or Redis `RateLimiter`, a scheduler that calls `sweepOrphanedObjects`, and a regular `DATABASE_URL` (Neon's pooled host works there). Routes, auth, the repository and the web app stay as they are. The web app needs a new `VITE_API_URL` and a small server for `/s/*` that calls `renderSharePage` with a plain `fetch` and the built `index.html`, serving every other path as a file.
