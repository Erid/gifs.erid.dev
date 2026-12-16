import { EyeIcon, EyeOffIcon } from "lucide-react"
import { useState, type ReactNode, type RefObject } from "react"
import { LogoMark } from "@/components/LogoMark"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader } from "@/components/ui/card"
import { Input } from "@/components/ui/input"

export const PASSWORD_MIN_LENGTH = 8
export const PASSWORD_MAX_LENGTH = 128

type AuthLayoutProps = {
  title: string
  description: ReactNode
  children: ReactNode
  footer?: ReactNode
}

/** The centred card that every signed-out screen uses: sign-in, sign-up and password reset. */
export function AuthLayout({ title, description, children, footer }: AuthLayoutProps) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-muted/40 p-4">
      <p className="flex items-center gap-2 font-heading text-lg font-semibold tracking-tight">
        <LogoMark />
        GIF Share
      </p>
      <Card className="w-full max-w-sm">
        <CardHeader>
          <h1 className="font-heading text-xl font-semibold">{title}</h1>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent>{children}</CardContent>
        {footer && (
          <CardFooter className="justify-center text-muted-foreground">{footer}</CardFooter>
        )}
      </Card>
    </main>
  )
}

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

/** The problem with a new password, if any. Mirrors the API's limits. */
export function newPasswordProblem(password: string): string | undefined {
  if (!password) return "Enter a password."
  if (password.length < PASSWORD_MIN_LENGTH) {
    return `Use at least ${PASSWORD_MIN_LENGTH} characters for your password.`
  }
  if (password.length > PASSWORD_MAX_LENGTH) {
    return `Use at most ${PASSWORD_MAX_LENGTH} characters for your password.`
  }
  return undefined
}

/** Joins the ids of whichever descriptions are present. */
export function describedBy(...ids: (string | false | undefined)[]): string | undefined {
  return ids.filter(Boolean).join(" ") || undefined
}

/** Better Auth reports failures as `{ code, message }`. */
export function errorCode(error: unknown): string | undefined {
  if (typeof error === "object" && error !== null && "code" in error) {
    return typeof error.code === "string" ? error.code : undefined
  }
  return undefined
}

/**
 * Runs a Better Auth client call and resolves to its failure, if any, whether reported or thrown
 * (a thrown error means no response at all, e.g. offline).
 */
export async function failureOf(call: () => Promise<{ error: unknown }>): Promise<unknown> {
  try {
    const { error } = await call()
    return error ?? undefined
  } catch (error) {
    return error
  }
}
