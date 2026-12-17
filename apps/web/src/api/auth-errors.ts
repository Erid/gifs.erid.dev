// How Better Auth client calls fail. The client itself lives in auth-client.ts, which tests mock;
// these helpers stay real.

/** Better Auth reports failures as `{ code, message }`. */
export function errorCode(error: unknown): string | undefined {
  if (typeof error === "object" && error !== null && "code" in error) {
    return typeof error.code === "string" ? error.code : undefined
  }
  return undefined
}

/**
 * Runs a Better Auth client call and resolves to its failure, if any, whether reported or thrown
 * (a thrown error means no response at all, e.g. offline).
 */
export async function failureOf(call: () => Promise<{ error: unknown }>): Promise<unknown> {
  try {
    const { error } = await call()
    return error ?? undefined
  } catch (error) {
    return error
  }
}
