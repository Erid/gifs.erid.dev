import { vi } from "vitest"

type Session = {
  user: { id: string; email: string; username?: string | null; displayUsername?: string | null }
} | null

/**
 * A controllable stand-in for the Better Auth client. Tests set `mockSession.current` and inspect
 * the `vi.fn()` calls. Register it with:
 *   vi.mock("<path>/auth-client", () => import("<path>/test/auth-client-mock"));
 */
export const mockSession: { current: { data: Session; isPending: boolean } } = {
  current: { data: null, isPending: false },
}

export const authClient = {
  useSession: () => mockSession.current,
  signOut: vi.fn(async () => ({ data: { success: true }, error: null })),
  signIn: { email: vi.fn() },
  signUp: { email: vi.fn() },
  isUsernameAvailable: vi.fn(async () => ({ data: { available: true }, error: null })),
}

export const recheckSession = vi.fn()
