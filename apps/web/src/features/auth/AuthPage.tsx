import { EyeIcon, EyeOffIcon, Loader2Icon } from "lucide-react"
import { useId, useRef, useState, type RefObject, type SubmitEvent } from "react"
import { useLocation, useNavigate } from "react-router"
import { describeError } from "../../api/describe-error"
import { authClient } from "./auth-client"
import { LogoMark } from "@/components/LogoMark"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

type Mode = "sign-in" | "sign-up"

type FieldErrors = { email?: string; password?: string }

export const PASSWORD_MIN_LENGTH = 8
export const PASSWORD_MAX_LENGTH = 128

/** Sign-in and sign-up in one form. After success, returns to the page that required a session. */
export function AuthPage() {
  const [mode, setMode] = useState<Mode>("sign-in")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [serverError, setServerError] = useState<string>()
  const [pending, setPending] = useState(false)
  const emailInput = useRef<HTMLInputElement>(null)
  const passwordInput = useRef<HTMLInputElement>(null)
  const navigate = useNavigate()
  const location = useLocation()
  const ids = {
    email: useId(),
    emailError: useId(),
    password: useId(),
    passwordError: useId(),
    hint: useId(),
  }
  const isSignUp = mode === "sign-up"

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const problems = validate(mode, email, password)
    setFieldErrors(problems)
    setServerError(undefined)
    // Focusing the first invalid field makes screen readers read its error.
    if (problems.email) return emailInput.current?.focus()
    if (problems.password) return passwordInput.current?.focus()

    setPending(true)
    const error = await submitCredentials(mode, email.trim(), password)
    setPending(false)
    if (error) {
      setServerError(describeError(error))
      return
    }
    navigate(returnPath(location.state), { replace: true })
  }

  function switchMode() {
    setMode(isSignUp ? "sign-in" : "sign-up")
    setFieldErrors({})
    setServerError(undefined)
  }

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-muted/40 p-4">
      <p className="flex items-center gap-2 font-heading text-lg font-semibold tracking-tight">
        <LogoMark />
        GIF Share
      </p>
      <Card className="w-full max-w-sm">
        <CardHeader>
          <h1 className="font-heading text-xl font-semibold">
            {isSignUp ? "Create your account" : "Sign in to GIF Share"}
          </h1>
          <CardDescription>
            {isSignUp
              ? "Upload, tag and share your GIFs."
              : "Welcome back. Sign in to see your GIFs."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form className="space-y-4" onSubmit={handleSubmit} noValidate>
            {serverError && (
              <p
                role="alert"
                className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
              >
                {serverError}
              </p>
            )}
            <div className="space-y-1.5">
              <Label htmlFor={ids.email}>Email</Label>
              <Input
                ref={emailInput}
                id={ids.email}
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value)
                  setFieldErrors({ ...fieldErrors, email: undefined })
                }}
                aria-invalid={fieldErrors.email ? true : undefined}
                aria-describedby={fieldErrors.email ? ids.emailError : undefined}
                className="h-9"
              />
              <FieldError id={ids.emailError} message={fieldErrors.email} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={ids.password}>Password</Label>
              <PasswordInput
                inputRef={passwordInput}
                id={ids.password}
                value={password}
                onChange={(value) => {
                  setPassword(value)
                  setFieldErrors({ ...fieldErrors, password: undefined })
                }}
                autoComplete={isSignUp ? "new-password" : "current-password"}
                invalid={Boolean(fieldErrors.password)}
                describedBy={describedBy(
                  fieldErrors.password && ids.passwordError,
                  isSignUp && ids.hint,
                )}
              />
              <FieldError id={ids.passwordError} message={fieldErrors.password} />
              {isSignUp && (
                <p id={ids.hint} className="text-xs text-muted-foreground">
                  {PASSWORD_MIN_LENGTH} to {PASSWORD_MAX_LENGTH} characters.
                </p>
              )}
            </div>
            <Button type="submit" size="lg" disabled={pending} className="w-full">
              {pending && <Loader2Icon aria-hidden className="animate-spin" />}
              {submitLabel(isSignUp, pending)}
            </Button>
          </form>
        </CardContent>
        <CardFooter className="justify-center text-muted-foreground">
          {isSignUp ? "Already have an account?" : "New here?"}
          <Button variant="link" className="px-1.5" onClick={switchMode}>
            {isSignUp ? "Sign in" : "Create an account"}
          </Button>
        </CardFooter>
      </Card>
    </main>
  )
}

/** Signs in or up; resolves to the failure, if any, whether reported or thrown. */
async function submitCredentials(mode: Mode, email: string, password: string): Promise<unknown> {
  try {
    const { error } =
      mode === "sign-up"
        ? await authClient.signUp.email({ email, password, name: "" })
        : await authClient.signIn.email({ email, password })
    return error ?? undefined
  } catch (error) {
    // No response at all, e.g. offline.
    return error
  }
}

/** Mirrors the API's rules so most mistakes are caught before a request. */
function validate(mode: Mode, email: string, password: string): FieldErrors {
  const errors: FieldErrors = {}
  if (!/^[^\s@]+@[^\s@]+$/.test(email.trim())) errors.email = "Enter a valid email address."
  if (!password) errors.password = "Enter your password."
  else if (mode === "sign-up" && password.length < PASSWORD_MIN_LENGTH) {
    errors.password = `Use at least ${PASSWORD_MIN_LENGTH} characters for your password.`
  } else if (mode === "sign-up" && password.length > PASSWORD_MAX_LENGTH) {
    errors.password = `Use at most ${PASSWORD_MAX_LENGTH} characters for your password.`
  }
  return errors
}

function describedBy(...ids: (string | false | undefined)[]): string | undefined {
  return ids.filter(Boolean).join(" ") || undefined
}

function FieldError({ id, message }: { id: string; message?: string }) {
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
function PasswordInput({ inputRef, invalid, describedBy, onChange, ...input }: PasswordInputProps) {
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

function submitLabel(isSignUp: boolean, pending: boolean): string {
  if (isSignUp) return pending ? "Creating account…" : "Create account"
  return pending ? "Signing in…" : "Sign in"
}

/** `RequireSession` stores the original location in navigation state. */
function returnPath(state: unknown): string {
  if (
    typeof state === "object" &&
    state !== null &&
    "from" in state &&
    typeof state.from === "string"
  ) {
    return state.from
  }
  return "/"
}
