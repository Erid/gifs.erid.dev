import { EyeIcon, EyeOffIcon } from "lucide-react"
import { useState, type ReactNode, type RefObject } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

// Form pieces shared by the signed-out screens and the settings page.

/** A form-level failure, read out as soon as it appears. */
export function FormAlert({ children }: { children?: ReactNode }) {
  if (!children) return null
  return (
    <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
      {children}
    </p>
  )
}

/** A field's own error, linked to it through `aria-describedby`. */
export function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null
  return (
    <p id={id} className="text-sm text-destructive">
      {message}
    </p>
  )
}

type PasswordInputProps = {
  inputRef: RefObject<HTMLInputElement | null>
  id: string
  value: string
  onChange: (value: string) => void
  autoComplete: string
  invalid: boolean
  describedBy?: string
}

/** A password field with a button that shows or hides what was typed. */
export function PasswordInput({
  inputRef,
  invalid,
  describedBy,
  onChange,
  ...input
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false)
  const Icon = visible ? EyeOffIcon : EyeIcon
  return (
    <div className="relative">
      <Input
        {...input}
        ref={inputRef}
        type={visible ? "text" : "password"}
        required
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        className="h-9 pr-10"
      />
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={visible ? "Hide password" : "Show password"}
        onClick={() => setVisible(!visible)}
        className="absolute top-1 right-1 text-muted-foreground"
      >
        <Icon aria-hidden />
      </Button>
    </div>
  )
}

/** Joins the ids of whichever descriptions are present. */
export function describedBy(...ids: (string | false | undefined)[]): string | undefined {
  return ids.filter(Boolean).join(" ") || undefined
}
