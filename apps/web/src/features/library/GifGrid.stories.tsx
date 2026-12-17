import type { Meta, StoryObj } from "@storybook/react-vite"
import { fn } from "storybook/test"
import { sampleGifs } from "../../../test/fixtures"
import { ApiError } from "../../api/client"
import { GifGrid } from "./GifGrid"

const meta = {
  component: GifGrid,
  args: {
    gifs: sampleGifs,
    isPending: false,
    error: null,
    search: "",
    isUpdating: false,
    onRetry: fn(),
    onClearSearch: fn(),
    onUpload: fn(),
    onCopyLink: fn(),
    onDelete: fn(),
    hasMore: false,
    isLoadingMore: false,
    loadMoreError: null,
    onLoadMore: fn(),
  },
  parameters: { layout: "fullscreen" },
  decorators: (Story) => (
    <main className="mx-auto max-w-6xl p-6">
      <Story />
    </main>
  ),
} satisfies Meta<typeof GifGrid>

export default meta
type Story = StoryObj<typeof meta>

/** Mixed aspect ratios in justified rows, a shared GIF and one without a known size. */
export const Library: Story = {}

export const Loading: Story = { args: { gifs: undefined, isPending: true } }

export const LoadFailed: Story = {
  args: { gifs: undefined, error: new TypeError("Failed to fetch") },
}

export const RateLimited: Story = {
  args: { gifs: undefined, error: new ApiError(429, "RATE_LIMITED", "Slow down", 60) },
}

export const EmptyLibrary: Story = { args: { gifs: [] } }

export const NoMatches: Story = { args: { gifs: [], search: "zebra" } }

/** Results for a new search are loading; the previous ones stay, dimmed. */
export const Updating: Story = { args: { search: "s", isUpdating: true } }

/** More pages follow: scrolling near the end, or pressing the button, loads the next one. */
export const MoreToLoad: Story = { args: { hasMore: true } }

export const LoadingMore: Story = { args: { hasMore: true, isLoadingMore: true } }

/** The next page failed; the GIFs already shown stay. */
export const LoadMoreFailed: Story = {
  args: { hasMore: true, loadMoreError: new TypeError("Failed to fetch") },
}

/** A large library, to check that off-screen cards skip rendering without the rows jumping. */
export const LargeLibrary: Story = {
  args: {
    gifs: Array.from({ length: 100 }, (_, round) =>
      sampleGifs.map((gif) => ({
        ...gif,
        id: `${gif.id}-${round}`,
        name: `${gif.name} ${round + 1}`,
      })),
    ).flat(),
  },
}
