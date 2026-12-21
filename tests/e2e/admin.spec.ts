import { expect, test, type Page } from "@playwright/test"
import {
  cards,
  chooseFiles,
  grantAdmin,
  openAccountMenuItem,
  sample,
  signIn,
  signUp,
  type Account,
} from "./support"

test.use({ permissions: ["clipboard-read", "clipboard-write"] })

test("an admin finds, bans, unbans and removes an account", async ({ page, browser }) => {
  // The account to manage, with a shared GIF.
  const user = await signUp(page)
  await chooseFiles(page, [sample("sunrise.gif")])
  await cards(page).first().click()
  await page.getByRole("button", { name: "Create link" }).click()
  await expect(page.getByText("Link copied.")).toBeVisible()
  const shareUrl = await page.evaluate(() => navigator.clipboard.readText())
  await page.keyboard.press("Escape")

  // Before the grant, the future admin has neither the menu item nor the page.
  const adminPage = await (await browser.newContext()).newPage()
  const admin = await signUp(adminPage)
  await adminPage.getByRole("button", { name: /Account menu/ }).click()
  await expect(adminPage.getByRole("menuitem", { name: "Settings" })).toBeVisible()
  await expect(adminPage.getByRole("menuitem", { name: "Manage accounts" })).toBeHidden()
  await adminPage.goto("/admin/accounts")
  await expect(adminPage.getByText("This page doesn't exist.")).toBeVisible()

  await grantAdmin(admin.email)
  await adminPage.goto("/")
  await openAccountMenuItem(adminPage, "Manage accounts")
  await expect(adminPage.getByRole("heading", { name: "Manage accounts" })).toBeVisible()

  // Find the account by email, then by username.
  const accounts = adminPage.getByRole("list", { name: "Accounts", exact: true })
  const search = adminPage.getByRole("searchbox", { name: "Search accounts" })
  await search.fill(user.email.toUpperCase())
  await expect(accounts.getByRole("listitem")).toHaveCount(1)
  await expect(accounts).toContainText(user.email)
  await adminPage.getByRole("combobox", { name: "Search by" }).selectOption("Username")
  await expect(adminPage.getByRole("heading", { name: /No accounts match/ })).toBeVisible()
  await search.fill(user.username)
  await expect(accounts.getByRole("listitem")).toHaveCount(1)
  await expect(accounts).toContainText("Active")

  // Cancelling, and then a failed request, leave the account as it was.
  const dialog = await chooseAction(adminPage, user, "Ban…")
  await dialog.getByRole("button", { name: "Cancel" }).click()
  await expect(dialog).toBeHidden()
  await adminPage.route("**/auth/admin/ban-user", (route) => route.abort("connectionfailed"))
  await chooseAction(adminPage, user, "Ban…")
  await dialog.getByRole("button", { name: "Ban account" }).click()
  await expect(dialog.getByRole("alert")).toContainText("Can’t reach Loopshelf")
  await dialog.getByRole("button", { name: "Cancel" }).click()
  await adminPage.unrouteAll()
  await expect(accounts).toContainText("Active")

  // Ban with the keyboard alone. The account is signed out and refused, but its link still works.
  await actionsButton(adminPage, user).focus()
  await adminPage.keyboard.press("Enter")
  await expect(adminPage.getByRole("menuitem", { name: "Ban…" })).toBeFocused()
  await adminPage.keyboard.press("Enter")
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused()
  await adminPage.keyboard.press("Tab")
  await adminPage.keyboard.press("Enter")
  await expect(adminPage.getByText(`${user.username} is banned.`)).toBeVisible()
  await expect(accounts).toContainText("Banned")
  await expect(actionsButton(adminPage, user)).toBeFocused()
  await page.goto("/")
  await expect(page.getByRole("heading", { name: "Sign in to Loopshelf" })).toBeVisible()
  await submitSignIn(page, user)
  await expect(page.getByRole("alert").filter({ hasText: /banned/i })).toBeVisible()
  expect((await page.goto(shareUrl))?.status()).toBe(200)

  await chooseAction(adminPage, user, "Unban…")
  await dialog.getByRole("button", { name: "Unban account" }).click()
  await expect(accounts).toContainText("Active")
  await signIn(page, user)

  // Removing it ends the session and the shared link.
  await chooseAction(adminPage, user, "Remove account…")
  await expect(dialog).toContainText(user.email)
  await dialog.getByRole("button", { name: "Remove account" }).click()
  await expect(adminPage.getByText(`${user.username} was removed.`)).toBeVisible()
  await expect(adminPage.getByRole("heading", { name: /No accounts match/ })).toBeVisible()
  await expect(search).toBeFocused()
  expect((await page.goto(shareUrl))?.status()).toBe(404)
  await page.goto("/")
  await expect(page.getByRole("heading", { name: "Sign in to Loopshelf" })).toBeVisible()

  // Signed out, the address leads to sign-in.
  await openAccountMenuItem(adminPage, "Sign out")
  await adminPage.goto("/admin/accounts")
  await expect(adminPage.getByRole("heading", { name: "Sign in to Loopshelf" })).toBeVisible()
  await adminPage.context().close()
})

function actionsButton(page: Page, { username }: Account) {
  return page.getByRole("button", { name: `Actions for ${username}` })
}

/** Picks an action from the account's menu and returns the confirmation. */
async function chooseAction(page: Page, account: Account, item: string) {
  await actionsButton(page, account).click()
  await page.getByRole("menuitem", { name: item, exact: true }).click()
  const dialog = page.getByRole("alertdialog")
  await expect(dialog).toBeVisible()
  return dialog
}

/** Submits the sign-in form without expecting it to work. */
async function submitSignIn(page: Page, { email, password }: Account) {
  await page.getByLabel("Email").fill(email)
  await page.getByLabel("Password", { exact: true }).fill(password)
  await page.getByRole("button", { name: "Sign in", exact: true }).click()
}
