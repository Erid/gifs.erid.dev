import { ArrowLeftIcon } from "lucide-react"
import { Link } from "react-router"
import { AppHeader } from "@/components/AppHeader"
import { buttonVariants } from "@/components/ui/button"
import { displayName } from "@/features/auth/display-name"
import { useCurrentUser } from "@/features/auth/use-current-user"
import { useSignOut } from "@/features/auth/use-sign-out"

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
      </main>
    </>
  )
}
