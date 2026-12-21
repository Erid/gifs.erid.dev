import { SearchXIcon, TriangleAlertIcon, UsersIcon } from "lucide-react"
import { Link } from "react-router"
import { describeError } from "@/api/describe-error"
import { StateMessage } from "@/components/StateMessage"
import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { isAdmin } from "@/features/auth/is-admin"
import { isBanned } from "./account-status"
import { AccountActions } from "./AccountActions"
import type { AccountAction } from "./use-account-actions"
import type { Account } from "./use-accounts"

type AccountListProps = {
  accounts: Account[] | undefined
  /** The signed-in admin, whose own row leads to settings. */
  currentUserId: string
  error: Error | null
  onRetry: () => void
  /** The active search; empty for every account. */
  search: string
  onClearSearch: () => void
  /** True while another page or search loads and the previous one is still shown. */
  isUpdating: boolean
  onChooseAction: (account: Account, action: AccountAction) => void
}

/** A page of accounts, with distinct loading, failure, empty and no-match states. */
export function AccountList(props: AccountListProps) {
  const { accounts, currentUserId, error, onRetry, search, onClearSearch, isUpdating } = props

  // Also replaces accounts already shown: a status that can't be refreshed may be out of date, and
  // after losing access they must not stay on screen.
  if (error) {
    return (
      <StateMessage
        role="alert"
        tone="destructive"
        icon={<TriangleAlertIcon />}
        title="Accounts couldn’t be loaded."
        description={describeError(error)}
        action={
          <Button variant="outline" onClick={onRetry}>
            Try again
          </Button>
        }
      />
    )
  }

  if (!accounts) {
    return (
      <ul aria-label="Loading accounts" aria-busy="true" className={listClass}>
        {[1, 2, 3, 4].map((row) => (
          <li key={row} className="space-y-2 px-4 py-3">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-4 w-48" />
          </li>
        ))}
      </ul>
    )
  }

  if (accounts.length === 0 && search) {
    return (
      <StateMessage
        label="Search results"
        icon={<SearchXIcon />}
        title={`No accounts match “${search}”`}
        description="Check the spelling, or switch between email and username."
        action={
          <Button variant="outline" onClick={onClearSearch}>
            Clear search
          </Button>
        }
      />
    )
  }

  if (accounts.length === 0) {
    return (
      <StateMessage
        label="Accounts"
        icon={<UsersIcon />}
        title="No accounts yet"
        description="People appear here once they sign up."
      />
    )
  }

  return (
    <ul aria-label="Accounts" aria-busy={isUpdating} className={listClass}>
      {accounts.map((account) => (
        <AccountRow
          key={account.id}
          account={account}
          isYou={account.id === currentUserId}
          onChooseAction={(action) => props.onChooseAction(account, action)}
        />
      ))}
    </ul>
  )
}

const listClass = "divide-y rounded-xl border bg-card"

type AccountRowProps = {
  account: Account
  isYou: boolean
  onChooseAction: (action: AccountAction) => void
}

/** One account. The badges sit below the name on phones and beside it on wider screens. */
function AccountRow({ account, isYou, onChooseAction }: AccountRowProps) {
  const username = account.displayUsername || account.username
  return (
    <li className="flex min-h-16 items-center gap-3 px-4 py-3">
      <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 font-medium">
            {username ? (
              <span className="truncate">{username}</span>
            ) : (
              <span className="text-muted-foreground">No username</span>
            )}
            {isYou && <Badge variant="outline">You</Badge>}
          </p>
          {/* Wraps instead of being cut off: it is what tells similar accounts apart. */}
          <p className="text-sm break-all text-muted-foreground">{account.email}</p>
        </div>
        <div className="flex gap-2 sm:grid sm:grid-cols-[3.5rem_4.5rem]">
          <Badge variant={isAdmin(account) ? "default" : "secondary"}>
            {isAdmin(account) ? "Admin" : "User"}
          </Badge>
          {isBanned(account) ? (
            <Badge variant="destructive">Banned</Badge>
          ) : (
            <Badge variant="outline">Active</Badge>
          )}
        </div>
      </div>
      {/* The server refuses to ban or remove your own account here. */}
      <div className="flex shrink-0 justify-end sm:w-20">
        {isYou ? (
          <Link to="/settings" className={buttonVariants({ variant: "outline", size: "sm" })}>
            Settings
          </Link>
        ) : (
          <AccountActions account={account} onChoose={onChooseAction} />
        )}
      </div>
    </li>
  )
}
