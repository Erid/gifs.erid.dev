import { expect, test } from "@playwright/test"
import { API_URL, cards, chooseFiles, dropFiles, sample, signUp, uploadRow } from "./support"

test("uploads a GIF from the keyboard @smoke", async ({ page }) => {
  await signUp(page)
  await expect(page.getByRole("heading", { name: "No GIFs yet" })).toBeVisible()

  await page.getByRole("button", { name: "Upload GIFs" }).focus()
  const chooser = page.waitForEvent("filechooser")
  await page.keyboard.press("Enter")
  await (await chooser).setFiles(sample("sunrise.gif"))

  await expect(cards(page)).toHaveText([/sunrise\.gif/])
  await expect(uploadRow(page, "sunrise.gif")).toContainText("Uploaded")
})

test("handles a mixed drop, clearing finished rows while one is still uploading", async ({
  page,
}) => {
  await signUp(page)

  await dropFiles(page, [
    sample("sunrise.gif"),
    sample("checkers.gif"),
    sample("checkers.gif"),
    sample("not-a-gif.gif"),
    sample("truncated.gif"),
  ])

  // Each success appears on its own; duplicate names are separate GIFs.
  await expect(cards(page)).toHaveCount(3)
  await expect(cards(page).filter({ hasText: "checkers.gif" })).toHaveCount(2)
  await expect(uploadRow(page, "not-a-gif.gif")).toContainText("The file is not a GIF.")
  await expect(uploadRow(page, "truncated.gif")).toContainText("The GIF is incomplete.")

  // Hold the next upload at the network layer, so it is still active when finished rows clear.
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route(`${API_URL}/gifs`, async (route) => {
    await held
    await route.continue()
  })
  await chooseFiles(page, [sample("pulse.gif", "slow.gif")])
  await expect(uploadRow(page, "slow.gif")).toBeVisible()

  await page.getByRole("button", { name: "Clear finished" }).click()
  await expect(uploadRow(page, "sunrise.gif")).toHaveCount(0)
  await expect(uploadRow(page, "not-a-gif.gif")).toHaveCount(0)
  await expect(uploadRow(page, "slow.gif")).toBeVisible()

  release()
  await expect(uploadRow(page, "slow.gif")).toContainText("Uploaded")
  await expect(cards(page)).toHaveCount(4)

  await page.reload()
  await expect(cards(page)).toHaveCount(4)
})
