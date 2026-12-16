import { useId, useState, type KeyboardEvent } from "react"
import { addTag } from "./gif-rules"

type TagInputProps = {
  tags: string[]
  onChange: (tags: string[]) => void
}

/**
 * Tags as removable chips plus a text field. Enter or a comma adds the typed tag, Backspace in an
 * empty field removes the last one, and leaving the field keeps what was typed.
 */
export function TagInput({ tags, onChange }: TagInputProps) {
  const [text, setText] = useState("")
  const [error, setError] = useState<string>()
  const inputId = useId()
  const errorId = useId()

  function commit() {
    const result = addTag(tags, text)
    setError(result.error)
    if (!result.error) {
      setText("")
      if (result.tags !== tags) onChange(result.tags)
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault()
      commit()
    } else if (event.key === "Backspace" && text === "" && tags.length > 0) {
      onChange(tags.slice(0, -1))
    }
  }

  return (
    <div>
      <label htmlFor={inputId} className="block text-sm font-medium">
        Tags
      </label>
      <div className="mt-1 flex flex-wrap items-center gap-2 rounded-md border border-slate-300 bg-white px-2 py-1.5 focus-within:outline-2 focus-within:outline-indigo-600">
        <ul aria-label="Current tags" className="contents">
          {tags.map((tag) => (
            <li
              key={tag}
              className="flex items-center gap-1 rounded-full bg-indigo-50 py-0.5 pr-1 pl-2.5 text-sm text-indigo-800"
            >
              {tag}
              <button
                type="button"
                aria-label={`Remove tag ${tag}`}
                onClick={() => onChange(tags.filter((existing) => existing !== tag))}
                className="rounded-full px-1.5 leading-5 hover:bg-indigo-100"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
        <input
          id={inputId}
          value={text}
          onChange={(event) => {
            setText(event.target.value)
            setError(undefined)
          }}
          onKeyDown={handleKeyDown}
          onBlur={commit}
          placeholder={tags.length === 0 ? "Add a tag and press Enter" : "Add another"}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className="min-w-32 flex-1 border-0 py-0.5 text-sm outline-none"
        />
      </div>
      {error && (
        <p id={errorId} role="alert" className="mt-1 text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  )
}
