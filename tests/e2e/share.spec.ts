import { expect, test, type Page } from "@playwright/test"
import { cards, chooseFiles, sample, signUp, WEB_URL } from "./support"

test.use({ permissions: ["clipboard-read", "clipboard-write"] })

test("shares a GIF through edits, stops sharing and deletes it; others never see it", async ({
  page,
  browser,
}) => {
  const sunrise = sample("sunrise.gif")
  const anonymous = await browser.newContext()
  const visitor = await anonymous.newPage()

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

  // Create and copy a link; an anonymous visitor sees a page with the GIF.
  const firstUrl = await copyLink(page, "Create link")
  await expectShared(visitor, firstUrl, "Sunset", ["sky", "Warm"], sunrise.buffer)

  // Edits keep the same link working, and the page shows the new name.
  await editGif(page, { name: "Sunset again", tags: ["evening"] }, cards(page).first())
  await expectShared(visitor, firstUrl, "Sunset again", ["evening"], sunrise.buffer)

  // Stopping sharing breaks the link; sharing again gives a new one.
  await cards(page).first().click()
  await page.getByRole("button", { name: "Stop sharing" }).click()
  await expect(page.getByRole("button", { name: "Create link" })).toBeVisible()
  expect((await visitor.goto(firstUrl))?.status()).toBe(404)
  await expect(
    visitor.getByRole("heading", { name: "This link doesn’t work anymore" }),
  ).toBeVisible()
  const secondUrl = await copyLink(page, "Create link", false)
  expect(secondUrl).not.toBe(firstUrl)
  await expectShared(visitor, secondUrl, "Sunset again", ["evening"], sunrise.buffer)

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
  expect((await visitor.request.get(secondUrl)).status()).toBe(200)

  // Once the undo window ends the GIF is deleted, and its link stops working.
  await cards(page).first().hover()
  await page.getByRole("button", { name: /^More actions for / }).click()
  await page.getByRole("menuitem", { name: "Delete" }).click()
  await expect(page.getByRole("button", { name: "Upload GIFs" })).toBeFocused()
  const undoToast = page.getByRole("button", { name: "Undo" })
  await expect(undoToast).toBeVisible()
  await expect(undoToast).toBeHidden({ timeout: 10_000 })
  await expect.poll(async () => (await visitor.request.get(secondUrl)).status()).toBe(404)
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
  expect(url).toMatch(new RegExp(`^${WEB_URL}/s/[A-Za-z0-9_-]{43}$`))
  if (openEditor) await page.keyboard.press("Escape")
  return url
}

/**
 * Opens the share page as an anonymous visitor. The server's HTML already shows the GIF and gives
 * link previews its image; the browser then takes the page over without errors (no hydration
 * mismatch, nothing blocked by the CSP). Checks the image's bytes and the download.
 */
async function expectShared(
  visitor: Page,
  url: string,
  name: string,
  tags: string[],
  bytes: Buffer,
) {
  const html = await (await visitor.request.get(url)).text()
  expect(html).toContain(`>${name}</h1>`)
  expect(html).toMatch(/<meta property="og:image" content="http:\/\/localhost:8788\/s\/[^"]+" \/>/)

  const errors: string[] = []
  visitor.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text())
  })
  visitor.on("pageerror", (error) => errors.push(error.message))
  expect((await visitor.goto(url))?.status()).toBe(200)
  await expect(visitor.getByRole("heading", { name })).toBeVisible()
  await expect(visitor.getByRole("list", { name: "Tags" }).getByRole("listitem")).toHaveText(tags)
  await expect(visitor.getByRole("link", { name: "GIF Share" })).toHaveAttribute("href", "/")
  const image = visitor.getByRole("img", { name })
  await expect
    .poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0)
  // React marks the element it has taken over with a `__reactContainer$…` key.
  await expect
    .poll(() =>
      visitor.evaluate(() =>
        Object.keys(document.getElementById("root") ?? {}).some((key) =>
          key.startsWith("__reactContainer"),
        ),
      ),
    )
    .toBe(true)
  expect(errors).toEqual([])
  visitor.removeAllListeners("console")
  visitor.removeAllListeners("pageerror")

  const imageUrl = (await image.getAttribute("src")) ?? ""
  const response = await visitor.request.get(imageUrl)
  expect(response.headers()["content-type"]).toBe("image/gif")
  expect(response.headers()["cache-control"]).toBe("no-store")
  expect(await response.body()).toEqual(bytes)

  const downloadUrl = await visitor.getByRole("link", { name: "Download" }).getAttribute("href")
  const download = await visitor.request.get(downloadUrl ?? "")
  expect(download.headers()["content-disposition"]).toContain(`filename="${name}.gif"`)
}
