import { expect, test, type Page } from "@playwright/test"
import { API_URL, cards, chooseFiles, sample, signUp } from "./support"

// Unsaved edits in the editor: every way out asks first. Each test starts from the saved GIF the
// previous one left, opened from a search.
test.describe.configure({ mode: "serial" })

let page: Page

test.beforeAll(async ({ browser }) => {
  page = await browser.newPage()
  await signUp(page)
  await chooseFiles(page, [sample("sunrise.gif")])
  await expect(cards(page)).toHaveCount(1)
})

test.beforeEach(async () => {
  await page.goto("/?q=sun")
  await cards(page).first().click()
  await expect(editor()).toBeVisible()
})

test.afterAll(() => page.close())

test("Escape asks, and saving from the prompt keeps the name and a half-typed tag", async () => {
  await editor().getByLabel("Name").fill("Sunset")
  await editor().getByRole("textbox", { name: "Tags" }).fill("sunny")
  await page.keyboard.press("Escape")
  await expect(prompt()).toBeVisible()

  // Escape again only closes the prompt.
  await page.keyboard.press("Escape")
  await expect(prompt()).toBeHidden()
  await expect(editor().getByLabel("Name")).toHaveValue("Sunset")

  await page.keyboard.press("Escape")
  await prompt().getByRole("button", { name: "Save" }).click()
  await expect(editor()).toBeHidden()
  await expect(page).toHaveURL(/\/\?q=sun$/)
  await expect(cards(page).first()).toBeFocused()

  await cards(page).first().click()
  await expect(editor().getByLabel("Name")).toHaveValue("Sunset")
  await expect(editor().getByRole("button", { name: "Remove tag sunny" })).toBeVisible()
  // Nothing changed this time, so it closes at once.
  await page.keyboard.press("Escape")
  await expect(editor()).toBeHidden()
})

test("browser Back asks, and discarding restores the saved name", async () => {
  await editor().getByLabel("Name").fill("Sunburn")
  await page.goBack()
  await expect(prompt()).toBeVisible()
  await expect(page).toHaveURL(/\/gifs\//)

  await prompt().getByRole("button", { name: "Discard" }).click()
  await expect(editor()).toBeHidden()
  await expect(page).toHaveURL(/\/\?q=sun$/)
  await expect(cards(page)).toHaveText([/Sunset/])
})

test("a failed save from the prompt keeps the draft, and a retry saves it", async () => {
  await page.route(`${API_URL}/gifs/*`, (route) =>
    route.request().method() === "PATCH" ? route.abort("internetdisconnected") : route.fallback(),
  )
  await editor().getByLabel("Name").fill("Sunflower")
  await page.keyboard.press("Escape")
  await prompt().getByRole("button", { name: "Save" }).click()
  await expect(editor().getByRole("alert")).toContainText("Couldn't save")
  await expect(editor().getByLabel("Name")).toHaveValue("Sunflower")

  await page.unrouteAll()
  await editor().getByRole("button", { name: "Save" }).click()
  await expect(editor()).toBeHidden()
  await expect(cards(page)).toHaveText([/Sunflower/])
})

test("reloading with unsaved edits shows the browser's warning", async () => {
  await editor().getByLabel("Name").fill("Sundown")
  const warning = page.waitForEvent("dialog")
  await page.evaluate(() => setTimeout(() => window.location.reload()))
  const dialog = await warning
  expect(dialog.type()).toBe("beforeunload")
  await dialog.dismiss()
  await expect(editor().getByLabel("Name")).toHaveValue("Sundown")

  // Leave nothing unsaved for the page to warn about when it closes.
  await page.keyboard.press("Escape")
  await prompt().getByRole("button", { name: "Discard" }).click()
  await expect(editor()).toBeHidden()
})

function editor() {
  return page.getByRole("dialog", { name: "Edit GIF" })
}

function prompt() {
  return page.getByRole("alertdialog", { name: "Save your changes?" })
}
