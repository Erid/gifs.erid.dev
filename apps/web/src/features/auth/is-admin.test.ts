import { expect, it } from "vitest"
import { isAdmin } from "./is-admin"

it.each([
  ["admin", true],
  ["user,admin", true],
  ["user", false],
  ["administrator", false],
  [null, false],
  [undefined, false],
])("reads the role %s as admin: %s", (role, expected) => {
  expect(isAdmin({ role })).toBe(expected)
})
