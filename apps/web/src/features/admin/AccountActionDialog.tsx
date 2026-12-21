import { Loader2Icon, TriangleAlertIcon } from "lucide-react"
import type { RefObject } from "react"
import { toast } from "sonner"
import { errorCode } from "@/api/auth-errors"
import { describeError } from "@/api/describe-error"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { isAdmin } from "@/features/auth/is-admin"
import { accountName } from "./account-name"
import { findActionsButton } from "./AccountActions"
import { useAccountAction, type AccountAction } from "./use-account-actions"
import type { Account } from "./use-accounts"

type AccountActionDialogProps = {
  /** The signed-in admin. */
  userId: string
  account: Account
  action: AccountAction
  open: boolean
  onClose: () => void
  /** Where focus goes when the account is no longer listed. */
  fallbackFocus: RefObject<HTMLElement | null>
}

/**
 * Says who is affected and what will happen, then does it. Stays open while the request runs and
 * if it fails.
 */
export function AccountActionDialog(props: AccountActionDialogProps) {
  const { userId, account, action, open, onClose, fallbackFocus } = props
  const { mutate, isPending, error, reset } = useAccountAction(userId)
  const name = accountName(account)
  const copy = COPY[action]
  const isGone = errorCode(error) === "USER_NOT_FOUND"

  function close() {
    if (isPending) return
    onClose()
    reset()
  }

  function confirm() {
    if (isPending || isGone) return
    mutate(
      { action, accountId: account.id },
      {
        onSuccess: () => {
          toast.success(copy.done(name))
          onClose()
        },
      },
    )
  }

  return (
    <AlertDialog open={open} onOpenChange={(next) => !next && close()}>
      <AlertDialogContent finalFocus={() => findActionsButton(account.id) ?? fallbackFocus.current}>
        <AlertDialogHeader>
          <AlertDialogTitle className="break-all">{copy.title(name)}</AlertDialogTitle>
          {/* All of it is read out when the dialog opens, including who is affected. */}
          <AlertDialogDescription render={<div />} className="space-y-3">
            <p className="font-medium break-all text-foreground">{account.email}</p>
            {isAdmin(account) && (
              <p className="flex justify-center gap-2 text-foreground sm:justify-start">
                <TriangleAlertIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
                This account is an admin.
              </p>
            )}
            <p>{copy.effect}</p>
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error && (
          <p role="alert" className="text-center text-sm text-destructive sm:text-left">
            {isGone ? "This account no longer exists." : describeError(error)}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>{isGone ? "Close" : "Cancel"}</AlertDialogCancel>
          {!isGone && (
            // aria-disabled rather than disabled, so focus stays here if the request fails.
            <AlertDialogAction
              variant={copy.isDestructive ? "destructive" : "default"}
              aria-disabled={isPending}
              className="aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
              onClick={confirm}
            >
              {isPending && <Loader2Icon aria-hidden className="animate-spin" />}
              {isPending ? copy.pending : copy.confirm}
            </AlertDialogAction>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

type ActionCopy = {
  title: (name: string) => string
  effect: string
  confirm: string
  pending: string
  done: (name: string) => string
  isDestructive: boolean
}

const COPY: Record<AccountAction, ActionCopy> = {
  ban: {
    title: (name) => `Ban ${name}?`,
    effect:
      "They are signed out everywhere and can’t sign in until you unban them. Their GIFs are kept, and links they shared keep working.",
    confirm: "Ban account",
    pending: "Banning…",
    done: (name) => `${name} is banned.`,
    isDestructive: true,
  },
  unban: {
    title: (name) => `Unban ${name}?`,
    effect: "They can sign in again. Devices that were signed out stay signed out.",
    confirm: "Unban account",
    pending: "Unbanning…",
    done: (name) => `${name} can sign in again.`,
    isDestructive: false,
  },
  "revoke-sessions": {
    title: (name) => `Sign ${name} out everywhere?`,
    effect: "Every device is signed out. They can sign in again with their password.",
    confirm: "Sign out everywhere",
    pending: "Signing out…",
    done: (name) => `${name} is signed out everywhere.`,
    isDestructive: false,
  },
  remove: {
    title: (name) => `Remove ${name}?`,
    effect:
      "This permanently deletes the account and all its GIFs, and every link they shared stops working. It can’t be undone.",
    confirm: "Remove account",
    pending: "Removing…",
    done: (name) => `${name} was removed.`,
    isDestructive: true,
  },
}
