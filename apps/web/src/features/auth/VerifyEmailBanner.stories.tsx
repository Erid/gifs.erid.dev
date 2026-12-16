import type { Meta, StoryObj } from "@storybook/react-vite"
import { VerifyEmailBanner } from "./VerifyEmailBanner"

const meta = {
  component: VerifyEmailBanner,
  args: { email: "ada@example.com" },
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof VerifyEmailBanner>

export default meta
type Story = StoryObj<typeof meta>

export const Unverified: Story = {}
