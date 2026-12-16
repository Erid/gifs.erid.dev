import type { StorybookConfig } from "@storybook/react-vite"
import { fixtureApi } from "./fixture-api"

/** Stories live beside their components. Data comes from the fixture API, never the network. */
const config: StorybookConfig = {
  stories: ["../src/**/*.stories.tsx"],
  addons: ["@storybook/addon-a11y", "@storybook/addon-vitest"],
  framework: "@storybook/react-vite",
  viteFinal: (viteConfig) => ({
    ...viteConfig,
    plugins: [...(viteConfig.plugins ?? []), fixtureApi()],
  }),
}

export default config
