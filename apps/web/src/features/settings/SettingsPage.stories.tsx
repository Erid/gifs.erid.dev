import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, userEvent, waitFor, within } from "storybook/test"
import { AppRoutes } from "../../routes"

/** The settings screen through the real routes, signed in through the fixture API. */
const meta = {
  title: "Screens/Settings",
  component: AppRoutes,
  parameters: { layout: "fullscreen", path: "/settings" },
} satisfies Meta<typeof AppRoutes>

export default meta
type Story = StoryObj<typeof meta>

export const Settings: Story = {
  play: async ({ canvasElement }) => {
    const devices = await within(canvasElement).findByRole("list", { name: "Signed-in devices" })
    await expect(within(devices).getAllByRole("listitem")).toHaveLength(2)
  },
}

/** The confirmation that guards deletion, with its password field focused. */
export const DeleteConfirmation: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await canvas.findByRole("list", { name: "Signed-in devices" })
    await userEvent.click(canvas.getByRole("button", { name: "Delete account…" }))
    const dialog = await within(document.body).findByRole("alertdialog")
    // The dialog moves focus once it has opened, a moment after it appears.
    await waitFor(() => expect(within(dialog).getByLabelText("Password")).toHaveFocus())
  },
}
