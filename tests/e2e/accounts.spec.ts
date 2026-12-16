import { expect, test } from "@playwright/test"
import { linkFromEmail } from "./mailbox"
import { cards, chooseFiles, openAccountMenuItem, sample, signIn, signUp } from "./support"

test("confirms the email from its link, then resets a forgotten password by email", async ({
  page,
}) => {
  const account = await signUp(page)
  const banner = page.getByRole("complementary", { name: "Email confirmation" })
  await expect(banner).toBeVisible()

  // The link verifies on the API and returns to the library with a confirmation.
  const verify = await linkFromEmail(account.email, "Confirm your GIF Share email")
  await page.goto(verify.href)
  await expect(page.getByText("Email confirmed. Thanks!")).toBeVisible()
  await expect(banner).toBeHidden()
  await expect(page).toHaveURL(/localhost:5174\/$/)

  // Forgot the password: ask for a link from the sign-in page.
  await openAccountMenuItem(page, "Sign out")
  await page.getByRole("link", { name: "Forgot password?" }).click()
  await expect(page.getByRole("heading", { name: "Reset your password" })).toBeVisible()
  await page.getByLabel("Email").fill(account.email)
  await page.getByRole("button", { name: "Send reset link" }).click()
  await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible()

  const reset = await linkFromEmail(account.email, "Reset your GIF Share password")
  const newPassword = `new-${crypto.randomUUID()}`
  await page.goto(reset.href)
  await page.getByLabel("New password", { exact: true }).fill(newPassword)
  await page.getByLabel("Confirm new password", { exact: true }).fill(newPassword)
  await page.getByRole("button", { name: "Set new password" }).click()
  await expect(page.getByText("Password changed. Sign in with your new password.")).toBeVisible()
  await expect(page).toHaveURL(/\/sign-in$/)

  // The link works once; the new password signs in.
  await page.goto(reset.href)
  await page.getByLabel("New password", { exact: true }).fill(newPassword)
  await page.getByLabel("Confirm new password", { exact: true }).fill(newPassword)
  await page.getByRole("button", { name: "Set new password" }).click()
  await expect(page.getByRole("heading", { name: "This link has expired" })).toBeVisible()
  await signIn(page, { ...account, password: newPassword })
})

test("renames the account and changes the password, signing out the other device", async ({
  page,
  browser,
}) => {
  const account = await signUp(page)
  const otherDevice = await (await browser.newContext()).newPage()
  await signIn(otherDevice, account)

  await openAccountMenuItem(page, "Settings")
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible()
  const devices = page.getByRole("list", { name: "Signed-in devices" })
  await expect(devices.getByRole("listitem")).toHaveCount(2)
  await expect(devices.getByText("This device")).toHaveCount(1)

  // A new username shows in the header straight away.
  const renamed = `Renamed_${crypto.randomUUID().slice(0, 6)}`
  await page.getByLabel("Username").fill(renamed)
  await page.getByRole("button", { name: "Save" }).click()
  await expect(page.getByText("Username saved")).toBeVisible()
  await expect(page.getByRole("button", { name: `Account menu for ${renamed}` })).toBeVisible()

  // A wrong current password is refused; the right one signs the other device out.
  const newPassword = `new-${crypto.randomUUID()}`
  await page.getByLabel("Current password", { exact: true }).fill("not-the-password")
  await page.getByLabel("New password", { exact: true }).fill(newPassword)
  await page.getByRole("button", { name: "Change password" }).click()
  await expect(page.getByText("That isn’t your current password.")).toBeVisible()
  await page.getByLabel("Current password", { exact: true }).fill(account.password)
  await page.getByRole("button", { name: "Change password" }).click()
  await expect(page.getByText("Password changed. Other devices were signed out.")).toBeVisible()
  await expect(devices.getByRole("listitem")).toHaveCount(1)

  await otherDevice.reload()
  await expect(otherDevice.getByRole("heading", { name: "Sign in to GIF Share" })).toBeVisible()
  await otherDevice.context().close()
})

test.describe("deleting an account", () => {
  test.use({ permissions: ["clipboard-read", "clipboard-write"] })

  test("removes the account, its GIFs and their share links", async ({ page, browser }) => {
    const account = await signUp(page)
    await chooseFiles(page, [sample("sunrise.gif")])
    await cards(page).first().click()
    await page.getByRole("button", { name: "Create link" }).click()
    await expect(page.getByText("Link copied.")).toBeVisible()
    const shareUrl = await page.evaluate(() => navigator.clipboard.readText())
    await page.keyboard.press("Escape")

    const visitor = await (await browser.newContext()).newPage()
    expect((await visitor.goto(shareUrl))?.status()).toBe(200)

    await openAccountMenuItem(page, "Settings")
    await page.getByRole("button", { name: "Delete account…" }).click()
    const dialog = page.getByRole("alertdialog", { name: "Delete your account?" })
    await dialog.getByLabel("Password", { exact: true }).fill("not-the-password")
    await dialog.getByRole("button", { name: "Delete account" }).click()
    await expect(dialog.getByText("That isn’t your password.")).toBeVisible()

    await dialog.getByLabel("Password", { exact: true }).fill(account.password)
    await dialog.getByRole("button", { name: "Delete account" }).click()
    await expect(page.getByText("Your account and its GIFs were deleted.")).toBeVisible()
    await expect(page.getByRole("heading", { name: "Sign in to GIF Share" })).toBeVisible()

    // The link is dead at once, and the old credentials no longer work.
    expect((await visitor.goto(shareUrl))?.status()).toBe(404)
    await page.getByLabel("Email").fill(account.email)
    await page.getByLabel("Password", { exact: true }).fill(account.password)
    await page.getByRole("button", { name: "Sign in", exact: true }).click()
    await expect(page.getByRole("alert")).toBeVisible()
    await visitor.context().close()
  })
})
