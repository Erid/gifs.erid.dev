import { readFile } from "node:fs/promises"
import type { ServerResponse } from "node:http"
import type { Plugin } from "vite"
import { sampleAccounts, sampleGifs, sampleUser } from "../test/fixtures"

/** Where the stories' API lives, on Storybook's own dev server. */
export const FIXTURE_API_PATH = "/storybook-api"

const FIXTURE_FILES = ["sunrise", "checkers", "pulse"]

/**
 * A read-only stand-in for the Loopshelf API, served by Storybook's dev server and by the story
 * tests' browser, so stories render the real components (session, list, editor, images) with no
 * backend and no network. Anything that would change data is refused.
 */
export function fixtureApi(): Plugin {
  return {
    name: "loopshelf-fixture-api",
    // An expression, not a string: the auth client wants an absolute URL, and the origin is
    // only known in the browser.
    config: () => ({
      define: {
        "import.meta.env.VITE_API_URL": `(location.origin + ${JSON.stringify(FIXTURE_API_PATH)})`,
      },
    }),
    configureServer(server) {
      server.middlewares.use(FIXTURE_API_PATH, (req, res) => {
        const origin = `http://${req.headers.host ?? "localhost"}${FIXTURE_API_PATH}`
        void respond(req.method ?? "GET", new URL(req.url ?? "/", "http://stories"), origin, res)
      })
    },
  }
}

async function respond(method: string, url: URL, origin: string, res: ServerResponse) {
  if (method !== "GET") {
    // Better Auth's errors carry `message` at the top level; the API wraps it in `error`.
    const message = "Stories can’t change data."
    if (url.pathname.startsWith("/auth/")) return sendJson(res, 405, { code: "READ_ONLY", message })
    return sendError(res, 405, "READ_ONLY", message)
  }
  if (url.pathname === "/auth/get-session") return sendJson(res, 200, session())
  if (url.pathname === "/auth/list-sessions") return sendJson(res, 200, deviceSessions())
  if (url.pathname === "/auth/admin/list-users") return sendJson(res, 200, accounts(url))

  if (url.pathname === "/gifs") {
    const search = url.searchParams.get("search")?.toLowerCase() ?? ""
    const items = sampleGifs.filter(
      (gif) =>
        gif.name.toLowerCase().includes(search) || gif.tags.some((tag) => tag.includes(search)),
    )
    return sendJson(res, 200, { items, nextCursor: null }) // the samples fit on one page
  }

  // Public links: a sample GIF's id stands in for its share token; any other token is dead.
  if (url.pathname.startsWith("/shares/")) {
    const id = decodeURIComponent(url.pathname.slice("/shares/".length))
    const gif = sampleGifs.find((item) => item.id === id)
    if (!gif) return sendError(res, 404, "NOT_FOUND", "This link doesn't work anymore.")
    const { name, tags, width, height } = gif
    const imageUrl = `${origin}/gifs/${encodeURIComponent(gif.id)}/content`
    return sendJson(res, 200, { name, tags, width, height, imageUrl, downloadUrl: imageUrl })
  }

  const [, , id, content] = url.pathname.split("/")
  const gif = sampleGifs.find((item) => item.id === decodeURIComponent(id ?? ""))
  if (!gif) return sendError(res, 404, "NOT_FOUND", "GIF not found.")
  if (!content) return sendJson(res, 200, gif)

  const file = FIXTURE_FILES.find((name) => gif.id.endsWith(name)) ?? "checkers"
  const bytes = await readFile(new URL(`../../../tests/fixtures/${file}.gif`, import.meta.url))
  res.writeHead(200, { "Content-Type": "image/gif" }).end(bytes)
}

/** Better Auth's `get-session` answer for the sample account. */
function session() {
  const expiresAt = new Date(Date.now() + 86_400_000).toISOString()
  return {
    session: { id: "session-1", token: "session-1-token", userId: sampleUser.id, expiresAt },
    user: { ...sampleUser, name: "", emailVerified: false, role: "admin" },
  }
}

/** Better Auth's `list-users` answer, for either kind of search the web app sends. */
function accounts({ searchParams }: URL) {
  const email = searchParams.get("searchValue") ?? ""
  const username = searchParams.get("filterValue") ?? ""
  const users = sampleAccounts.filter(
    (account) => account.email.includes(email) && (account.username ?? "").includes(username),
  )
  return { users, total: users.length, limit: Number(searchParams.get("limit")) }
}

/** Better Auth's `list-sessions` answer: this browser and a phone. */
function deviceSessions() {
  const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString()
  return [
    {
      id: "session-1",
      token: "session-1-token",
      userAgent:
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/143.0.0.0 Safari/537.36",
      ipAddress: "203.0.113.5",
      createdAt: hoursAgo(30),
      updatedAt: hoursAgo(0),
    },
    {
      id: "session-2",
      token: "session-2-token",
      userAgent:
        "Mozilla/5.0 (iPhone; CPU iPhone OS 19_1 like Mac OS X) AppleWebKit/605.1.15 Version/19.1 Mobile/15E148 Safari/604.1",
      ipAddress: "198.51.100.23",
      createdAt: hoursAgo(80),
      updatedAt: hoursAgo(26),
    },
  ]
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(body))
}

function sendError(res: ServerResponse, status: number, code: string, message: string) {
  sendJson(res, status, { error: { code, message } })
}
