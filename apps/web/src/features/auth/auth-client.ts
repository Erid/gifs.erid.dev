import { adminClient } from "better-auth/client/plugins"
import { createAuthClient } from "better-auth/react"
import { apiUrl } from "../../config"

/** Better Auth client for /auth/* on the API. The session lives in an httpOnly cookie. */
export const authClient = createAuthClient({
  baseURL: `${apiUrl}/auth`,
  plugins: [adminClient()],
})
