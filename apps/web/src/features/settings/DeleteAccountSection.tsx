import { useQueryClient } from "@tanstack/react-query"
import { Loader2Icon } from "lucide-react"
import { useId, useRef, useState, type SubmitEvent } from "react"
import { useNavigate } from "react-router"
import { toast } from "sonner"
import { describeError } from "../../api/describe-error"
import { authClient, recheckSession } from "@/api/auth-client"
import { FieldError, PasswordInput } from "@/components/FormFields"
import { errorCode, failureOf } from "@/api/auth-errors"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { SettingsCard } from "./SettingsCard"

/**
 * Deletes the account after the password is confirmed. The API removes the GIFs and share links
 * with it; stored files go in the next hourly sweep.
 */
export function DeleteAccountSection() {
  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string>()
  const [pending, setPending] = useState(false)
  const passwordInput = useRef<HTMLInputElement>(null)
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const ids = { password: useId(), error: useId() }

  function changeOpen(next: boolean) {
    if (pending) return
    setOpen(next)
    setPassword("")
    setError(undefined)
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!password) {
      setError("Enter your password to confirm.")
      return passwordInput.current?.focus()
    }

    setPending(true)
    const failure = await failureOf(() => authClient.deleteUser({ password }))
    setPending(false)
    if (errorCode(failure) === "INVALID_PASSWORD") {
      setError("That isn’t your password.")
      return passwordInput.current?.focus()
    }
    if (failure) {
      setError(describeError(failure))
      return passwordInput.current?.focus()
    }
    queryClient.clear()
    recheckSession()
    toast.success("Your account and its GIFs were deleted.")
    navigate("/sign-in", { replace: true })
  }

  return (
    <SettingsCard
      title="Delete account"
      description="Removes your account, every GIF in it and every share link. This can’t be undone."
      danger
    >
      <AlertDialog open={open} onOpenChange={changeOpen}>
        <AlertDialogTrigger render={<Button variant="destructive" />}>
          Delete account…
        </AlertDialogTrigger>
        <AlertDialogContent initialFocus={passwordInput}>
          <form onSubmit={handleSubmit} noValidate className="grid gap-4">
            <AlertDialogHeader>
              <AlertDialogTitle>Delete your account?</AlertDialogTitle>
              <AlertDialogDescription>
                Your GIFs and their share links go with it. Enter your password to confirm.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <div className="space-y-1.5">
              <Label htmlFor={ids.password}>Password</Label>
              <PasswordInput
                inputRef={passwordInput}
                id={ids.password}
                value={password}
                onChange={(value) => {
                  setPassword(value)
                  setError(undefined)
                }}
                autoComplete="current-password"
                invalid={Boolean(error)}
                describedBy={error ? ids.error : undefined}
              />
              <FieldError id={ids.error} message={error} />
            </div>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={pending}>Keep my account</AlertDialogCancel>
              <Button type="submit" variant="destructive" disabled={pending}>
                {pending && <Loader2Icon aria-hidden className="animate-spin" />}
                {pending ? "Deleting…" : "Delete account"}
              </Button>
            </AlertDialogFooter>
          </form>
        </AlertDialogContent>
      </AlertDialog>
    </SettingsCard>
  )
}
