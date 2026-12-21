# Working on Loopshelf

Start with README.md for current capabilities and docs/architecture.md for API, data and security decisions. Check the working tree before editing.

## Write files in reading order

After imports and essential types, put the main exported component or function first. Let readers see what the file does before the implementation details. Follow it with private helpers in the order the reader encounters them. For example, use `GalleryProps`, then `export function Gallery`, then `function groupByDate` if only Gallery needs it.

Prefer function declarations for helpers called before their definition. Keep dependencies above their first use when module initialization requires it, such as a schema used to construct a route at module scope. Keep helpers that capture component state inside the component. Extract genuinely shared logic into a clearly named module near its callers. Apply this convention to handwritten code and preserve framework-required ordering.

## Project layout

Put new code where its kind already lives, so every folder means one thing.

- **Ports and adapters (API).** A service the runtime provides gets a folder with its interface (`storage/file-storage.ts`) and its implementations in `adapters/` (`storage/adapters/r2.ts`, `memory.ts`). Middleware for a port sits beside the interface (`rate-limit/middleware.ts`). `worker.ts` picks the adapters.
- **Tables (API).** Every Drizzle table lives in `src/db/`, one file per area (`auth-schema.ts`, `gifs-schema.ts`), re-exported by `db/schema.ts`. Only the feature's repository queries its table.
- **Contracts (API).** Each route module is a pair: `contract.ts` holds the zod schemas, the types inferred from them and the `createRoute` definitions; `routes.ts` holds only the handlers. Describe error responses with `errorResponse(description)` from `http/errors.ts`.
- **Feature folders (API).** The root of `src/features/<feature>/` is its interface: `contract.ts`, `routes.ts`, their HTTP tests and any limits shared with the web app. New handlers go in `routes.ts`. Helpers, the repository and scheduled jobs go in `lib/`, with unit tests beside the file they cover (`gifs/lib/sweep.ts`, `sweep.test.ts`). Keep a feature with only a few files flat, like `health/` and `share/`; add `lib/` when supporting files start to hide the contract and routes. Another feature may import from a feature's `lib/`, but reaches its table only through its repository.
- **One source per type.** Infer types from zod (`z.infer`) or Drizzle (`$inferSelect`), and in the web app from the `hc` client (`InferResponseType`). Never restate a shape by hand. Limits both apps enforce live in the API without imports (`features/gifs/limits.ts`) and the web app imports them as `api/gif-limits`.
- **Server access (web).** `src/api/` holds everything that talks to the API: the typed and auth clients, error helpers and hooks several features use (`gif-queries.ts`, `gif-mutations.ts`). A hook only one feature uses stays in that feature (`settings/use-sessions.ts`).
- **Shared UI (web).** Components used by several features go in `src/components/`; generated shadcn/ui primitives in `components/ui/` stay as generated.
- **File names (web).** PascalCase `.tsx` for a file whose main export is a component, `use-*.ts` for a single hook, kebab-case for everything else, including `api/` files that group several hooks. Entry files (`main.tsx`, `app.tsx`, `routes.tsx`) and `components/ui/` are lowercase.
- **Imports.** In the web app, import across folders through `@/` and within a folder through `./`; ESLint enforces it. Test helpers in `apps/web/test/` are imported relatively. The API uses relative imports, because Node scripts, drizzle-kit and the Better Auth CLI do not read tsconfig paths.

## Keep changes easy to review

- Use strict TypeScript and pnpm workspaces. Keep related UI, API and test files close to the feature. Prefer named functions, explicit inputs and small modules.
- Follow the path from the user action to the route and data access. Introduce a shared package only when callers actually share behavior.
- Define HTTP contracts with `@hono/zod-openapi` route schemas. The web app calls the API through the typed `hc` client. Database types come from the Drizzle schema in `apps/api/src/db/schema.ts`; after changing the schema, run `pnpm db:generate --name <short_description>` to create a migration in `apps/api/drizzle/`, then `pnpm db:migrate` to apply it. Commit the schema change and the migration together. Never edit an applied migration.
- Keep Cloudflare-specific code in `apps/api/src/worker.ts`, `apps/web/worker/index.ts` and adapter files. Feature code depends on interfaces such as `FileStorage`, passed in through `createApp(deps)`.
- Create database clients and the auth instance per request. Never share them across Worker requests.
- Call tools (wrangler, drizzle-kit, the Better Auth CLI, Docker Compose) only through package scripts.
- Authenticate private requests and enforce ownership in every data operation through the feature repository. Keep objects private. Never log bearer tokens, cookies, share URLs or secret keys. Validate bytes and size on the server.
- Use local services and isolated test data. Preserve developer volumes. Keep destructive resets and hosted operations out of normal setup and tests.

## Work on a GitHub issue

The user stays in control at each step. Claude Code users can follow the `work-on-issue` skill in `.claude/skills/`, which has the commands and the PR template.

- Read the issue and its comments with `gh`, explore the code and agree a plan before editing.
- Once the plan is approved, post it as a comment on the issue and create a branch `<issue>-<short-slug>` from an up-to-date `main`.
- Implement in review-sized sub-steps and stop after each one. The user reviews and commits; don't commit unless asked.
- When the user says the work is ready, push the branch and open a pull request with `Closes #<issue>`. Include a summary, the changes grouped by intent, the checks that ran, the remaining gaps and screenshots of visible changes made with dummy data. Keep the diff focused so the review stays easy.

## Finish a change

- Run `pnpm fix` when you finish editing. It removes unused imports and applies ESLint and Prettier fixes (no semicolons, 100-character lines) across the repo. Don't fix formatting by hand; if a formatting rule changes, change the config and run `pnpm fix`.
- Run the smallest relevant checks first, then `pnpm check`. Use `pnpm e2e` (once available) for changes crossing the browser, API or storage boundary. Cover the failure path as well as success.
- Keep README instructions executable. Update the architecture notes when a contract changes.
- Report what changed, what ran and any remaining gaps. Keep these instructions in AGENTS.md so every assistant receives the same guidance.
