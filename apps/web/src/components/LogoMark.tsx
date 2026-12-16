import { ImagePlayIcon } from "lucide-react"
import { cn } from "cn"

/** The app's square icon, shown beside the name in the header and on the sign-in card. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground",
        className,
      )}
    >
      <ImagePlayIcon aria-hidden className="size-1/2" />
    </span>
  )
}
