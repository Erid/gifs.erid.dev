import { ArrowLeftIcon } from "lucide-react"
import { useRef } from "react"
import { Link } from "react-router"
import { AppHeader } from "@/components/AppHeader"
import { buttonVariants } from "@/components/ui/button"
import { displayName } from "@/features/auth/display-name"
import { useCurrentUser } from "@/features/auth/use-current-user"
import { useSignOut } from "@/features/auth/use-sign-out"
import { AccountList } from "./AccountList"
import { AccountPages, pageCount } from "./AccountPages"
import { AccountSearch } from "./AccountSearch"
import { useAccountQuery } from "./use-account-query"
import { useAccounts } from "./use-accounts"

/** Account management at /admin/accounts. Only rendered for admins (`RequireAdmin` in routes.tsx). */
export function AccountsPage() {
  const user = useCurrentUser()
  const signOut = useSignOut()

  return (
    <>
      <AppHeader name={displayName(user)} isAdmin onSignOut={() => void signOut()} />
      <main className="mx-auto max-w-4xl space-y-6 px-4 py-6">
        <div className="space-y-1">
          <Link to="/" className={buttonVariants({ variant: "link", className: "px-0" })}>
            <ArrowLeftIcon aria-hidden />
            Back to your library
          </Link>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">Manage accounts</h1>
        </div>
        <Accounts key={user.id} userId={user.id} />
      </main>
    </>
  )
}

function Accounts({ userId }: { userId: string }) {
  const { text, setText, query, setField, setPage, clearSearch } = useAccountQuery()
  const { data, error, isPlaceholderData, refetch } = useAccounts(userId, query)
  const searchInput = useRef<HTMLInputElement>(null)

  // Accounts were removed since, and this page is past the end: show the last one instead.
  // Adjusting state during render is React's recommended way to correct it before it shows.
  if (data && !isPlaceholderData && query.page > pageCount(data.total)) {
    setPage(pageCount(data.total))
  }

  return (
    <div className="space-y-4">
      <AccountSearch
        inputRef={searchInput}
        text={text}
        onTextChange={setText}
        field={query.field}
        onFieldChange={setField}
      />
      <AccountList
        accounts={data?.accounts}
        currentUserId={userId}
        error={error}
        onRetry={() => void refetch()}
        search={query.search}
        onClearSearch={() => {
          clearSearch()
          // The button goes away with the message it was in.
          searchInput.current?.focus()
        }}
        isUpdating={isPlaceholderData}
      />
      {data && !error && data.total > 0 && (
        <AccountPages
          page={query.page}
          total={data.total}
          isLoading={isPlaceholderData}
          onPageChange={setPage}
        />
      )}
    </div>
  )
}
