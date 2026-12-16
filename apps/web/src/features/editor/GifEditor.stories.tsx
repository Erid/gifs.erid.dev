import type { Meta, StoryObj } from "@storybook/react-vite"
import { sampleGifs } from "../../../test/fixtures"
import { expect, screen, waitFor, within } from "storybook/test"
import { AppRoutes } from "../../routes"

/**
 * The editor over the library at `/gifs/:id`, through the real routes. The session and the GIF
 * come from the fixture API; saving and sharing are refused there, which shows their error states.
 */
const meta = {
  title: "Screens/Editor",
  component: AppRoutes,
  parameters: { layout: "fullscreen", path: `/gifs/${sampleGifs[1]!.id}` },
} satisfies Meta<typeof AppRoutes>

export default meta
type Story = StoryObj<typeof meta>

export const Private: Story = { play: () => editorShows("checkers.gif") }

export const Shared: Story = {
  parameters: { path: `/gifs/${sampleGifs[0]!.id}` },
  play: () => editorShows("sunrise.gif"),
}

export const LongNameAndTags: Story = {
  parameters: { path: `/gifs/${sampleGifs[3]!.id}` },
  play: () => editorShows(sampleGifs[3]!.name),
}

export const UnknownGif: Story = {
  parameters: { path: "/gifs/missing" },
  play: async () => {
    await screen.findByText("This GIF doesn't exist.")
  },
}

/** Waits for the dialog (rendered outside the story's root) to show the GIF. */
async function editorShows(name: string) {
  const dialog = await screen.findByRole("dialog", { name: "Edit GIF" })
  await waitFor(() => expect(within(dialog).getByLabelText("Name")).toHaveValue(name))
}
