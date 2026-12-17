// Limits on what a GIF may be. No imports, so the web app can show the same limits before it
// sends anything (it imports this file as `api/gif-limits`). The API stays authoritative.

/** Largest upload, in bytes: 10 MB in decimal units. */
export const MAX_GIF_BYTES = 10_000_000
export const NAME_MAX_LENGTH = 255
export const MAX_TAGS = 20
export const TAG_MAX_LENGTH = 50
