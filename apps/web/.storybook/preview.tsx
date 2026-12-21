import type { Decorator, Preview } from "@storybook/react-vite"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { MemoryRouter } from "react-router"
import { configure } from "storybook/test"
import "../src/index.css"

// The first story of a screen that loads on demand waits for the dev server to compile it, which
// can take longer than the default second on a busy machine.
configure({ asyncUtilTimeout: 5_000 })

/** Switches the design tokens, as the app's ThemeProvider does, from the toolbar's choice. */
const withTheme: Decorator = (Story, { globals }) => {
  document.documentElement.classList.toggle("dark", globals.theme === "dark")
  return <Story />
}

/**
 * A fresh query cache per story, so stories never share data, and a router, starting at the
 * story's `parameters.path` when it needs one (the editor reads its id from the URL).
 */
const withAppProviders: Decorator = (Story, { parameters }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[parameters.path ?? "/"]}>
      <Story />
    </MemoryRouter>
  </QueryClientProvider>
)

const preview: Preview = {
  decorators: [withTheme, withAppProviders],
  parameters: {
    // Accessibility violations fail the story's test, in the CLI and in CI.
    a11y: { test: "error" },
  },
  globalTypes: {
    theme: {
      description: "Colour theme",
      toolbar: { title: "Theme", icon: "mirror", items: ["light", "dark"], dynamicTitle: true },
    },
  },
  initialGlobals: { theme: "light" },
}

export default preview
