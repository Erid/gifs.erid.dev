import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, within } from "storybook/test"
import { AppRoutes } from "../../routes"

/**
 * The public share page through the real routes. The fixture API treats a sample GIF's id as its
 * share token, so these show the sample library's GIFs.
 */
const meta = {
  title: "Screens/Share",
  component: AppRoutes,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof AppRoutes>

export default meta
type Story = StoryObj<typeof meta>

export const Shared: Story = {
  parameters: { path: "/s/sample-1-sunrise" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await canvas.findByRole("heading", { level: 1, name: "sunrise.gif" })
    await expect(canvas.getByRole("list", { name: "Tags" })).toBeInTheDocument()
  },
}

export const WithoutTags: Story = {
  parameters: { path: "/s/sample-3-pulse" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await canvas.findByRole("heading", { level: 1, name: "pulse.gif" })
    await expect(canvas.queryByRole("list", { name: "Tags" })).not.toBeInTheDocument()
  },
}

/** A long name wraps instead of widening the card. */
export const LongName: Story = {
  parameters: { path: "/s/sample-4-checkers" },
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByRole("heading", { level: 1 })
  },
}

export const DeadLink: Story = {
  parameters: { path: "/s/no-such-token" },
  play: async ({ canvasElement }) => {
    const heading = await within(canvasElement).findByRole("heading", { level: 1 })
    await expect(heading).toHaveTextContent("This link doesn’t work anymore")
  },
}
