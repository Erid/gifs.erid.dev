import { useQueryClient } from "@tanstack/react-query"
import { Loader2Icon } from "lucide-react"
import { useId, useRef, useState, type SubmitEvent } from "react"
import { toast } from "sonner"
import { describeError } from "../../api/describe-error"
import { authClient } from "@/api/auth-client"
import { describedBy, FieldError, PasswordInput } from "@/components/FormFields"
import {
  newPasswordProblem,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from "@/features/auth/password"
import { errorCode, failureOf } from "@/api/auth-errors"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { sessionsKey } from "./use-sessions"
import { SettingsCard } from "./SettingsCard"

type FieldErrors = { current?: string; next?: string }

/** Changes the password and signs out every other device, which may have known the old one. */
export function PasswordSection({ userId }: { userId: string }) {
  const queryClient = useQueryClient()
  const [current, setCurrent] = useState("")
  const [next, setNext] = useState("")
  const [errors, setErrors] = useState<FieldErrors>({})
  const [pending, setPending] = useState(false)
  const currentInput = useRef<HTMLInputElement>(null)
  const nextInput = useRef<HTMLInputElement>(null)
  const ids = {
    current: useId(),
    currentError: useId(),
    next: useId(),
    nextError: useId(),
    hint: useId(),
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const problems: FieldErrors = {
      current: current ? undefined : "Enter your current password.",
      next: newPasswordProblem(next),
    }
    setErrors(problems)
    if (problems.current) return currentInput.current?.focus()
    if (problems.next) return nextInput.current?.focus()

    setPending(true)
    const failure = await failureOf(() =>
      authClient.changePassword({
        currentPassword: current,
        newPassword: next,
        revokeOtherSessions: true,
      }),
    )
    setPending(false)
    if (errorCode(failure) === "INVALID_PASSWORD") {
      setErrors({ current: "That isn’t your current password." })
      return currentInput.current?.focus()
    }
    if (failure) return toast.error(`Couldn’t change your password: ${describeError(failure)}`)
    setCurrent("")
    setNext("")
    void queryClient.invalidateQueries({ queryKey: sessionsKey(userId) })
    toast.success("Password changed. Other devices were signed out.")
  }

  return (
    <SettingsCard title="Password" description="Changing it signs you out on every other device.">
      <form className="space-y-4" onSubmit={handleSubmit} noValidate>
        <div className="space-y-1.5">
          <Label htmlFor={ids.current}>Current password</Label>
          <PasswordInput
            inputRef={currentInput}
            id={ids.current}
            value={current}
            onChange={(value) => {
              setCurrent(value)
              setErrors({ ...errors, current: undefined })
            }}
            autoComplete="current-password"
            invalid={Boolean(errors.current)}
            describedBy={errors.current ? ids.currentError : undefined}
          />
          <FieldError id={ids.currentError} message={errors.current} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={ids.next}>New password</Label>
          <PasswordInput
            inputRef={nextInput}
            id={ids.next}
            value={next}
            onChange={(value) => {
              setNext(value)
              setErrors({ ...errors, next: undefined })
            }}
            autoComplete="new-password"
            invalid={Boolean(errors.next)}
            describedBy={describedBy(errors.next && ids.nextError, ids.hint)}
          />
          <FieldError id={ids.nextError} message={errors.next} />
          <p id={ids.hint} className="text-xs text-muted-foreground">
            {PASSWORD_MIN_LENGTH} to {PASSWORD_MAX_LENGTH} characters.
          </p>
        </div>
        <Button type="submit" size="lg" disabled={pending}>
          {pending && <Loader2Icon aria-hidden className="animate-spin" />}
          {pending ? "Changing…" : "Change password"}
        </Button>
      </form>
    </SettingsCard>
  )
}
