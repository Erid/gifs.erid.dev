import { execFile } from "node:child_process"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { promisify } from "node:util"
import { expect, type Page } from "@playwright/test"

export const API_URL = "http://localhost:8788"
/** The web app, `baseURL` in playwright.config.ts. Share links point here. */
export const WEB_URL = "http://localhost:5174"

/** A sample file from tests/fixtures, ready for `setInputFiles` or `dropFiles`. */
export type SampleFile = { name: string; mimeType: string; buffer: Buffer }

export function sample(fixture: string, name = fixture): SampleFile {
  const buffer = readFileSync(join(import.meta.dirname, "../fixtures", fixture))
  return { name, mimeType: "image/gif", buffer }
}

export type Account = { email: string; username: string; password: string }

/**
 * Creates a fresh account through the sign-in page and waits for the library. Better Auth allows
 * three sign-ups per 10 seconds from one address, so a refusal waits and tries again.
 */
export async function signUp(page: Page): Promise<Account> {
  const email = `e2e-${crypto.randomUUID()}@example.test`
  const password = `pw-${crypto.randomUUID()}`
  const username = `e2e_${crypto.randomUUID().slice(0, 8)}`
  await page.goto("/sign-in")
  await page.getByRole("button", { name: "Create an account" }).click()
  await page.getByLabel("Email").fill(email)
  await page.getByLabel("Username").fill(username)
  await page.getByLabel("Password", { exact: true }).fill(password)

  for (let attempt = 1; ; attempt++) {
    await page.getByRole("button", { name: "Create account" }).click()
    // The header names the account by its username, never its email.
    const accountMenu = page.getByRole("button", { name: `Account menu for ${username}` })
    const limited = page.getByRole("alert").filter({ hasText: /too many requests/i })
    await expect(accountMenu.or(limited)).toBeVisible()
    if (await accountMenu.isVisible()) return { email, username, password }
    if (attempt === 3) throw new Error("Sign-up stayed rate-limited.")
    await page.waitForTimeout(10_000)
  }
}

/** Signs in through the sign-in page and waits for the library. */
export async function signIn(page: Page, { email, password }: Account): Promise<void> {
  await page.goto("/sign-in")
  await page.getByLabel("Email").fill(email)
  await page.getByLabel("Password", { exact: true }).fill(password)
  await page.getByRole("button", { name: "Sign in", exact: true }).click()
  await expect(page.getByRole("button", { name: /Account menu/ })).toBeVisible()
}

/**
 * Makes an account an admin with the script behind `pnpm admin:grant`, in the throwaway database.
 * Without that database's address it stops, as the script would fall back to the developer's own.
 */
export async function grantAdmin(email: string): Promise<void> {
  const databaseUrl = process.env.E2E_DATABASE_URL
  if (!databaseUrl)
    throw new Error("E2E_DATABASE_URL is missing. Run the journeys with `pnpm e2e`.")
  const script = join(import.meta.dirname, "../../apps/api/scripts/admin-grant.ts")
  await promisify(execFile)("node", [script, email], {
    env: { ...process.env, DATABASE_URL: databaseUrl },
  })
}

/** Opens an item of the account menu in the header. */
export async function openAccountMenuItem(
  page: Page,
  item: "Settings" | "Manage accounts" | "Sign out",
) {
  await page.getByRole("button", { name: /Account menu/ }).click()
  await page.getByRole("menuitem", { name: item }).click()
}

/** Uploads through the hidden file input, the path the "Upload GIFs" button opens. */
export async function chooseFiles(page: Page, files: SampleFile[]): Promise<void> {
  await page.getByTestId("file-input").setInputFiles(files)
}

/** Drags files over the library and drops them, as a person would from their desktop. */
export async function dropFiles(page: Page, files: SampleFile[]): Promise<void> {
  const payload = files.map((file) => ({
    name: file.name,
    type: file.mimeType,
    base64: file.buffer.toString("base64"),
  }))
  const dataTransfer = await page.evaluateHandle((items) => {
    const transfer = new DataTransfer()
    for (const item of items) {
      const bytes = Uint8Array.from(atob(item.base64), (char) => char.charCodeAt(0))
      transfer.items.add(new File([bytes], item.name, { type: item.type }))
    }
    return transfer
  }, payload)
  const main = page.locator("main")
  await main.dispatchEvent("dragenter", { dataTransfer })
  await expect(page.getByText("Drop GIFs to upload")).toBeVisible()
  await main.dispatchEvent("drop", { dataTransfer })
  await expect(page.getByText("Drop GIFs to upload")).toBeHidden()
}

/** The library's GIF cards, by their visible names. */
export function cards(page: Page) {
  return page.getByRole("list", { name: "Your GIFs" }).getByRole("link")
}

export function uploadRow(page: Page, name: string) {
  return page.getByRole("region", { name: "Uploads" }).getByRole("listitem").filter({
    hasText: name,
  })
}
