import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, userEvent, within } from "storybook/test"
import { ForgotPasswordPage } from "./ForgotPasswordPage"

const meta = {
  component: ForgotPasswordPage,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof ForgotPasswordPage>

export default meta
type Story = StoryObj<typeof meta>

export const Form: Story = {}

export const InvalidEmail: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.type(canvas.getByLabelText("Email"), "not-an-email")
    await userEvent.click(canvas.getByRole("button", { name: "Send reset link" }))
    await expect(canvas.getByLabelText("Email")).toHaveFocus()
  },
}

/** The fixture API refuses every change, which stands in for any server error. */
export const ServerError: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.type(canvas.getByLabelText("Email"), "ada@example.com")
    await userEvent.click(canvas.getByRole("button", { name: "Send reset link" }))
    await expect(await canvas.findByRole("alert")).toBeVisible()
  },
}
