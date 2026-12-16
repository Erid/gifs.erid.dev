import type { GifItem } from "../src/api/gifs"

/** A GIF item as the API returns it. Override only what a test cares about. */
export function gifItem(overrides: Partial<GifItem> = {}): GifItem {
  return {
    id: "7f1c0c3e-0000-4000-8000-000000000001",
    name: "party.gif",
    tags: [],
    sizeBytes: 10,
    width: 480,
    height: 270,
    createdAt: "2026-12-15T12:00:00.000Z",
    isShared: false,
    ...overrides,
  }
}
