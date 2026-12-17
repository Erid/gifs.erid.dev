import type { StorybookConfig } from "@storybook/react-vite"
import { fixtureApi } from "./fixture-api"

/** Stories live beside their components. Data comes from the fixture API, never the network. */
const config: StorybookConfig = {
  stories: ["../src/**/*.stories.tsx"],
  addons: ["@storybook/addon-a11y", "@storybook/addon-vitest"],
  framework: "@storybook/react-vite",
  // Storybook reads vite.config.ts too. It serves stories, not the app, so it leaves out the
  // Cloudflare plugin that runs the share-page Worker.
  viteFinal: (viteConfig) => ({
    ...viteConfig,
    plugins: [...(viteConfig.plugins ?? []).flat().filter(isNotCloudflare), fixtureApi()],
  }),
}

export default config

function isNotCloudflare(plugin: unknown): boolean {
  const name = plugin && typeof plugin === "object" && "name" in plugin ? plugin.name : undefined
  return !(typeof name === "string" && name.startsWith("vite-plugin-cloudflare"))
}
