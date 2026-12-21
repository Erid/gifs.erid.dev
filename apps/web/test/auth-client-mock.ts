import { vi } from "vitest"

type Session = {
  user: {
    id: string
    email: string
    emailVerified?: boolean
    username?: string | null
    displayUsername?: string | null
    role?: string | null
  }
  /** Only the settings page reads it, to mark this device. */
  session?: { token: string }
} | null

/**
 * A controllable stand-in for the Better Auth client. Tests set `mockSession.current` and inspect
 * the `vi.fn()` calls. Register it with:
 *   vi.mock("<path>/auth-client", () => import("<path>/test/auth-client-mock"));
 */
export const mockSession: { current: { data: Session; isPending: boolean } } = {
  current: { data: null, isPending: false },
}

/** Better Auth's client answers `{ data, error }`; tests set either side. */
type Result<T> = {
  data: T | null
  error: { code?: string; status?: number; message: string } | null
}

const succeeded = async (): Promise<Result<{ status: boolean }>> => ({
  data: { status: true },
  error: null,
})

export const authClient = {
  useSession: () => mockSession.current,
  signOut: vi.fn(async () => ({ data: { success: true }, error: null })),
  signIn: { email: vi.fn() },
  signUp: { email: vi.fn() },
  isUsernameAvailable: vi.fn(async () => ({ data: { available: true }, error: null })),
  requestPasswordReset: vi.fn(succeeded),
  resetPassword: vi.fn(succeeded),
  sendVerificationEmail: vi.fn(succeeded),
  updateUser: vi.fn(succeeded),
  changePassword: vi.fn(succeeded),
  deleteUser: vi.fn(succeeded),
  listSessions: vi.fn(async (): Promise<Result<MockDeviceSession[]>> => ({
    data: [],
    error: null,
  })),
  revokeSession: vi.fn(succeeded),
  revokeOtherSessions: vi.fn(succeeded),
  admin: {
    listUsers: vi.fn(async (_options: ListUsersOptions): Promise<Result<MockAccountPage>> => ({
      data: { users: [], total: 0, limit: 20 },
      error: null,
    })),
    banUser: vi.fn((_target: { userId: string }) => succeeded()),
    unbanUser: vi.fn((_target: { userId: string }) => succeeded()),
    revokeUserSessions: vi.fn((_target: { userId: string }) => succeeded()),
    removeUser: vi.fn((_target: { userId: string }) => succeeded()),
  },
}

type ListUsersOptions = { query: Record<string, unknown> }

/** Without `limit`, it is how Better Auth answers when its database query failed. */
type MockAccountPage = { users: MockAccount[]; total: number; limit?: number }

export type MockAccount = {
  id: string
  email: string
  username: string | null
  displayUsername: string | null
  role: string | null
  banned: boolean | null
  banExpires: string | null
}

type MockDeviceSession = {
  id: string
  token: string
  userAgent: string | null
  ipAddress: string | null
  createdAt: string
  updatedAt: string
}

export const recheckSession = vi.fn()
