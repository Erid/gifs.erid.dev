import type { ReactNode } from "react"
import { LogoMark } from "@/components/LogoMark"
import { Card, CardContent, CardDescription, CardFooter, CardHeader } from "@/components/ui/card"

type AuthLayoutProps = {
  title: string
  description: ReactNode
  children: ReactNode
  footer?: ReactNode
}

/** The centred card that every signed-out screen uses: sign-in, sign-up and password reset. */
export function AuthLayout({ title, description, children, footer }: AuthLayoutProps) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-muted/40 p-4">
      <p className="flex items-center gap-2 font-heading text-lg font-semibold tracking-tight">
        <LogoMark />
        Loopshelf
      </p>
      <Card className="w-full max-w-sm">
        <CardHeader>
          <h1 className="font-heading text-xl font-semibold">{title}</h1>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent>{children}</CardContent>
        {footer && (
          <CardFooter className="justify-center text-muted-foreground">{footer}</CardFooter>
        )}
      </Card>
    </main>
  )
}
