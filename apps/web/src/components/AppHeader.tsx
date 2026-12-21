import { ChevronDownIcon, CircleUserIcon, LogOutIcon, SettingsIcon, UsersIcon } from "lucide-react"
import type { ReactNode } from "react"
import { useNavigate } from "react-router"
import { BrandLink } from "./BrandLink"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ThemeChoice } from "@/features/theme/ThemeChoice"

type AppHeaderProps = {
  /** The signed-in user's display name (`displayName`), never their email. */
  name: string
  /** Adds the way to account management. */
  isAdmin?: boolean
  onSignOut: () => void
  /** Page tools, such as search and upload. Beside the logo on wide screens, below it on phones. */
  children?: ReactNode
}

/** The signed-in shell's top bar: logo, page tools and the account menu. */
export function AppHeader({ name, isAdmin, onSignOut, children }: AppHeaderProps) {
  return (
    <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3">
        <BrandLink />
        {children && (
          <div className="order-last flex w-full items-center gap-2 sm:order-none sm:w-auto sm:flex-1">
            {children}
          </div>
        )}
        <div className="ml-auto sm:ml-0">
          <AccountMenu name={name} isAdmin={isAdmin} onSignOut={onSignOut} />
        </div>
      </div>
    </header>
  )
}

function AccountMenu({ name, isAdmin, onSignOut }: Omit<AppHeaderProps, "children">) {
  const navigate = useNavigate()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="ghost" size="lg" aria-label={`Account menu for ${name}`}>
            {/* An icon, not the name's first letter: the button's visible text must stay part of
                its accessible name, which speech control relies on. */}
            <CircleUserIcon aria-hidden className="size-5 text-muted-foreground" />
            <span className="hidden max-w-48 truncate text-muted-foreground md:inline">{name}</span>
            <ChevronDownIcon aria-hidden className="text-muted-foreground" />
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="truncate">Signed in as {name}</DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <ThemeChoice />
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => navigate("/settings")}>
          <SettingsIcon aria-hidden />
          Settings
        </DropdownMenuItem>
        {isAdmin && (
          <DropdownMenuItem onClick={() => navigate("/admin/accounts")}>
            <UsersIcon aria-hidden />
            Manage accounts
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onClick={onSignOut}>
          <LogOutIcon aria-hidden />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
