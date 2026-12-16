import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, userEvent, within } from "storybook/test"
import { ResetPasswordPage } from "./ResetPasswordPage"

const meta = {
  component: ResetPasswordPage,
  parameters: { layout: "fullscreen", path: "/reset-password?token=sample-token" },
} satisfies Meta<typeof ResetPasswordPage>

export default meta
type Story = StoryObj<typeof meta>

export const Form: Story = {}

export const Mismatch: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.type(canvas.getByLabelText("New password"), "new-horse-22")
    await userEvent.type(canvas.getByLabelText("Confirm new password"), "new-horse-23")
    await userEvent.click(canvas.getByRole("button", { name: "Set new password" }))
    await expect(canvas.getByLabelText("Confirm new password")).toHaveFocus()
  },
}

/** Opened without a token, as an expired or reused link ends up. */
export const Expired: Story = {
  parameters: { path: "/reset-password" },
}
