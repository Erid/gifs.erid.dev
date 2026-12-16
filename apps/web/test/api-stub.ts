import { vi } from "vitest"

export type ApiCall = { method: string; path: string; body: unknown }
type Handler = (call: ApiCall) => Response | Promise<Response>

/**
 * Replaces `fetch` so the real typed client and query hooks run against canned responses.
 * Returns the list of calls made, for assertions. Undo with `vi.unstubAllGlobals()`.
 */
export function stubApi(handler: Handler): ApiCall[] {
  const calls: ApiCall[] = []
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init)
    const text = await request.text()
    const call = {
      method: request.method,
      path: new URL(request.url).pathname + new URL(request.url).search,
      body: text ? JSON.parse(text) : undefined,
    }
    calls.push(call)
    return handler(call)
  })
  return calls
}

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  })
}

export function apiError(status: number, code: string, message: string): Response {
  return json({ error: { code, message } }, status)
}
