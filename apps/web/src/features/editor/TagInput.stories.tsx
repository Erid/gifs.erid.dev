import type { Meta, StoryObj } from "@storybook/react-vite"
import { useState } from "react"
import { expect, fn, userEvent, within } from "storybook/test"
import { TagInput } from "./TagInput"

const meta = {
  component: TagInput,
  args: { tags: ["sky", "warm"], onChange: fn(), text: "", onTextChange: fn() },
  // Controlled: the story holds the tags and text, as the editor does.
  render: function Render(args) {
    const [tags, setTags] = useState(args.tags)
    const [text, setText] = useState(args.text)
    return (
      <div className="max-w-sm">
        <TagInput
          tags={tags}
          onChange={(next) => {
            setTags(next)
            args.onChange(next)
          }}
          text={text}
          onTextChange={setText}
        />
      </div>
    )
  },
} satisfies Meta<typeof TagInput>

export default meta
type Story = StoryObj<typeof meta>

export const WithTags: Story = {}

export const Empty: Story = { args: { tags: [] } }

/** Enter adds a tag (as typed; case is kept), the chip's button removes one. */
export const AddAndRemove: Story = {
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.type(canvas.getByRole("textbox", { name: "Tags" }), "evening{Enter}")
    await expect(args.onChange).toHaveBeenLastCalledWith(["sky", "warm", "evening"])

    await userEvent.click(canvas.getByRole("button", { name: "Remove tag sky" }))
    await expect(args.onChange).toHaveBeenLastCalledWith(["warm", "evening"])
  },
}
