import { useId, useState, type SubmitEvent } from "react"
import { useLocation, useNavigate } from "react-router"
import { authClient } from "./auth-client"

type Mode = "sign-in" | "sign-up"

export const PASSWORD_MIN_LENGTH = 8
export const PASSWORD_MAX_LENGTH = 128

/** Sign-in and sign-up in one form. After success, returns to the page that required a session. */
export function AuthPage() {
  const [mode, setMode] = useState<Mode>("sign-in")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string>()
  const [pending, setPending] = useState(false)
  const navigate = useNavigate()
  const location = useLocation()
  const ids = { email: useId(), password: useId(), hint: useId(), error: useId() }
  const isSignUp = mode === "sign-up"

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const problem = validate(mode, email, password)
    if (problem) {
      setError(problem)
      return
    }
    setError(undefined)
    setPending(true)
    const { error: authError } = isSignUp
      ? await authClient.signUp.email({ email: email.trim(), password, name: "" })
      : await authClient.signIn.email({ email: email.trim(), password })
    setPending(false)
    if (authError) {
      setError(authError.message ?? "Something went wrong. Try again.")
      return
    }
    navigate(returnPath(location.state), { replace: true })
  }

  function switchMode() {
    setMode(isSignUp ? "sign-in" : "sign-up")
    setError(undefined)
  }

  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-xl border border-border bg-card p-6 shadow-sm">
        <h1 className="text-xl font-semibold">
          {isSignUp ? "Create your account" : "Sign in to GIF Share"}
        </h1>
        <form className="mt-6 space-y-4" onSubmit={handleSubmit} noValidate>
          <div className="space-y-1">
            <label htmlFor={ids.email} className="block text-sm font-medium">
              Email
            </label>
            <input
              id={ids.email}
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className={inputClass}
            />
          </div>
          <div className="space-y-1">
            <label htmlFor={ids.password} className="block text-sm font-medium">
              Password
            </label>
            <input
              id={ids.password}
              type="password"
              autoComplete={isSignUp ? "new-password" : "current-password"}
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              aria-describedby={isSignUp ? ids.hint : undefined}
              className={inputClass}
            />
            {isSignUp && (
              <p id={ids.hint} className="text-xs text-muted-foreground">
                {PASSWORD_MIN_LENGTH} to {PASSWORD_MAX_LENGTH} characters.
              </p>
            )}
          </div>
          {error && (
            <p
              id={ids.error}
              role="alert"
              className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={pending}
            className="w-full rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
          >
            {pending ? "Please wait…" : isSignUp ? "Create account" : "Sign in"}
          </button>
        </form>
        <p className="mt-4 text-center text-sm text-muted-foreground">
          {isSignUp ? "Already have an account?" : "New here?"}{" "}
          <button
            type="button"
            onClick={switchMode}
            className="font-medium text-primary hover:underline"
          >
            {isSignUp ? "Sign in" : "Create an account"}
          </button>
        </p>
      </div>
    </main>
  )
}

const inputClass =
  "block w-full rounded-md border border-input px-3 py-2 text-sm focus:border-ring focus:outline-2 focus:outline-ring/50"

/** Mirrors the API's rules so most mistakes are caught before a request. */
function validate(mode: Mode, email: string, password: string): string | undefined {
  if (!/^[^\s@]+@[^\s@]+$/.test(email.trim())) return "Enter a valid email address."
  if (!password) return "Enter your password."
  if (mode === "sign-up" && password.length < PASSWORD_MIN_LENGTH) {
    return `Use at least ${PASSWORD_MIN_LENGTH} characters for your password.`
  }
  if (mode === "sign-up" && password.length > PASSWORD_MAX_LENGTH) {
    return `Use at most ${PASSWORD_MAX_LENGTH} characters for your password.`
  }
  return undefined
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
