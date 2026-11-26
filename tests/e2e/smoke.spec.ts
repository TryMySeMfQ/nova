import { expect, test } from "@playwright/test";

// Smoke test: only proves Playwright can start the app and load the home page.
test("home page loads", async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.ok()).toBe(true);
  await expect(page).toHaveTitle(/.+/);
  await expect(page.getByRole("main")).toBeVisible();
});
