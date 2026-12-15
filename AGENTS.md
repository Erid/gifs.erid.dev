# Working on GIF Share

Start with README.md for current capabilities. Read docs/plan.md for the active phase and docs/architecture.md for API, data and security decisions. Check the working tree before editing. The plan describes future commands. Confirm they exist before running them.

## Write files in reading order

After imports and essential types, put the main exported component or function first. Let readers see what the file does before the implementation details. Follow it with private helpers in the order the reader encounters them. For example, use `GalleryProps`, then `export function Gallery`, then `function groupByDate` if only Gallery needs it.

Prefer function declarations for helpers called before their definition. Keep dependencies above their first use when module initialization requires it, such as a schema used to construct a route at module scope. Keep helpers that capture component state inside the component. Extract genuinely shared logic into a clearly named module near its callers. Apply this convention to handwritten code and preserve framework-required ordering.

## Keep changes easy to review

- Use strict TypeScript and pnpm workspaces. Keep related UI, API and test files close to the feature. Prefer named functions, explicit inputs and small modules.
- Follow the path from the user action to the route and data access. Introduce a shared package only when callers actually share behavior.
- Define HTTP contracts in Fastify route schemas. Generate the web client types from OpenAPI and database types from migrated Postgres. Edit the source and regenerate. Keep database rows and privileged credentials out of browser code.
- Authenticate private requests and enforce ownership in every data operation. Keep objects private. Never log bearer tokens, share URLs or secret keys. Validate bytes and size on the server.
- Use local services and isolated test data. Preserve developer volumes. Keep destructive resets and hosted operations out of normal setup and tests.

## Finish a change

- Run the smallest relevant checks first. Once available, run pnpm check and use pnpm e2e for changes crossing the browser, API or storage boundary. Cover the failure path as well as success.
- Keep README instructions executable. Update the plan when a phase passes its checks and architecture notes when a contract changes.
- Report what changed, what ran and any remaining gaps. Keep these instructions in AGENTS.md so every assistant receives the same guidance.
