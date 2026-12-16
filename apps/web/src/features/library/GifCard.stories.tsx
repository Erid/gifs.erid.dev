import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, userEvent, waitFor, within } from "storybook/test"
import { sampleGifs } from "../../../test/fixtures"
import { GifCard } from "./GifCard"

const meta = {
  component: GifCard,
  args: { gif: sampleGifs[1]!, onCopyLink: fn(), onDelete: fn() },
  // A card is a list item; the grid normally provides the list and the row height.
  decorators: (Story) => (
    <ul aria-label="Your GIFs" className="flex max-w-xs [--row-height:12rem]">
      <Story />
    </ul>
  ),
} satisfies Meta<typeof GifCard>

export default meta
type Story = StoryObj<typeof meta>

export const Private: Story = {
  // Also proves the stories' fixture API serves images.
  play: async ({ canvasElement }) => {
    const image = canvasElement.querySelector("img")!
    await waitFor(() => expect(image.naturalWidth).toBeGreaterThan(0))
  },
}

export const Shared: Story = { args: { gif: sampleGifs[0]! } }

export const LongNameAndTags: Story = { args: { gif: sampleGifs[3]! } }

/** Uploaded before sizes were recorded: shown square. */
export const UnknownSize: Story = { args: { gif: sampleGifs[4]! } }

/** The quick actions work from the keyboard. */
export const QuickActions: Story = {
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole("button", { name: "Copy link to checkers.gif" }))
    await expect(args.onCopyLink).toHaveBeenCalledWith(args.gif)

    await userEvent.click(canvas.getByRole("button", { name: "More actions for checkers.gif" }))
    const menu = within(canvasElement.ownerDocument.body)
    await userEvent.click(await menu.findByRole("menuitem", { name: "Delete" }))
    await expect(args.onDelete).toHaveBeenCalledWith(args.gif)
    // Let the menu finish closing before the accessibility check runs.
    await waitFor(() => expect(menu.queryByRole("menu")).toBeNull())
  },
}
