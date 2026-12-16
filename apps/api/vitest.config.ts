import { defineConfig } from "vitest/config"

export default defineConfig({
  test: {
    globalSetup: ["./test/global-setup.ts"],
    // Auth tests share one throwaway database; run files one at a time to keep them independent.
    fileParallelism: false,
  },
})
