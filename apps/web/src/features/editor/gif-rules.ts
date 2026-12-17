import { MAX_TAGS, NAME_MAX_LENGTH, TAG_MAX_LENGTH } from "api/gif-limits"

// The API's own limits, checked here so people see problems before saving. The server stays
// authoritative.

/** Returns why a name can't be saved, or `null` if it can. */
export function nameError(name: string): string | null {
  const trimmed = name.trim()
  if (trimmed === "") return "Enter a name."
  if (trimmed.length > NAME_MAX_LENGTH) return `Names can be at most ${NAME_MAX_LENGTH} characters.`
  return null
}

/**
 * Adds a typed tag to the list. Blank input changes nothing; a duplicate (ignoring case), an
 * over-long tag or a full list returns an error instead.
 */
export function addTag(tags: string[], input: string): { tags: string[]; error?: string } {
  const tag = input.trim()
  if (tag === "") return { tags }
  if (tags.some((existing) => existing.toLowerCase() === tag.toLowerCase())) {
    return { tags, error: `"${tag}" is already a tag.` }
  }
  if (tag.length > TAG_MAX_LENGTH) {
    return { tags, error: `Tags can be at most ${TAG_MAX_LENGTH} characters.` }
  }
  if (tags.length >= MAX_TAGS) return { tags, error: `Use at most ${MAX_TAGS} tags.` }
  return { tags: [...tags, tag] }
}
