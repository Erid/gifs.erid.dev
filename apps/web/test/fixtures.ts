import type { CachedGifList, GifItem } from "../src/api/gif-queries"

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

/** A list as the library caches it, one array per loaded page. */
export function cachedList(...pages: GifItem[][]): CachedGifList {
  return {
    pages: pages.map((items, index) => ({
      items,
      nextCursor: index < pages.length - 1 ? `cursor-${index + 1}` : null,
    })),
    pageParams: pages.map((_, index) => (index === 0 ? undefined : `cursor-${index}`)),
  }
}

/** Every GIF in a cached list, across its pages. */
export function cachedItems(list: CachedGifList | undefined): GifItem[] | undefined {
  return list?.pages.flatMap((page) => page.items)
}

/**
 * A small library for stories. Each id ends with the name of the file in tests/fixtures that
 * `.storybook/fixture-api.ts` serves for it; the sizes are what the grid lays out, so they vary
 * more than the files do.
 */
export const sampleGifs: GifItem[] = [
  gifItem({
    id: "sample-1-sunrise",
    name: "sunrise.gif",
    tags: ["sky", "warm"],
    sizeBytes: 361,
    width: 480,
    height: 320,
    isShared: true,
  }),
  gifItem({
    id: "sample-2-checkers",
    name: "checkers.gif",
    tags: ["pattern"],
    sizeBytes: 823,
    width: 400,
    height: 400,
  }),
  gifItem({
    id: "sample-3-pulse",
    name: "pulse.gif",
    sizeBytes: 1282,
    width: 270,
    height: 480,
  }),
  gifItem({
    id: "sample-4-checkers",
    name: "a rather long name for a very wide banner.gif",
    tags: ["banner", "wide", "header"],
    sizeBytes: 2_400_000,
    width: 960,
    height: 240,
  }),
  gifItem({
    id: "sample-5-sunrise",
    name: "older upload.gif",
    sizeBytes: 9_800_000,
    width: null,
    height: null,
    createdAt: "2026-11-02T09:30:00.000Z",
  }),
]

/** The account the stories are signed in as. */
export const sampleUser = {
  id: "user-1",
  email: "ada@example.com",
  username: "ada.l",
  displayUsername: "Ada.L",
}

/** The accounts an admin sees in stories, one of each kind. */
export const sampleAccounts = [
  { ...sampleUser, role: "admin", banned: false },
  {
    id: "user-2",
    email: "grace@example.com",
    username: "grace",
    displayUsername: "Grace",
    role: "user",
    banned: false,
  },
  {
    id: "user-3",
    email: "margaret.hamilton@example.com",
    username: "margaret.h",
    displayUsername: "margaret.h",
    role: "admin",
    banned: false,
  },
  {
    id: "user-4",
    email: "spam@example.com",
    username: "free_gifs_4_you",
    displayUsername: "FREE_gifs_4_you",
    role: "user",
    banned: true,
  },
  {
    id: "user-5",
    email: "someone.with.a.really.long.address@mail.department.example.com",
    username: null,
    displayUsername: null,
    role: "user",
    banned: false,
  },
]
