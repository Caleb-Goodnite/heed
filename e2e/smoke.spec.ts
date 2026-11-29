import { expect, test } from "@playwright/test";

test("write a note, go back, find it, survive reload", async ({ page }) => {
  await page.goto("/app");
  await page.getByRole("button", { name: "New note" }).click();
  const title = page.getByLabel("Title");
  await expect(title).toBeFocused();
  await title.fill("Smoke test sermon");
  await page.getByLabel("Application").fill("Read John 3:16 with the kids");
  await expect(page.locator(".refs .link", { hasText: "John 3:16" })).toBeVisible();
  await page.getByRole("button", { name: "‹ Notebook" }).click();
  await expect(page.locator(".pv-title", { hasText: "Smoke test sermon" })).toBeVisible();
  await expect(page.locator(".ribbon")).toHaveCount(1);

  await page.reload();
  await expect(page.locator(".pv-title", { hasText: "Smoke test sermon" })).toBeVisible();

  await page.getByRole("button", { name: "Search notes" }).click();
  const box = page.getByRole("searchbox");
  await box.fill("kids");
  await expect(box).toHaveValue("kids");
  await expect(page.locator(".results .r-title")).toHaveText(["Smoke test sermon"]);
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "AI summary" }).last().click();
  await expect(page.getByRole("dialog")).toContainText(/set up on this server|Sign in/);
});

test("an empty new note is discarded", async ({ page }) => {
  await page.goto("/app");
  await page.getByRole("button", { name: "New note" }).click();
  await page.getByRole("button", { name: "‹ Notebook" }).click();
  await expect(page.locator(".pv")).toHaveCount(0);
});
