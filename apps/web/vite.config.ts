import { cloudflare } from "@cloudflare/vite-plugin"
import { storybookTest } from "@storybook/addon-vitest/vitest-plugin"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { playwright } from "@vitest/browser-playwright"
import { defineConfig } from "vitest/config"
import { fixtureApi } from "./.storybook/fixture-api"

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    // The share-page Worker (worker/index.ts) runs inside `vite dev` and is built by `vite build`.
    // Not in tests: Vitest and Storybook render components without it.
    // No debugger port: `wrangler dev` for the API takes one too, and both starting together in
    // `pnpm dev` could race for it.
    !process.env.VITEST && cloudflare({ inspectorPort: false }),
  ],
  // `@/` points at src, matching `paths` in tsconfig.json. shadcn/ui components import through it.
  resolve: { alias: { "@": new URL("./src", import.meta.url).pathname } },
  // React in a file of its own: it changes only when React is upgraded, so returning visitors keep
  // their cached copy across deploys. Browser build only; the Worker has no use for it.
  environments: {
    client: {
      build: {
        rolldownOptions: {
          output: {
            codeSplitting: {
              groups: [
                { name: "react", test: /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
              ],
            },
          },
        },
      },
    },
  },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          environment: "jsdom",
          env: { VITE_API_URL: "http://api.test" },
          setupFiles: ["./test/setup.ts"],
        },
      },
      storybookProject("light"),
      storybookProject("dark"),
    ],
  },
})

/**
 * Every story renders in Chromium (the build Playwright installs for the E2E tests) and fails on
 * accessibility violations. Run once per theme, so contrast is checked in both.
 */
function storybookProject(theme: "light" | "dark") {
  return {
    extends: true,
    plugins: [storybookTest({ configDir: ".storybook", initialGlobals: { theme } }), fixtureApi()],
    test: {
      name: `stories-${theme}`,
      browser: {
        enabled: true,
        headless: true,
        provider: playwright(),
        instances: [{ browser: "chromium" as const }],
      },
    },
  }
}
