// Single entry point for the Drizzle schema. Better Auth tables are generated
// by `pnpm --filter api auth:schema`; feature tables live next to their feature.
export * from "./auth-schema"
export * from "../features/gifs/schema"
