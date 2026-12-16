import type { Meta, StoryObj } from "@storybook/react-vite"
import { fn } from "storybook/test"
import type { UploadEntry } from "./upload-queue"
import { UploadSheet } from "./UploadSheet"

const meta = {
  component: UploadSheet,
  args: { entries: [], onClearFinished: fn() },
  parameters: { layout: "fullscreen" },
  // Real GIF bytes from the fixture API, so the thumbnails show something.
  loaders: async () => ({
    sunrise: await fixtureFile("sample-1-sunrise", "sunrise.gif"),
    pulse: await fixtureFile("sample-3-pulse", "pulse.gif"),
    checkers: await fixtureFile("sample-2-checkers", "checkers.gif"),
  }),
  decorators: (Story) => (
    <div className="h-96">
      <Story />
    </div>
  ),
} satisfies Meta<typeof UploadSheet>

export default meta
type Story = StoryObj<typeof meta>

/** One row per status: waiting, uploading, processing, uploaded and failed. */
export const EveryStatus: Story = {
  render: (args, { loaded }) => (
    <UploadSheet
      {...args}
      entries={[
        entry(loaded.sunrise, { status: "uploaded", progress: 1 }),
        entry(loaded.pulse, { status: "uploading", progress: 0.42 }),
        entry(loaded.checkers, { status: "processing", progress: 1 }),
        entry(loaded.checkers, { status: "queued" }),
        entry(new File(["notes"], "notes.txt", { type: "text/plain" }), {
          status: "failed",
          error: "Only GIF files can be uploaded.",
        }),
      ]}
    />
  ),
}

export const AllFinished: Story = {
  render: (args, { loaded }) => (
    <UploadSheet
      {...args}
      entries={[
        entry(loaded.sunrise, { status: "uploaded", progress: 1 }),
        entry(loaded.pulse, { status: "uploaded", progress: 1 }),
      ]}
    />
  ),
}

async function fixtureFile(id: string, name: string): Promise<File> {
  const response = await fetch(`/storybook-api/gifs/${id}/content`)
  return new File([await response.blob()], name, { type: "image/gif" })
}

function entry(file: File, changes: Partial<UploadEntry>): UploadEntry {
  return { id: crypto.randomUUID(), file, status: "queued", progress: 0, ...changes }
}
