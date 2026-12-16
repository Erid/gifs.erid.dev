import { ChevronDownIcon, ImagePlayIcon, LogOutIcon } from "lucide-react"
import type { ReactNode } from "react"
import { Link } from "react-router"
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
  email: string
  onSignOut: () => void
  /** Page tools, such as search and upload. Beside the logo on wide screens, below it on phones. */
  children?: ReactNode
}

/** The signed-in shell's top bar: logo, page tools and the account menu. */
export function AppHeader({ email, onSignOut, children }: AppHeaderProps) {
  return (
    <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3">
        <Link
          to="/"
          className="flex items-center gap-2 rounded-md font-heading text-lg font-semibold tracking-tight outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <ImagePlayIcon aria-hidden className="size-4.5" />
          </span>
          GIF Share
        </Link>
        {children && (
          <div className="order-last flex w-full items-center gap-2 sm:order-none sm:w-auto sm:flex-1">
            {children}
          </div>
        )}
        <div className="ml-auto sm:ml-0">
          <AccountMenu email={email} onSignOut={onSignOut} />
        </div>
      </div>
    </header>
  )
}

function AccountMenu({ email, onSignOut }: { email: string; onSignOut: () => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="ghost" size="lg" aria-label={`Account menu for ${email}`}>
            <span
              aria-hidden
              className="flex size-6 items-center justify-center rounded-full bg-accent text-xs font-semibold text-accent-foreground uppercase"
            >
              {email.charAt(0)}
            </span>
            <span className="hidden max-w-48 truncate text-muted-foreground md:inline">
              {email}
            </span>
            <ChevronDownIcon aria-hidden className="text-muted-foreground" />
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="truncate">Signed in as {email}</DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <ThemeChoice />
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={onSignOut}>
          <LogOutIcon aria-hidden />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
