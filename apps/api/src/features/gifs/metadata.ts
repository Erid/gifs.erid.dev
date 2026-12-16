import { z } from "@hono/zod-openapi"

export const NAME_MAX_LENGTH = 255
export const MAX_TAGS = 20
export const TAG_MAX_LENGTH = 50

/**
 * Body of `PATCH /gifs/{id}`. Omitted fields keep their values; unknown fields are rejected.
 * Tags are cleaned first (see `normalizeTags`), then checked against the limits.
 */
export const updateGifSchema = z
  .strictObject({
    name: z
      .string()
      .trim()
      .min(1, "Enter a name.")
      .max(NAME_MAX_LENGTH, `Names can be at most ${NAME_MAX_LENGTH} characters.`)
      .optional(),
    tags: z
      .array(z.string())
      .transform(normalizeTags)
      .pipe(
        z
          .array(
            z.string().max(TAG_MAX_LENGTH, `Tags can be at most ${TAG_MAX_LENGTH} characters.`),
          )
          .max(MAX_TAGS, `Use at most ${MAX_TAGS} tags.`),
      )
      .optional(),
  })
  .refine((changes) => changes.name !== undefined || changes.tags !== undefined, {
    message: "Send a name, tags or both.",
  })
  .openapi("GifChanges")

/** Trims tags, drops blank ones and keeps the first spelling of case-insensitive duplicates. */
export function normalizeTags(tags: string[]): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const tag of tags.map((tag) => tag.trim())) {
    const folded = tag.toLowerCase()
    if (tag === "" || seen.has(folded)) continue
    seen.add(folded)
    result.push(tag)
  }
  return result
}
