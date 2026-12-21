/**
 * Whether to show account management. This only decides what is on screen: the API checks the role
 * again on every request. Better Auth stores several roles as one comma-separated string.
 */
export function isAdmin({ role }: { role?: string | null }): boolean {
  return role?.split(",").includes("admin") ?? false
}
