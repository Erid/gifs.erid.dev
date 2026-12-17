import { Loader2Icon } from "lucide-react"
import { useId, useRef, useState, type SubmitEvent } from "react"
import { Link, useNavigate, useSearchParams } from "react-router"
import { toast } from "sonner"
import { describeError } from "../../api/describe-error"
import { authClient } from "@/api/auth-client"
import { AuthLayout } from "./AuthLayout"
import { describedBy, FieldError, FormAlert, PasswordInput } from "@/components/FormFields"
import { newPasswordProblem, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "./password"
import { errorCode, failureOf } from "@/api/auth-errors"
import { Button, buttonVariants } from "@/components/ui/button"
import { Label } from "@/components/ui/label"

type FieldErrors = { password?: string; confirmation?: string }

/**
 * Opened from the reset email (`/reset-password?token=…`). Sets the new password, which signs
 * out every session, then sends the person to sign in with it.
 */
export function ResetPasswordPage() {
  const [params] = useSearchParams()
  const token = params.get("token")
  const [password, setPassword] = useState("")
  const [confirmation, setConfirmation] = useState("")
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [serverError, setServerError] = useState<string>()
  const [expired, setExpired] = useState(!token)
  const [pending, setPending] = useState(false)
  const passwordInput = useRef<HTMLInputElement>(null)
  const confirmationInput = useRef<HTMLInputElement>(null)
  const navigate = useNavigate()
  const ids = {
    password: useId(),
    passwordError: useId(),
    hint: useId(),
    confirmation: useId(),
    confirmationError: useId(),
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const problems: FieldErrors = {
      password: newPasswordProblem(password),
      confirmation:
        confirmation === password ? undefined : "The two passwords don’t match. Type it again.",
    }
    setFieldErrors(problems)
    setServerError(undefined)
    if (problems.password) return passwordInput.current?.focus()
    if (problems.confirmation) return confirmationInput.current?.focus()

    setPending(true)
    const error = await failureOf(() =>
      authClient.resetPassword({ newPassword: password, token: token ?? "" }),
    )
    setPending(false)
    if (errorCode(error) === "INVALID_TOKEN") return setExpired(true)
    if (error) return setServerError(describeError(error))
    toast.success("Password changed. Sign in with your new password.")
    navigate("/sign-in", { replace: true })
  }

  if (expired) {
    return (
      <AuthLayout
        title="This link has expired"
        description="Reset links work once, for one hour. Ask for a new one and use the latest email."
      >
        <Link to="/forgot-password" className={buttonVariants({ size: "lg", className: "w-full" })}>
          Send a new link
        </Link>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      title="Choose a new password"
      description="You’ll be signed out everywhere, then sign in with the new password."
    >
      <form className="space-y-4" onSubmit={handleSubmit} noValidate>
        <FormAlert>{serverError}</FormAlert>
        <div className="space-y-1.5">
          <Label htmlFor={ids.password}>New password</Label>
          <PasswordInput
            inputRef={passwordInput}
            id={ids.password}
            value={password}
            onChange={(value) => {
              setPassword(value)
              setFieldErrors({ ...fieldErrors, password: undefined })
            }}
            autoComplete="new-password"
            invalid={Boolean(fieldErrors.password)}
            describedBy={describedBy(fieldErrors.password && ids.passwordError, ids.hint)}
          />
          <FieldError id={ids.passwordError} message={fieldErrors.password} />
          <p id={ids.hint} className="text-xs text-muted-foreground">
            {PASSWORD_MIN_LENGTH} to {PASSWORD_MAX_LENGTH} characters.
          </p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={ids.confirmation}>Confirm new password</Label>
          <PasswordInput
            inputRef={confirmationInput}
            id={ids.confirmation}
            value={confirmation}
            onChange={(value) => {
              setConfirmation(value)
              setFieldErrors({ ...fieldErrors, confirmation: undefined })
            }}
            autoComplete="new-password"
            invalid={Boolean(fieldErrors.confirmation)}
            describedBy={fieldErrors.confirmation ? ids.confirmationError : undefined}
          />
          <FieldError id={ids.confirmationError} message={fieldErrors.confirmation} />
        </div>
        <Button type="submit" size="lg" disabled={pending} className="w-full">
          {pending && <Loader2Icon aria-hidden className="animate-spin" />}
          {pending ? "Saving…" : "Set new password"}
        </Button>
      </form>
    </AuthLayout>
  )
}
