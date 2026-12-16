import { useEffect } from "react"
import { useSearchParams } from "react-router"
import { toast } from "sonner"

/**
 * The verification link returns to `/?verified=1`, with `&error=…` when the link was bad (see
 * docs/architecture.md). Says how it went once, then removes the parameters from the address.
 */
export function useVerifiedNotice() {
  const [params, setParams] = useSearchParams()
  const verified = params.get("verified")
  const error = params.get("error")

  useEffect(() => {
    if (!verified) return
    // Fixed ids, so a repeated effect (React's StrictMode) shows the toast once.
    if (error) {
      toast.error("That confirmation link has expired or was already used. Send a new one.", {
        id: "email-verified",
      })
    } else {
      toast.success("Email confirmed. Thanks!", { id: "email-verified" })
    }
    setParams(
      (current) => {
        current.delete("verified")
        current.delete("error")
        return current
      },
      { replace: true },
    )
  }, [verified, error, setParams])
}
