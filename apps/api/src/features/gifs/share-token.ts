/** Share tokens are 32 random bytes in URL-safe base64 without padding: 43 characters. */
const TOKEN_BYTES = 32
const TOKEN_FORMAT = /^[A-Za-z0-9_-]{43}$/

export function createShareToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(TOKEN_BYTES))
  const base64 = btoa(String.fromCharCode(...bytes))
  return base64.replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "")
}

/** Cheap check before touching the database: anything else cannot be a token we issued. */
export function isShareToken(value: string): boolean {
  return TOKEN_FORMAT.test(value)
}

/** The share page: what the owner copies and passes on. */
export function shareUrl(publicOrigin: string, token: string): string {
  return new URL(`/s/${token}`, publicOrigin).toString()
}

/** The GIF's bytes behind a share link, for the page's image and link previews. */
export function shareImageUrl(publicOrigin: string, token: string): string {
  return new URL(`/s/${token}/image.gif`, publicOrigin).toString()
}
