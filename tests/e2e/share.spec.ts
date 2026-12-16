import { expect, test, type APIRequestContext, type Page } from "@playwright/test"
import { cards, chooseFiles, sample, signUp } from "./support"

test.use({ permissions: ["clipboard-read", "clipboard-write"] })

test("shares a GIF through edits, stops sharing and deletes it; others never see it", async ({
  page,
  browser,
}) => {
  const sunrise = sample("sunrise.gif")
  const anonymous = await browser.newContext()
  const visitor = anonymous.request

  // Owner uploads, renames and tags.
  await signUp(page)
  await chooseFiles(page, [sunrise])
  await cards(page).first().click()
  const gifId = new URL(page.url()).pathname.split("/").at(-1) ?? ""
  await editGif(page, { name: "Sunset", tags: ["sky", "Warm"] })
  await expect(cards(page)).toHaveText([/Sunset.*sky · Warm/s])

  // Search by tag, kept in the URL across a reload; a miss is not an empty library.
  await page.getByRole("searchbox").fill("WAR")
  await expect(page).toHaveURL(/\?q=WAR$/)
  await page.reload()
  await expect(page.getByRole("searchbox")).toHaveValue("WAR")
  await expect(cards(page)).toHaveCount(1)
  await page.getByRole("searchbox").fill("zebra")
  await expect(page.getByRole("heading", { name: "No GIFs match “zebra”" })).toBeVisible()
  await page.getByRole("button", { name: "Clear search" }).click()
  await expect(page).toHaveURL(/\/$/)

  // Create and copy a link; an anonymous visitor gets the GIF itself.
  const firstUrl = await copyLink(page, "Create link")
  await expectShared(visitor, firstUrl, sunrise.buffer)

  // Edits keep the same link working.
  await editGif(page, { name: "Sunset again", tags: ["evening"] }, cards(page).first())
  await expectShared(visitor, firstUrl, sunrise.buffer)

  // Stopping sharing breaks the link; sharing again gives a new one.
  await cards(page).first().click()
  await page.getByRole("button", { name: "Stop sharing" }).click()
  await expect(page.getByRole("button", { name: "Create link" })).toBeVisible()
  expect((await visitor.get(firstUrl)).status()).toBe(404)
  const secondUrl = await copyLink(page, "Create link", false)
  expect(secondUrl).not.toBe(firstUrl)
  await expectShared(visitor, secondUrl, sunrise.buffer)

  // Another user cannot open the owner's GIF and has an empty library.
  const otherContext = await browser.newContext()
  const other = await otherContext.newPage()
  await signUp(other)
  await expect(other.getByRole("heading", { name: "No GIFs yet" })).toBeVisible()
  await other.goto(`/gifs/${gifId}`)
  await expect(other.getByText("This GIF doesn't exist.")).toBeVisible()

  // Deleting hides the GIF at once; Undo brings it back before anything is sent.
  await page.getByRole("button", { name: "Delete", exact: true }).click()
  await expect(page.getByRole("heading", { name: "No GIFs yet" })).toBeVisible()
  await expect(page.getByRole("button", { name: "Upload GIFs" })).toBeFocused()
  await page.getByRole("button", { name: "Undo" }).click()
  await expect(cards(page)).toHaveCount(1)
  expect((await visitor.get(secondUrl)).status()).toBe(200)

  // Once the undo window ends the GIF is deleted, and its link stops working.
  await cards(page).first().hover()
  await page.getByRole("button", { name: /^More actions for / }).click()
  await page.getByRole("menuitem", { name: "Delete" }).click()
  await expect(page.getByRole("button", { name: "Upload GIFs" })).toBeFocused()
  const undoToast = page.getByRole("button", { name: "Undo" })
  await expect(undoToast).toBeVisible()
  await expect(undoToast).toBeHidden({ timeout: 10_000 })
  await expect.poll(async () => (await visitor.get(secondUrl)).status()).toBe(404)
  await page.reload()
  await expect(page.getByRole("heading", { name: "No GIFs yet" })).toBeVisible()

  await otherContext.close()
  await anonymous.close()
})

/** Opens the editor (unless already open), changes name and tags, and saves. */
async function editGif(
  page: Page,
  changes: { name: string; tags: string[] },
  card?: ReturnType<typeof cards>,
) {
  if (card) await card.click()
  const dialog = page.getByRole("dialog", { name: "Edit GIF" })
  await dialog.getByLabel("Name").fill(changes.name)
  const removeButtons = dialog.getByRole("button", { name: /^Remove tag / })
  while ((await removeButtons.count()) > 0) await removeButtons.first().click()
  const tags = dialog.getByRole("textbox", { name: "Tags" })
  for (const tag of changes.tags) {
    await tags.fill(tag)
    await tags.press("Enter")
  }
  await dialog.getByRole("button", { name: "Save" }).click()
  await expect(dialog).toBeHidden()
}

/** Clicks the share button in the open editor (opening it first if asked) and reads the URL. */
async function copyLink(page: Page, button: string, openEditor = true): Promise<string> {
  if (openEditor) await cards(page).first().click()
  await page.getByRole("button", { name: button }).click()
  await expect(page.getByText("Link copied.")).toBeVisible()
  const url = await page.evaluate(() => navigator.clipboard.readText())
  expect(url).toMatch(/^http:\/\/localhost:8788\/s\/[A-Za-z0-9_-]{43}$/)
  if (openEditor) await page.keyboard.press("Escape")
  return url
}

async function expectShared(visitor: APIRequestContext, url: string, bytes: Buffer) {
  const response = await visitor.get(url)
  expect(response.status()).toBe(200)
  expect(response.headers()["content-type"]).toBe("image/gif")
  expect(response.headers()["cache-control"]).toBe("no-store")
  expect(await response.body()).toEqual(bytes)
}
