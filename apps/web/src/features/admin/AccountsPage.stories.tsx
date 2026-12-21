import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, userEvent, waitFor, within } from "storybook/test"
import { AppRoutes } from "@/routes"

/** Account management through the real routes; the fixture API's session is an admin's. */
const meta = {
  title: "Screens/Accounts",
  component: AppRoutes,
  parameters: { layout: "fullscreen", path: "/admin/accounts" },
} satisfies Meta<typeof AppRoutes>

export default meta
type Story = StoryObj<typeof meta>

/** Your own account, a user, another admin, a banned account and one from before usernames. */
export const Accounts: Story = {
  play: async ({ canvasElement }) => {
    const list = await within(canvasElement).findByRole("list", { name: "Accounts" })
    await expect(within(list).getAllByRole("listitem")).toHaveLength(5)
  },
}

export const NoMatches: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await canvas.findByRole("list", { name: "Accounts" })
    await userEvent.type(canvas.getByRole("searchbox"), "nobody")
    await canvas.findByRole("heading", { name: "No accounts match “nobody”" })
  },
}

export const ActionsMenu: Story = {
  play: async ({ canvasElement }) => {
    await openMenu(canvasElement, "Grace")
    await within(document.body).findByRole("menuitem", { name: "Remove account…" })
  },
}

/** The most serious confirmation, on another admin's account. Focus starts on Cancel. */
export const RemoveConfirmation: Story = {
  play: async ({ canvasElement }) => {
    const dialog = await chooseAction(canvasElement, "margaret.h", "Remove account…")
    await waitFor(() =>
      expect(within(dialog).getByRole("button", { name: "Cancel" })).toHaveFocus(),
    )
  },
}

/** The fixture API refuses changes, so this shows a failed action. */
export const FailedAction: Story = {
  play: async ({ canvasElement }) => {
    const dialog = await chooseAction(canvasElement, "Grace", "Ban…")
    await userEvent.click(within(dialog).getByRole("button", { name: "Ban account" }))
    await expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Stories can’t change data.",
    )
  },
}

async function chooseAction(canvasElement: HTMLElement, name: string, item: string) {
  await openMenu(canvasElement, name)
  await userEvent.click(await within(document.body).findByRole("menuitem", { name: item }))
  return within(document.body).findByRole("alertdialog")
}

async function openMenu(canvasElement: HTMLElement, name: string) {
  const button = { name: `Actions for ${name}` }
  await userEvent.click(await within(canvasElement).findByRole("button", button))
}
