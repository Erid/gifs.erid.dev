import { Loader2Icon } from "lucide-react"
import { useId, useRef, useState, type SubmitEvent } from "react"
import { toast } from "sonner"
import { describeError } from "@/api/describe-error"
import { authClient, recheckSession } from "@/api/auth-client"
import { describedBy, FieldError } from "@/components/FormFields"
import { errorCode, failureOf } from "@/api/auth-errors"
import { displayName, type NamedUser } from "@/features/auth/display-name"
import {
  isUsernameTaken,
  USERNAME_HINT,
  USERNAME_TAKEN,
  usernameProblem,
} from "@/features/auth/username"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { SettingsCard } from "./SettingsCard"

/**
 * The username shown across the app. Accounts from before usernames start with the email's
 * first part filled in as a suggestion. The email appears here, and only here, read-only.
 */
export function ProfileSection({ user }: { user: NamedUser }) {
  const current = displayName(user)
  const [username, setUsername] = useState(current)
  const [error, setError] = useState<string>()
  const [pending, setPending] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const ids = { username: useId(), error: useId(), hint: useId() }
  const unchanged = username.trim() === (user.displayUsername || user.username)

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const candidate = username.trim()
    const problem = usernameProblem(candidate)
    if (problem) {
      setError(problem)
      return input.current?.focus()
    }

    setPending(true)
    // The API copies the new spelling into displayUsername as well.
    const failure = await failureOf(() => authClient.updateUser({ username: candidate }))
    setPending(false)
    if (errorCode(failure) === "USERNAME_IS_ALREADY_TAKEN") {
      setError(USERNAME_TAKEN)
      return input.current?.focus()
    }
    if (failure) return toast.error(`Couldn’t save: ${describeError(failure)}`)
    recheckSession()
    toast.success("Username saved")
  }

  async function checkAvailability() {
    const candidate = username.trim()
    if (unchanged || usernameProblem(candidate)) return
    const taken = await isUsernameTaken(candidate)
    // A case-only change of your own name reads as taken; the save itself allows it.
    const ownName = candidate.toLowerCase() === user.username
    if (taken && !ownName && input.current?.value.trim() === candidate) setError(USERNAME_TAKEN)
  }

  return (
    <SettingsCard title="Profile" description="Your username is what GIF Share shows for you.">
      <form className="space-y-4" onSubmit={handleSubmit} noValidate>
        <div className="space-y-1.5">
          <Label htmlFor={ids.username}>Username</Label>
          <div className="flex gap-2">
            <Input
              ref={input}
              id={ids.username}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              value={username}
              onChange={(event) => {
                setUsername(event.target.value)
                setError(undefined)
              }}
              onBlur={() => void checkAvailability()}
              aria-invalid={error ? true : undefined}
              aria-describedby={describedBy(error && ids.error, ids.hint)}
              className="h-9"
            />
            <Button type="submit" size="lg" disabled={pending || unchanged}>
              {pending && <Loader2Icon aria-hidden className="animate-spin" />}
              {pending ? "Saving…" : "Save"}
            </Button>
          </div>
          <FieldError id={ids.error} message={error} />
          <p id={ids.hint} className="text-xs text-muted-foreground">
            {USERNAME_HINT}
          </p>
        </div>
        <p className="text-sm text-muted-foreground">
          Signed in with <span className="font-medium text-foreground">{user.email}</span>. Only you
          see this.
        </p>
      </form>
    </SettingsCard>
  )
}
