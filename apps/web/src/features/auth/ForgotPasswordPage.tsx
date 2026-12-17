import { Loader2Icon, MailCheckIcon } from "lucide-react"
import { useId, useRef, useState, type SubmitEvent } from "react"
import { Link } from "react-router"
import { describeError } from "../../api/describe-error"
import { authClient } from "@/api/auth-client"
import { AuthLayout } from "./AuthLayout"
import { FieldError, FormAlert } from "@/components/FormFields"
import { failureOf } from "@/api/auth-errors"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

/**
 * Asks for a reset link. The answer is the same whether or not the address has an account, so the
 * page can't be used to find out who has one.
 */
export function ForgotPasswordPage() {
  const [email, setEmail] = useState("")
  const [emailError, setEmailError] = useState<string>()
  const [serverError, setServerError] = useState<string>()
  const [pending, setPending] = useState(false)
  const [sent, setSent] = useState(false)
  const emailInput = useRef<HTMLInputElement>(null)
  const ids = { email: useId(), emailError: useId() }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const address = email.trim()
    setServerError(undefined)
    if (!/^[^\s@]+@[^\s@]+$/.test(address)) {
      setEmailError("Enter a valid email address.")
      emailInput.current?.focus()
      return
    }

    setPending(true)
    // The API builds the link itself; nothing about where it leads comes from here.
    const error = await failureOf(() => authClient.requestPasswordReset({ email: address }))
    setPending(false)
    if (error) setServerError(describeError(error))
    else setSent(true)
  }

  if (sent) {
    return (
      <AuthLayout
        title="Check your inbox"
        description="If an account uses that address, a link to choose a new password is on its way."
        footer={<BackToSignIn />}
      >
        <p role="status" className="flex gap-3 text-sm text-muted-foreground">
          <MailCheckIcon aria-hidden className="size-5 shrink-0 text-success" />
          The link works for one hour. Nothing arrived? Check your spam folder, or try again in a
          minute.
        </p>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      title="Reset your password"
      description="Enter the email you signed up with and we’ll send you a link."
      footer={<BackToSignIn />}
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
              setEmailError(undefined)
            }}
            aria-invalid={emailError ? true : undefined}
            aria-describedby={emailError ? ids.emailError : undefined}
            className="h-9"
          />
          <FieldError id={ids.emailError} message={emailError} />
        </div>
        <Button type="submit" size="lg" disabled={pending} className="w-full">
          {pending && <Loader2Icon aria-hidden className="animate-spin" />}
          {pending ? "Sending link…" : "Send reset link"}
        </Button>
      </form>
    </AuthLayout>
  )
}

function BackToSignIn() {
  return (
    <Link to="/sign-in" className="font-medium text-primary underline-offset-4 hover:underline">
      Back to sign in
    </Link>
  )
}
