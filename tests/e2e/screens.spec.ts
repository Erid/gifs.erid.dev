import { expect, test, type Page } from "@playwright/test"
import { cards, chooseFiles, openAccountMenuItem, sample, signUp } from "./support"

// The library, editor and settings load their code on demand. Opening the share page directly is
// covered in share.spec.ts, and following a real password reset link in accounts.spec.ts.

/** The settings screen's code: a source file under Vite's dev server, a hashed chunk when built. */
const SETTINGS_CODE = /\/SettingsPage[^/]*$/

// One account and GIF for these checks.
test.describe.configure({ mode: "serial" })

let page: Page

test.beforeAll(async ({ browser }) => {
  page = await browser.newPage()
  await signUp(page)
  await chooseFiles(page, [sample("checkers.gif")])
  await expect(cards(page)).toHaveCount(1)
})

test.afterAll(() => page.close())

test("a screen that is slow to load says so, then opens", async () => {
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route(SETTINGS_CODE, async (route) => {
    await held
    await route.continue()
  })

  // Reload, as the page has already fetched settings in the background.
  await page.goto("/")
  await openAccountMenuItem(page, "Settings")
  await expect(page.getByText("Loading…")).toBeVisible()
  release()
  await expect(settingsHeading()).toBeVisible()
  await page.unrouteAll({ behavior: "wait" })
})

test("a screen that can't be loaded offers a reload, which recovers it", async () => {
  await page.route(SETTINGS_CODE, (route) => route.abort("connectionfailed"))
  await page.goto("/")
  await openAccountMenuItem(page, "Settings")
  const failure = page.getByRole("alert").filter({ hasText: "This page couldn’t be loaded." })
  await expect(failure).toBeVisible()

  // Still failing after a reload: the same message, not a blank page or a reload loop.
  await failure.getByRole("button", { name: "Reload" }).click()
  await expect(failure).toBeVisible()

  await page.unrouteAll()
  await failure.getByRole("button", { name: "Reload" }).click()
  await expect(settingsHeading()).toBeVisible()
  await expect(page).toHaveURL(/\/settings$/)
})

test("settings are fetched in the background, so opening them loads no more code", async () => {
  const fetched = page.waitForResponse((response) => SETTINGS_CODE.test(response.url()))
  await page.goto("/")
  await (await fetched).finished()
  await page.waitForLoadState("networkidle")

  await page.route(SETTINGS_CODE, (route) => route.abort("connectionfailed"))
  await openAccountMenuItem(page, "Settings")
  await expect(settingsHeading()).toBeVisible()
  await page.unrouteAll()
})

test("screens open from links inside the app", async () => {
  await page.goto("/settings")
  await page.getByRole("link", { name: "Back to your library" }).click()
  await cards(page).first().click()
  await expect(editor()).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(editor()).toBeHidden()
  await openAccountMenuItem(page, "Settings")
  await expect(settingsHeading()).toBeVisible()
  await page.goBack()
  await expect(cards(page)).toHaveCount(1)
})

test("screens open from their address", async () => {
  await page.goto("/")
  const editorPath = await cards(page).first().getAttribute("href")
  await page.goto(editorPath ?? "")
  await expect(editor().getByLabel("Name")).toHaveValue("checkers.gif")

  await page.goto("/settings")
  await expect(settingsHeading()).toBeVisible()

  await page.goto("/reset-password?token=example")
  await expect(page.getByLabel("New password", { exact: true })).toBeVisible()
})

function editor() {
  return page.getByRole("dialog", { name: "Edit GIF" })
}

function settingsHeading() {
  return page.getByRole("heading", { name: "Settings", exact: true })
}
