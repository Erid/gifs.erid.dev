import { expect, test, type Page } from "@playwright/test"
import { API_URL, cards, chooseFiles, sample, signUp, uploadRow } from "./support"

// One account for these checks; each test leaves the GIF as it found it.
test.describe.configure({ mode: "serial" })

let page: Page

test.beforeAll(async ({ browser }) => {
  page = await browser.newPage()
  await signUp(page)
  await chooseFiles(page, [sample("checkers.gif")])
  await expect(cards(page)).toHaveCount(1)
})

test.afterAll(() => page.close())

test("a failed save rolls back the library and keeps the typed name", async () => {
  await page.route(`${API_URL}/gifs/*`, (route) =>
    route.request().method() === "PATCH" ? route.abort("internetdisconnected") : route.fallback(),
  )
  await cards(page).first().click()
  const dialog = page.getByRole("dialog", { name: "Edit GIF" })
  await dialog.getByLabel("Name").fill("Never saved")
  await dialog.getByRole("button", { name: "Save" }).click()

  await expect(dialog.getByRole("alert")).toContainText("Couldn't save: Can’t reach Loopshelf")
  await expect(dialog.getByLabel("Name")).toHaveValue("Never saved")

  // The modal hides the library from assistive tech, so check the rollback once it closes.
  await page.unrouteAll()
  await dialog.getByRole("button", { name: "Cancel" }).click()
  await page.getByRole("alertdialog").getByRole("button", { name: "Discard" }).click()
  await expect(dialog).toBeHidden()
  await expect(cards(page)).toHaveText([/checkers\.gif/])
})

test("the editor works from the keyboard and returns focus to the card", async () => {
  const card = cards(page).first()
  await card.focus()
  await page.keyboard.press("Enter")
  const dialog = page.getByRole("dialog", { name: "Edit GIF" })
  await expect(dialog).toBeVisible()

  await page.keyboard.press("Escape")
  await expect(dialog).toBeHidden()
  await expect(card).toBeFocused()
})

test("fits a 390 px wide screen", async () => {
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await hasHorizontalOverflow(page)).toBe(false)

  await cards(page).first().click()
  const box = await page.getByRole("dialog", { name: "Edit GIF" }).boundingBox()
  expect(box && box.x >= 0 && box.x + box.width <= 390).toBe(true)
  await page.keyboard.press("Escape")
})

// Last, as it adds a second GIF.
test("holds uploads while offline and sends them once back online", async () => {
  const banner = page.getByText("You’re offline.")
  await page.context().setOffline(true)
  await expect(banner).toBeVisible()

  await chooseFiles(page, [sample("checkers.gif", "offline.gif")])
  await expect(uploadRow(page, "offline.gif")).toContainText("Waiting")

  await page.context().setOffline(false)
  await expect(banner).toBeHidden()
  await expect(uploadRow(page, "offline.gif")).toContainText("Uploaded")
  await expect(cards(page)).toHaveCount(2)
})

function hasHorizontalOverflow(target: Page) {
  return target.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  )
}
