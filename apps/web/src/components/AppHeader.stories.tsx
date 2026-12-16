import type { Meta, StoryObj } from "@storybook/react-vite"
import { UploadIcon } from "lucide-react"
import { fn } from "storybook/test"
import { sampleUser } from "../../test/fixtures"
import { SearchBox } from "../features/library/SearchBox"
import { AppHeader } from "./AppHeader"
import { Button } from "./ui/button"

const meta = {
  component: AppHeader,
  args: { email: sampleUser.email, onSignOut: fn() },
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof AppHeader>

export default meta
type Story = StoryObj<typeof meta>

/** As the library shows it: search and upload beside the logo, below it on phones. */
export const WithTools: Story = {
  args: {
    children: (
      <>
        <SearchBox />
        <Button size="lg">
          <UploadIcon aria-hidden />
          Upload GIFs
        </Button>
      </>
    ),
  },
}

export const LongEmail: Story = {
  args: { email: "someone.with.a.really.long.address@subdomain.example.com" },
}
