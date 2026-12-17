import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

export type StateMessageProps = {
  icon: ReactNode
  title: string
  description: string
  action?: ReactNode
  /** Names the region; alerts are announced instead. */
  label?: string
  role?: "alert"
  tone?: "default" | "destructive"
  /** A dashed outline invites dropping files. */
  dashed?: boolean
  /** `h1` when the message is the whole page. Alerts use a paragraph instead. */
  heading?: "h1" | "h2"
}

/** A centred message in place of content: loading failed, nothing found, or nothing yet. */
export function StateMessage(props: StateMessageProps) {
  const { icon, title, description, action, label, role, tone = "default", dashed } = props
  const Heading = role === "alert" ? "p" : (props.heading ?? "h2")
  return (
    <section
      aria-label={label}
      role={role}
      className={cn(
        "flex flex-col items-center rounded-2xl border bg-card px-6 py-16 text-center",
        dashed && "border-2 border-dashed",
        tone === "destructive" && "border-destructive/30 bg-destructive/5",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "mb-4 flex size-12 items-center justify-center rounded-full bg-accent text-accent-foreground [&_svg]:size-6",
          tone === "destructive" && "bg-destructive/10 text-destructive",
        )}
      >
        {icon}
      </span>
      <Heading className="text-lg font-semibold">{title}</Heading>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </section>
  )
}
