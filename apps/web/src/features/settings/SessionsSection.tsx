import { LaptopIcon } from "lucide-react"
import { toast } from "sonner"
import { describeError } from "../../api/describe-error"
import { authClient } from "../auth/auth-client"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { describeDevice } from "./describe-device"
import { SettingsCard } from "./SettingsCard"
import { useRevokeSessions, useSessions, type DeviceSession } from "./use-sessions"

/** Where the account is signed in, with a way to sign out anywhere but here. */
export function SessionsSection({ userId }: { userId: string }) {
  const sessions = useSessions(userId)
  const revoke = useRevokeSessions(userId)
  const currentToken = authClient.useSession().data?.session?.token
  const others = sessions.data?.filter((session) => session.token !== currentToken) ?? []

  function signOut(target: DeviceSession | "others") {
    revoke.mutate(target === "others" ? "others" : { token: target.token }, {
      onSuccess: () =>
        toast.success(target === "others" ? "Signed out everywhere else" : "Device signed out"),
      onError: (error) => toast.error(`Couldn’t sign out: ${describeError(error)}`),
    })
  }

  return (
    <SettingsCard
      title="Signed-in devices"
      description="Sign out of a device you don’t recognise or no longer use."
    >
      {sessions.isPending && <Skeleton className="h-16 w-full" />}
      {sessions.error && (
        <p role="alert" className="text-sm text-destructive">
          Couldn’t load your devices: {describeError(sessions.error)}
        </p>
      )}
      {sessions.data && (
        <div className="space-y-4">
          <ul aria-label="Signed-in devices" className="divide-y rounded-lg border">
            {sessions.data.map((session) => (
              <li key={session.id} className="flex items-center gap-3 px-3 py-2.5">
                <LaptopIcon aria-hidden className="size-5 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 font-medium">
                    {describeDevice(session.userAgent)}
                    {session.token === currentToken && (
                      <Badge variant="secondary">This device</Badge>
                    )}
                  </p>
                  {/* No IP address: Better Auth stores IPv6 masked to its network, which reads as
                      noise, and the device and time are enough to recognise a session. */}
                  <p className="truncate text-xs text-muted-foreground">
                    Last active {formatWhen(session.updatedAt)}
                  </p>
                </div>
                {session.token !== currentToken && (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={revoke.isPending}
                    aria-label={`Sign out ${describeDevice(session.userAgent)}, last active ${formatWhen(session.updatedAt)}`}
                    onClick={() => signOut(session)}
                  >
                    Sign out
                  </Button>
                )}
              </li>
            ))}
          </ul>
          {others.length > 0 && (
            <Button variant="outline" disabled={revoke.isPending} onClick={() => signOut("others")}>
              Sign out everywhere else
            </Button>
          )}
        </div>
      )}
    </SettingsCard>
  )
}

function formatWhen(value: Date | string): string {
  return new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })
}
