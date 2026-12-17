# Working on GIF Share

Start with README.md for current capabilities. Read docs/plan.md for the active phase and docs/architecture.md for API, data and security decisions. Check the working tree before editing. The plan describes future commands. Confirm they exist before running them.

## Write files in reading order

After imports and essential types, put the main exported component or function first. Let readers see what the file does before the implementation details. Follow it with private helpers in the order the reader encounters them. For example, use `GalleryProps`, then `export function Gallery`, then `function groupByDate` if only Gallery needs it.

Prefer function declarations for helpers called before their definition. Keep dependencies above their first use when module initialization requires it, such as a schema used to construct a route at module scope. Keep helpers that capture component state inside the component. Extract genuinely shared logic into a clearly named module near its callers. Apply this convention to handwritten code and preserve framework-required ordering.

## Keep changes easy to review

- Use strict TypeScript and pnpm workspaces. Keep related UI, API and test files close to the feature. Prefer named functions, explicit inputs and small modules.
- Follow the path from the user action to the route and data access. Introduce a shared package only when callers actually share behavior.
- Define HTTP contracts with `@hono/zod-openapi` route schemas. The web app calls the API through the typed `hc` client. Database types come from the Drizzle schema in `apps/api/src/db/schema.ts`; after changing the schema, run `pnpm db:generate --name <short_description>` to create a migration in `apps/api/drizzle/`, then `pnpm db:migrate` to apply it. Commit the schema change and the migration together. Never edit an applied migration.
- Keep Cloudflare-specific code in `apps/api/src/worker.ts`, `apps/web/worker/index.ts` and adapter files. Feature code depends on interfaces such as `FileStorage`, passed in through `createApp(deps)`.
- Create database clients and the auth instance per request. Never share them across Worker requests.
- Call tools (wrangler, drizzle-kit, the Better Auth CLI, Docker Compose) only through package scripts.
- Authenticate private requests and enforce ownership in every data operation through the feature repository. Keep objects private. Never log bearer tokens, cookies, share URLs or secret keys. Validate bytes and size on the server.
- Use local services and isolated test data. Preserve developer volumes. Keep destructive resets and hosted operations out of normal setup and tests.

## Finish a change

- Run `pnpm fix` when you finish editing. It removes unused imports and applies ESLint and Prettier fixes (no semicolons, 100-character lines) across the repo. Don't fix formatting by hand; if a formatting rule changes, change the config and run `pnpm fix`.
- Run the smallest relevant checks first, then `pnpm check`. Use `pnpm e2e` (once available) for changes crossing the browser, API or storage boundary. Cover the failure path as well as success.
- Keep README instructions executable. Update the plan when a phase passes its checks and architecture notes when a contract changes.
- Report what changed, what ran and any remaining gaps. Keep these instructions in AGENTS.md so every assistant receives the same guidance.
