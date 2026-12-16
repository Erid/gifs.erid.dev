import { expect, test, type Page } from "@playwright/test"
import { signUp } from "./support"

test("keeps the chosen theme across reloads and follows the system when asked", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" })
  await signUp(page)
  const html = page.locator("html")
  await expect(html).not.toHaveClass(/\bdark\b/)

  await chooseTheme(page, "Dark")
  await expect(html).toHaveClass(/\bdark\b/)

  // The saved choice survives a reload.
  await page.reload()
  await expect(html).toHaveClass(/\bdark\b/)

  // "System" follows the operating system, including when it changes.
  await chooseTheme(page, "System")
  await expect(html).not.toHaveClass(/\bdark\b/)
  await page.emulateMedia({ colorScheme: "dark" })
  await expect(html).toHaveClass(/\bdark\b/)
})

async function chooseTheme(page: Page, label: "Light" | "Dark" | "System") {
  await page.getByRole("button", { name: /Account menu/ }).click()
  await page.getByRole("menuitemradio", { name: label }).click()
  await page.keyboard.press("Escape")
}
