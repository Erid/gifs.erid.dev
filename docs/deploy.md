# Deploy

[README](../README.md) · [Architecture and API](architecture.md) · [Infrastructure](infrastructure.md)

Production runs on Cloudflare with a Neon Postgres database. [Infrastructure](infrastructure.md) explains why each piece is there and what is tied to Cloudflare:

| Part     | Where                                 | Configured in                                         |
| -------- | ------------------------------------- | ----------------------------------------------------- |
| Web app  | `https://gifs.erid.dev`               | `apps/web/wrangler.jsonc`, `apps/web/.env.production` |
| API      | `https://api.gifs.erid.dev`           | `env.production` in `apps/api/wrangler.jsonc`         |
| Database | Neon, reached through Hyperdrive      | `apps/api/.prod.vars` (your machine only)             |
| Files    | R2 bucket `gif-share-gifs`, private   | `apps/api/wrangler.jsonc`                             |
| Email    | Resend, from `no-reply@mail.erid.dev` | `MAIL_FROM` in `env.production`; key in `.prod.vars`  |

Every push to `main` deploys through GitHub Actions once its checks pass ([continuous deployment](#continuous-deployment)). `pnpm release` runs the same deploy from your machine. Cloudflare resource names (`gif-share-api`, `gif-share-web`, `gif-share-gifs`, `gif-share-db`) predate the Loopshelf name and stay as they are: renaming them would create new resources.

No secret is stored in the repository. The GitHub `production` environment holds a Cloudflare API token and the Neon connection string for the deploy job; the app's own secrets (`BETTER_AUTH_SECRET`, `RESEND_API_KEY`) stay Worker secrets in Cloudflare.

## One-time setup

1. **Cloudflare.** The account must be on Workers Paid ($5/month): password hashing needs more CPU time than the free plan allows. The `erid.dev` zone must be in the same account. Wrangler creates both hostnames as custom domains, with no DNS records to add by hand.
2. **Sign in.** Run `pnpm --dir apps/api exec wrangler login` and approve in the browser.
3. **Resend.** Add the sending domain `mail.erid.dev` and add the DNS records Resend shows to the `erid.dev` zone in Cloudflare; wait until Resend marks the domain verified. Create an API key with sending access to that domain only. Production sends as `Loopshelf <no-reply@mail.erid.dev>` (`MAIL_FROM` in `env.production` in `apps/api/wrangler.jsonc`); change it there if you use another domain.
4. **Neon.** Create a project named `gif-share` in the AWS region closest to you; the free plan is enough. Under **Connect**, turn **Connection pooling** off and copy the connection string. Hyperdrive does the pooling, and Neon's pooled (`-pooler`) host does not work behind it.
5. **Local production settings.** Copy `apps/api/.prod.vars.example` to `apps/api/.prod.vars`, paste the connection string as `DATABASE_URL` and the Resend key as `RESEND_API_KEY`. The file is git-ignored and never leaves your machine; only bootstrap copies values out of it, into Cloudflare.
6. **Create the Cloudflare resources.** Run `pnpm release:bootstrap`. It creates the R2 bucket, the Hyperdrive config `gif-share-db` (query caching disabled) and a random `BETTER_AUTH_SECRET`, and stores `RESEND_API_KEY` as a Worker secret, skipping anything that already exists. It prints the Hyperdrive ID. `wrangler deploy` refuses to publish the API while either secret is missing.
7. **Commit the Hyperdrive ID.** Replace the placeholder ID in `env.production.hyperdrive` in `apps/api/wrangler.jsonc` with the printed one, and commit it. It is not a secret.

## Continuous deployment

`.github/workflows/ci.yml` runs `check` and `e2e` on every pull request and push. On `main`, once both pass, the `deploy` job runs `pnpm release:deploy` (`scripts/deploy.sh`): the same migrate, deploy and smoke-check steps as `pnpm release` below. Deploys never overlap and are never cancelled midway, so a migration always finishes. One-time setup, after the [one-time setup](#one-time-setup) above:

1. **Cloudflare API token.** In the Cloudflare dashboard, under **My Profile → API Tokens**, create a token from the **Edit Cloudflare Workers** template. Limit **Account Resources** to your account and **Zone Resources** to `erid.dev`. Note the account ID shown on the Workers overview page.
2. **GitHub environment.** Create the `production` environment and allow only `main` to deploy to it:

   ```sh
   gh api -X PUT repos/Erid/gifs.erid.dev/environments/production \
     -F 'deployment_branch_policy[protected_branches]=false' \
     -F 'deployment_branch_policy[custom_branch_policies]=true'
   gh api -X POST repos/Erid/gifs.erid.dev/environments/production/deployment-branch-policies \
     -f name=main -f type=branch
   ```

3. **Secrets.** Each command prompts for the value, so it never lands in your shell history:

   ```sh
   gh secret set CLOUDFLARE_API_TOKEN --env production
   gh secret set CLOUDFLARE_ACCOUNT_ID --env production
   gh secret set DATABASE_URL --env production   # Neon's direct string, as in apps/api/.prod.vars
   ```

Without these secrets the deploy job stops at its first check, before migrating or deploying anything. Follow a run with `gh run watch`.

## Release from your machine

```sh
pnpm services:up   # pnpm check runs the tests against local Postgres
pnpm release
```

`pnpm release` refuses to run with uncommitted changes, runs `pnpm check`, then hands over to `scripts/deploy.sh`, which the deploy job runs too. That script refuses the placeholder Hyperdrive ID, a missing or pooled `DATABASE_URL` or a wrangler that isn't signed in to Cloudflare, then:

1. applies pending migrations to Neon over the direct connection string;
2. deploys the API (`wrangler deploy --env production`);
3. builds the web app against `https://api.gifs.erid.dev` (`build:production`, which adds the service binding to the API Worker) and deploys it. The API goes first, because the web Worker binds to it;
4. checks `https://api.gifs.erid.dev/health`, that `https://gifs.erid.dev/` returns the app, and that a made-up share link returns the server-rendered dead-link page with a 404, which needs the web Worker and its binding to work.

On the first release, Cloudflare issues each custom domain's certificate a few minutes after the deploy. The API host took about five minutes: until then, requests fail with a TLS handshake error, and the check keeps retrying for about six minutes.

Migrations run before the new API code goes live, and the API that is still running keeps serving during that time. Write migrations that the previous release can live with: add tables and nullable columns, and remove old ones in a later release.

## Operate

- **Logs.** `pnpm --dir apps/api exec wrangler tail --env production` streams API logs, including the hourly "Orphan sweep finished" line. `pnpm --dir apps/web exec wrangler tail gif-share-web` streams the share-page Worker's.
- **Roll back.** `pnpm --dir apps/api exec wrangler rollback --env production` (API) or `pnpm --dir apps/web exec wrangler rollback` (web) returns to the previous version. Migrations are not rolled back, which is why they stay additive.
- **Grant the first admin.** Sign up on the site, then run `pnpm admin:grant --production you@example.com`. It reads Neon's connection string from `apps/api/.prod.vars` only. Admin endpoints (`/auth/admin/*`) are API-only; see `/auth/reference`.
- **Rotate the Neon password.** Reset it in Neon, update `apps/api/.prod.vars`, then run the `hyperdrive update` command that `pnpm release:bootstrap` prints.
- **Replace the Resend key.** Create a new key in Resend, put it in `apps/api/.prod.vars`, run `pnpm --dir apps/api exec wrangler secret delete RESEND_API_KEY --env production`, then `pnpm release:bootstrap`. Revoke the old key in Resend afterwards.
- **Rotate the auth secret.** `openssl rand -base64 32 | pnpm --dir apps/api exec wrangler secret put BETTER_AUTH_SECRET --env production`. Every user is signed out.
