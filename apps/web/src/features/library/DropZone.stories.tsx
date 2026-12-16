import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, within } from "storybook/test"
import { DropZone } from "./DropZone"

const meta = {
  component: DropZone,
  args: {
    onFiles: fn(),
    className: "min-h-96",
    children: <p className="p-6 text-muted-foreground">Library content</p>,
  },
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof DropZone>

export default meta
type Story = StoryObj<typeof meta>

export const Idle: Story = {}

/** Files hovering over the page: the full-screen overlay. */
export const FilesOver: Story = {
  play: async ({ canvasElement }) => {
    const transfer = new DataTransfer()
    transfer.items.add(new File(["GIF89a"], "drop.gif", { type: "image/gif" }))
    // A native event: the browser's DragEvent carries the files, as a real drag does.
    within(canvasElement)
      .getByText("Library content")
      .dispatchEvent(new DragEvent("dragenter", { bubbles: true, dataTransfer: transfer }))
    await expect(await within(canvasElement).findByRole("status")).toHaveTextContent(
      "Drop GIFs to upload",
    )
  },
}
