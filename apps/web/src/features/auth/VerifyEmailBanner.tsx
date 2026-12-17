import { MailIcon } from "lucide-react"
import { useEffect, useState } from "react"
import { toast } from "sonner"
import { describeError } from "../../api/describe-error"
import { authClient } from "@/api/auth-client"
import { failureOf } from "@/api/auth-errors"
import { Button } from "@/components/ui/button"

/** Matches the API's limit of 3 resends a minute, so the button rarely meets a 429. */
export const RESEND_COOLDOWN_MS = 60_000

/**
 * Asks unverified users to confirm their email. Verification is soft: nothing is blocked, so this
 * stays a quiet bar rather than a dialog. The address itself is not shown, by design.
 */
export function VerifyEmailBanner({ email }: { email: string }) {
  const [sending, setSending] = useState(false)
  const [coolingDown, setCoolingDown] = useState(false)

  useEffect(() => {
    if (!coolingDown) return
    const timer = setTimeout(() => setCoolingDown(false), RESEND_COOLDOWN_MS)
    return () => clearTimeout(timer)
  }, [coolingDown])

  async function resend() {
    setSending(true)
    const error = await failureOf(() => authClient.sendVerificationEmail({ email }))
    setSending(false)
    if (error) {
      toast.error(`Couldn’t send the email: ${describeError(error)}`)
      return
    }
    toast.success("Sent. Check your inbox for the link.")
    setCoolingDown(true)
  }

  return (
    <aside
      aria-label="Email confirmation"
      className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b bg-muted px-4 py-2 text-sm"
    >
      <MailIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      <p>
        Confirm your email with the link we sent, so you can reset your password if you need to.
      </p>
      <Button
        variant="link"
        size="sm"
        className="h-auto px-0"
        disabled={sending || coolingDown}
        onClick={() => void resend()}
      >
        {coolingDown ? "Email sent" : sending ? "Sending…" : "Resend email"}
      </Button>
    </aside>
  )
}
