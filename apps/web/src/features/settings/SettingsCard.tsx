import type { ReactNode } from "react"
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card"
import { cn } from "@/lib/utils"

type SettingsCardProps = {
  title: string
  description: ReactNode
  children: ReactNode
  /** Marks the card that can't be undone. */
  danger?: boolean
}

/** One section of the settings page, labelled by its heading for screen readers. */
export function SettingsCard({ title, description, children, danger }: SettingsCardProps) {
  const headingId = `settings-${title.toLowerCase().replace(/\W+/g, "-")}`
  return (
    <section aria-labelledby={headingId}>
      <Card className={cn(danger && "ring-destructive/40")}>
        <CardHeader>
          <h2
            id={headingId}
            className={cn("font-heading text-base font-semibold", danger && "text-destructive")}
          >
            {title}
          </h2>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent>{children}</CardContent>
      </Card>
    </section>
  )
}
