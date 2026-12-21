import { SearchIcon } from "lucide-react"
import type { RefObject } from "react"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import type { SearchField } from "./use-accounts"

type AccountSearchProps = {
  inputRef: RefObject<HTMLInputElement | null>
  text: string
  onTextChange: (text: string) => void
  field: SearchField
  onFieldChange: (field: SearchField) => void
}

/** Finds accounts by email or username; the server matches one of them at a time. */
export function AccountSearch(props: AccountSearchProps) {
  const { inputRef, text, onTextChange, field, onFieldChange } = props
  return (
    <search className="flex gap-2">
      <NativeSelect
        aria-label="Search by"
        className="shrink-0"
        value={field}
        onChange={(event) =>
          onFieldChange(event.target.value === "username" ? "username" : "email")
        }
      >
        <NativeSelectOption value="email">Email</NativeSelectOption>
        <NativeSelectOption value="username">Username</NativeSelectOption>
      </NativeSelect>
      <div className="relative min-w-0 flex-1">
        <SearchIcon
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          ref={inputRef}
          type="search"
          aria-label="Search accounts"
          placeholder={field === "email" ? "Search by email" : "Search by username"}
          value={text}
          maxLength={100}
          onChange={(event) => onTextChange(event.target.value)}
          // Other people's addresses shouldn't be offered as suggestions later.
          autoComplete="off"
          className="pl-8"
        />
      </div>
    </search>
  )
}
