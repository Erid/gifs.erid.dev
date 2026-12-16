import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, waitFor, within } from "storybook/test"
import { sampleGifs } from "../../../test/fixtures"
import { AppRoutes } from "../../routes"

/**
 * The whole app at a given path, signed in through the fixture API's session, with its sample
 * GIFs. The real routes wait for the session, as they do in the browser.
 */
const meta = {
  title: "Screens/Library",
  component: AppRoutes,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof AppRoutes>

export default meta
type Story = StoryObj<typeof meta>

// Each story waits for its content, so the accessibility check sees the screen, not "Loading…".

export const Library: Story = {
  play: async ({ canvasElement }) => {
    const grid = await within(canvasElement).findByRole("list", { name: "Your GIFs" })
    await expect(within(grid).getAllByRole("link")).toHaveLength(sampleGifs.length)
  },
}

export const Searching: Story = {
  parameters: { path: "/?q=sun" },
  play: async ({ canvasElement }) => {
    const grid = await within(canvasElement).findByRole("list", { name: "Your GIFs" })
    await waitFor(() => expect(within(grid).getAllByRole("link")).toHaveLength(1))
  },
}

export const NoMatches: Story = {
  parameters: { path: "/?q=zebra" },
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByRole("heading", { name: "No GIFs match “zebra”" })
  },
}
