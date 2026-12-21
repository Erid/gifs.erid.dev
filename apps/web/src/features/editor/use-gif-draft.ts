import { useState } from "react"
import type { GifChanges } from "@/api/gif-mutations"
import type { GifItem } from "@/api/gif-queries"
import { addTag, nameError } from "./gif-rules"

/**
 * The editor's unsaved name, tags and half-typed tag. A field nobody has touched follows `gif`, so
 * a background refresh neither looks like an edit nor gets overwritten by the next save.
 */
export function useGifDraft(gif: GifItem) {
  const [editedName, setName] = useState<string>()
  const [editedTags, setTags] = useState<string[]>()
  const [tagText, setTagText] = useState("")

  const name = editedName ?? gif.name
  const tags = editedTags ?? gif.tags
  // Text still in the tag field counts as a tag, so neither saving nor closing drops it.
  const withTagText = addTag(tags, tagText)
  const changes = changedFields(gif, name, withTagText.tags)
  const nameProblem = nameError(name)

  return {
    name,
    setName,
    tags,
    setTags,
    tagText,
    setTagText,
    /** What a save sends, including the tag still being typed. */
    changes,
    hasEdits: Object.keys(changes).length > 0 || withTagText.error !== undefined,
    nameProblem,
    /** Why the draft can't be saved, or null if it can. */
    problem: nameProblem ?? withTagText.error ?? null,
    /** Turns the text in the tag field into a tag, as a save is about to send it. */
    commitTagText() {
      if (withTagText.error || withTagText.tags === tags) return
      setTags(withTagText.tags)
      setTagText("")
    },
  }
}

/** Only the fields that differ from the saved GIF, so a save never overwrites untouched data. */
function changedFields(gif: GifItem, name: string, tags: string[]): GifChanges {
  const changes: GifChanges = {}
  if (name.trim() !== gif.name) changes.name = name.trim()
  if (tags.join("\n") !== gif.tags.join("\n")) changes.tags = tags
  return changes
}
