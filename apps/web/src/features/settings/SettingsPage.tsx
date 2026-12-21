import { ArrowLeftIcon } from "lucide-react"
import { Link } from "react-router"
import { AppHeader } from "@/components/AppHeader"
import { buttonVariants } from "@/components/ui/button"
import { displayName } from "@/features/auth/display-name"
import { isAdmin } from "@/features/auth/is-admin"
import { useCurrentUser } from "@/features/auth/use-current-user"
import { useSignOut } from "@/features/auth/use-sign-out"
import { DeleteAccountSection } from "./DeleteAccountSection"
import { PasswordSection } from "./PasswordSection"
import { ProfileSection } from "./ProfileSection"
import { SessionsSection } from "./SessionsSection"

/** Account settings at /settings: username, password, signed-in devices and deletion. */
export function SettingsPage() {
  const user = useCurrentUser()
  const signOut = useSignOut()

  return (
    <>
      <AppHeader
        name={displayName(user)}
        isAdmin={isAdmin(user)}
        onSignOut={() => void signOut()}
      />
      <main className="mx-auto max-w-2xl space-y-6 px-4 py-6">
        <div className="space-y-1">
          <Link to="/" className={buttonVariants({ variant: "link", className: "px-0" })}>
            <ArrowLeftIcon aria-hidden />
            Back to your library
          </Link>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">Settings</h1>
        </div>
        <ProfileSection user={user} />
        <PasswordSection userId={user.id} />
        <SessionsSection userId={user.id} />
        <DeleteAccountSection />
      </main>
    </>
  )
}
