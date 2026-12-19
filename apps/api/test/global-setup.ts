import type { TestProject } from "vitest/node"
import { createThrowawayDatabase } from "./throwaway-database"

declare module "vitest" {
  export interface ProvidedContext {
    databaseUrl: string
  }
}

/** Gives the API tests their own migrated database and drops it after the run. */
export default async function setup(project: TestProject) {
  const database = await createThrowawayDatabase("loopshelf_test")
  project.provide("databaseUrl", database.url)
  return database.drop
}
