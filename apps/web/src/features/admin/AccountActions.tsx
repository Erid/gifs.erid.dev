import { BanIcon, EllipsisIcon, LogOutIcon, RotateCcwIcon, Trash2Icon } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { accountName } from "./account-name"
import { isBanned } from "./account-status"
import type { AccountAction } from "./use-account-actions"
import type { Account } from "./use-accounts"

type AccountActionsProps = {
  account: Account
  /** Asks for confirmation; nothing happens to the account yet. */
  onChoose: (action: AccountAction) => void
}

/** The menu of what an admin can do to one account. */
export function AccountActions({ account, onChoose }: AccountActionsProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Actions for ${accountName(account)}`}
            title="Actions"
            data-account-actions={account.id}
          >
            <EllipsisIcon aria-hidden />
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-52">
        {isBanned(account) ? (
          <DropdownMenuItem onClick={() => onChoose("unban")}>
            <RotateCcwIcon aria-hidden />
            Unban…
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem onClick={() => onChoose("ban")}>
            <BanIcon aria-hidden />
            Ban…
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onClick={() => onChoose("revoke-sessions")}>
          <LogOutIcon aria-hidden />
          Sign out everywhere…
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onClick={() => onChoose("remove")}>
          <Trash2Icon aria-hidden />
          Remove account…
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** The button of an account's menu, if the account is on screen. */
export function findActionsButton(accountId: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[data-account-actions="${CSS.escape(accountId)}"]`)
}
