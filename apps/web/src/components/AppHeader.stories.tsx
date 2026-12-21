import type { Meta, StoryObj } from "@storybook/react-vite"
import { UploadIcon } from "lucide-react"
import { fn } from "storybook/test"
import { sampleUser } from "../../test/fixtures"
import { displayName } from "@/features/auth/display-name"
import { SearchBox } from "@/features/library/SearchBox"
import { AppHeader } from "./AppHeader"
import { Button } from "./ui/button"

const meta = {
  component: AppHeader,
  args: { name: sampleUser.displayUsername, onSignOut: fn() },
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

/** Admins also get "Manage accounts" in the account menu. */
export const Admin: Story = {
  args: { isAdmin: true },
}

/** An account from before usernames: the part of its email before the "@". */
export const OlderAccount: Story = {
  args: { name: displayName({ email: "grace.hopper@example.com", username: null }) },
}

/** Usernames stop at 30 characters; the email fallback for older accounts can be longer. */
export const LongName: Story = {
  args: { name: "someone.with.a.really.long.address.from.before.usernames" },
}
