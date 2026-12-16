import type { Meta, StoryObj } from "@storybook/react-vite"
import { OfflineBanner } from "./OfflineBanner"

const meta = {
  component: OfflineBanner,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof OfflineBanner>

export default meta
type Story = StoryObj<typeof meta>

/** The browser reports itself offline for this story only. */
export const Offline: Story = {
  beforeEach: () => {
    Object.defineProperty(navigator, "onLine", { configurable: true, get: () => false })
    window.dispatchEvent(new Event("offline"))
    return () => {
      Reflect.deleteProperty(navigator, "onLine")
      window.dispatchEvent(new Event("online"))
    }
  },
}
