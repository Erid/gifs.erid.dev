import { XIcon } from "lucide-react"
import { useId, useState, type KeyboardEvent } from "react"
import { addTag } from "./gif-rules"
import { Badge } from "@/components/ui/badge"
import { Label } from "@/components/ui/label"

type TagInputProps = {
  tags: string[]
  onChange: (tags: string[]) => void
  /** What is typed in the field and not yet a tag. Held by the form, which must not lose it. */
  text: string
  onTextChange: (text: string) => void
  readOnly?: boolean
}

/**
 * Tags as removable chips plus a text field. Enter or a comma adds the typed tag, Backspace in an
 * empty field removes the last one, and leaving the field keeps what was typed.
 */
export function TagInput({ tags, onChange, text, onTextChange, readOnly }: TagInputProps) {
  const [error, setError] = useState<string>()
  const inputId = useId()
  const errorId = useId()

  function commit() {
    const result = addTag(tags, text)
    setError(result.error)
    if (!result.error) {
      onTextChange("")
      if (result.tags !== tags) onChange(result.tags)
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (readOnly) return
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault()
      commit()
    } else if (event.key === "Backspace" && text === "" && tags.length > 0) {
      onChange(tags.slice(0, -1))
    }
  }

  return (
    <div className="space-y-1.5">
      <Label htmlFor={inputId}>Tags</Label>
      {/* Styled like an Input; the ring shows while the text field inside has focus. */}
      <div className="flex min-h-9 flex-wrap items-center gap-1.5 rounded-lg border border-input px-2 py-1 transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 has-aria-invalid:border-destructive dark:bg-input/30">
        <ul aria-label="Current tags" className="contents">
          {tags.map((tag) => (
            <li key={tag} className="contents">
              <Badge variant="secondary" className="h-6 gap-0.5 pr-0.5 text-sm">
                {tag}
                <button
                  type="button"
                  disabled={readOnly}
                  aria-label={`Remove tag ${tag}`}
                  onClick={() => onChange(tags.filter((existing) => existing !== tag))}
                  className="flex size-5 items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-foreground/10 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <XIcon aria-hidden className="size-3" />
                </button>
              </Badge>
            </li>
          ))}
        </ul>
        <input
          id={inputId}
          value={text}
          readOnly={readOnly}
          onChange={(event) => {
            onTextChange(event.target.value)
            setError(undefined)
          }}
          onKeyDown={handleKeyDown}
          onBlur={commit}
          placeholder={tags.length === 0 ? "Add a tag and press Enter" : "Add another"}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className="h-7 min-w-32 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground md:text-sm"
        />
      </div>
      {error && (
        <p id={errorId} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}
