import type { Meta, StoryObj } from "@storybook/react-vite"
import { lazy } from "react"
import { expect, within } from "storybook/test"
import { LazyScreen } from "./LazyScreen"

/** What a screen that loads on demand shows before it arrives, or when it can't. */
const meta = {
  component: LazyScreen,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof LazyScreen>

export default meta
type Story = StoryObj<typeof meta>

const NeverArrives = lazy(() => new Promise<never>(() => {}))
const Missing = lazy(() => Promise.reject(new TypeError("Failed to fetch")))

export const Loading: Story = {
  args: { children: <NeverArrives /> },
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByText("Loading…")
  },
}

export const Failed: Story = {
  args: { children: <Missing /> },
  play: async ({ canvasElement }) => {
    const alert = await within(canvasElement).findByRole("alert")
    await expect(within(alert).getByRole("button", { name: "Reload" })).toBeInTheDocument()
  },
}
