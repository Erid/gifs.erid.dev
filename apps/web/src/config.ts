/** Base URL of the GIF Share API. Set VITE_API_URL at build time. */
export const apiUrl: string = readApiUrl()

function readApiUrl(): string {
  const value = import.meta.env.VITE_API_URL
  if (!value) {
    throw new Error("VITE_API_URL is not set. See apps/web/.env.development.")
  }
  return value.replace(/\/$/, "")
}
