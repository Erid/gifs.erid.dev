import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, userEvent, within } from "storybook/test"
import { AuthPage } from "./AuthPage"

const meta = {
  component: AuthPage,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof AuthPage>

export default meta
type Story = StoryObj<typeof meta>

export const SignIn: Story = {}

export const SignUp: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Create an account" }))
  },
}

/** Submitting an empty form marks each field and focuses the first. */
export const FieldErrors: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole("button", { name: "Sign in" }))
    await expect(canvas.getByLabelText("Email")).toHaveFocus()
  },
}

/** Sign-up adds a username, checked against the same rules as the API. */
export const SignUpFieldErrors: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole("button", { name: "Create an account" }))
    await userEvent.type(canvas.getByLabelText("Email"), "ada@example.com")
    await userEvent.type(canvas.getByLabelText("Username"), "ada lovelace")
    await userEvent.click(canvas.getByRole("button", { name: "Create account" }))
    await expect(canvas.getByLabelText("Username")).toHaveFocus()
  },
}

/** The fixture API refuses every change, which stands in for any server error. */
export const ServerError: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.type(canvas.getByLabelText("Email"), "ada@example.com")
    await userEvent.type(canvas.getByLabelText("Password"), "correct-horse-1")
    await userEvent.click(canvas.getByRole("button", { name: "Sign in" }))
    await expect(await canvas.findByRole("alert")).toBeVisible()
  },
}
