import { Loader2Icon } from "lucide-react"
import { useId, useRef, useState, type SubmitEvent } from "react"
import { Link, useLocation, useNavigate } from "react-router"
import { describeError } from "../../api/describe-error"
import { authClient } from "@/api/auth-client"
import { AuthLayout } from "./AuthLayout"
import { describedBy, FieldError, FormAlert, PasswordInput } from "@/components/FormFields"
import { newPasswordProblem, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "./password"
import { errorCode, failureOf } from "@/api/auth-errors"
import { isUsernameTaken, USERNAME_HINT, USERNAME_TAKEN, usernameProblem } from "./username"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

type Mode = "sign-in" | "sign-up"

type FieldErrors = { email?: string; username?: string; password?: string }

type Credentials = { email: string; username: string; password: string }

/** Sign-in and sign-up in one form. After success, returns to the page that required a session. */
export function AuthPage() {
  const [mode, setMode] = useState<Mode>("sign-in")
  const [email, setEmail] = useState("")
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [serverError, setServerError] = useState<string>()
  const [pending, setPending] = useState(false)
  const emailInput = useRef<HTMLInputElement>(null)
  const usernameInput = useRef<HTMLInputElement>(null)
  const passwordInput = useRef<HTMLInputElement>(null)
  const navigate = useNavigate()
  const location = useLocation()
  const ids = {
    email: useId(),
    emailError: useId(),
    username: useId(),
    usernameError: useId(),
    usernameHint: useId(),
    password: useId(),
    passwordError: useId(),
    hint: useId(),
  }
  const isSignUp = mode === "sign-up"

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const credentials = { email: email.trim(), username: username.trim(), password }
    const problems = validate(mode, credentials)
    setFieldErrors(problems)
    setServerError(undefined)
    if (focusFirstInvalid(problems)) return

    setPending(true)
    const error = await submitCredentials(mode, credentials)
    setPending(false)
    if (errorCode(error) === "USERNAME_IS_ALREADY_TAKEN") {
      setFieldErrors({ username: USERNAME_TAKEN })
      usernameInput.current?.focus()
      return
    }
    if (error) {
      setServerError(describeError(error))
      return
    }
    navigate(returnPath(location.state), { replace: true })
  }

  /** Focusing the first invalid field makes screen readers read its error. */
  function focusFirstInvalid(problems: FieldErrors): boolean {
    const first = problems.email
      ? emailInput
      : problems.username
        ? usernameInput
        : problems.password
          ? passwordInput
          : undefined
    first?.current?.focus()
    return Boolean(first)
  }

  /** Warns about a taken username as soon as the person moves on, not only on submit. */
  async function checkUsername() {
    const candidate = username.trim()
    if (usernameProblem(candidate)) return
    const taken = await isUsernameTaken(candidate)
    // Ignore the answer if the field changed while the request was out.
    if (taken && usernameInput.current?.value.trim() === candidate) {
      setFieldErrors((errors) => ({ ...errors, username: USERNAME_TAKEN }))
    }
  }

  function switchMode() {
    setMode(isSignUp ? "sign-in" : "sign-up")
    setFieldErrors({})
    setServerError(undefined)
  }

  return (
    <AuthLayout
      title={isSignUp ? "Create your account" : "Sign in to GIF Share"}
      description={
        isSignUp ? "Upload, tag and share your GIFs." : "Welcome back. Sign in to see your GIFs."
      }
      footer={
        <>
          {isSignUp ? "Already have an account?" : "New here?"}
          <Button variant="link" className="px-1.5" onClick={switchMode}>
            {isSignUp ? "Sign in" : "Create an account"}
          </Button>
        </>
      }
    >
      <form className="space-y-4" onSubmit={handleSubmit} noValidate>
        <FormAlert>{serverError}</FormAlert>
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
        {isSignUp && (
          <div className="space-y-1.5">
            <Label htmlFor={ids.username}>Username</Label>
            <Input
              ref={usernameInput}
              id={ids.username}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              required
              value={username}
              onChange={(event) => {
                setUsername(event.target.value)
                setFieldErrors({ ...fieldErrors, username: undefined })
              }}
              onBlur={() => void checkUsername()}
              aria-invalid={fieldErrors.username ? true : undefined}
              aria-describedby={describedBy(
                fieldErrors.username && ids.usernameError,
                ids.usernameHint,
              )}
              className="h-9"
            />
            <FieldError id={ids.usernameError} message={fieldErrors.username} />
            <p id={ids.usernameHint} className="text-xs text-muted-foreground">
              {USERNAME_HINT} Shown instead of your email.
            </p>
          </div>
        )}
        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between">
            <Label htmlFor={ids.password}>Password</Label>
            {!isSignUp && (
              <Link
                to="/forgot-password"
                className="rounded-sm text-sm text-muted-foreground underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                Forgot password?
              </Link>
            )}
          </div>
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
    </AuthLayout>
  )
}

/** Signs in or up; resolves to the failure, if any. */
function submitCredentials(mode: Mode, { email, username, password }: Credentials) {
  return failureOf(() =>
    mode === "sign-up"
      ? authClient.signUp.email({ email, password, name: "", username })
      : authClient.signIn.email({ email, password }),
  )
}

/** Mirrors the API's rules so most mistakes are caught before a request. */
function validate(mode: Mode, { email, username, password }: Credentials): FieldErrors {
  const errors: FieldErrors = {}
  if (!/^[^\s@]+@[^\s@]+$/.test(email)) errors.email = "Enter a valid email address."
  if (mode === "sign-up") errors.username = usernameProblem(username)
  if (mode === "sign-up") errors.password = newPasswordProblem(password)
  else if (!password) errors.password = "Enter your password."
  return errors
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
