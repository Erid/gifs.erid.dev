import { execFile } from "node:child_process"
import { join } from "node:path"
import { promisify } from "node:util"
import { describe, expect, it } from "vitest"
import { createTestApp, request, signUp, testConfig, uniqueEmail } from "../../test/helpers"

const app = createTestApp()
const script = join(import.meta.dirname, "../../scripts/admin-grant.ts")

describe("admin role", () => {
  it("forbids admin endpoints until admin:grant gives the role", async () => {
    const { email, cookie } = await signUp(app)
    expect((await listUsers(cookie)).status).toBe(403)

    const result = await grant(email.toUpperCase())
    expect(result.code).toBe(0)
    expect(result.stdout).toContain("is now an admin")

    expect((await listUsers(cookie)).status).toBe(200)
  })

  it("exits with an error for an unknown email and changes nothing", async () => {
    const result = await grant(uniqueEmail())
    expect(result.code).toBe(1)
    expect(result.stderr).toContain("No account uses")
  })

  it("explains its usage when the email is missing", async () => {
    const result = await grant()
    expect(result.code).toBe(2)
    expect(result.stderr).toContain("Usage: pnpm admin:grant")
  })
})

function listUsers(cookie: string) {
  return request(app, "/auth/admin/list-users", { headers: { cookie } })
}

/** Runs the real script against the test database, the way `pnpm admin:grant` does. */
async function grant(...args: string[]) {
  try {
    const { stdout, stderr } = await promisify(execFile)("node", [script, ...args], {
      env: { ...process.env, DATABASE_URL: testConfig.databaseUrl },
    })
    return { code: 0, stdout, stderr }
  } catch (error) {
    const { code, stdout, stderr } = error as { code: number; stdout: string; stderr: string }
    return { code, stdout, stderr }
  }
}
