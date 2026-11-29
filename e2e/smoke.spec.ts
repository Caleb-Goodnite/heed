import { expect, test } from "@playwright/test";

const back = "‹ Notebook";

test("public homepage to dashboard, write and find a verse-and-point outline, summarize as a guest", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Sermon notes for the rest of the week." })).toBeVisible();
  await page.getByRole("link", { name: "Go to dashboard" }).click();
  await page.getByRole("button", { name: "New note" }).click();
  const title = page.getByLabel("Title", { exact: true });
  await expect(title).toBeFocused();
  await title.fill("Smoke test sermon");
  await page.getByLabel("Keywords").fill("friendship, new habits");
  await page.getByRole("button", { name: "Add heading" }).click();
  await page.getByLabel("Section heading", { exact: true }).fill("Putting on the new self");
  await page.getByRole("button", { name: "Add verse & point" }).click();
  await expect(page.getByLabel("Verse", { exact: true })).toBeFocused();
  await page.getByLabel("Verse", { exact: true }).fill("Ephesians 4:24");
  await page.getByLabel("Key point", { exact: true }).fill("Put on the new self as a daily task.");
  await page.getByRole("button", { name: "Add thought" }).click();
  await page.getByLabel("Thought or quote", { exact: true }).fill("Who is your closest friend?");
  await page.getByLabel("Application").fill("Read John 3:16 with the kids");
  await page.getByLabel("Prayer").fill("Private prayer");
  await expect(page.getByRole("button", { name: "Ephesians 4:24", exact: true })).toBeVisible();
  await page.getByRole("button", { name: back }).click();
  await expect(page.locator(".slot:not([inert]) .pv-title")).toHaveText("Smoke test sermon");
  await expect(page.locator(".ribbon")).toHaveCount(1);
  await page.reload();
  await expect(page.locator(".slot:not([inert]) .pv-title")).toHaveText("Smoke test sermon");

  await page.getByRole("button", { name: "Search notes" }).click();
  await page.getByRole("searchbox").fill("daily task");
  await expect(page.locator(".results .r-title")).toHaveText(["Smoke test sermon"]);
  await page.keyboard.press("Escape");

  await page.route("**/api/summary", async (route) => {
    expect(route.request().headers()).not.toHaveProperty("authorization");
    const { note } = route.request().postDataJSON();
    expect(note).not.toHaveProperty("prayer");
    expect(note.entries.map((entry: { kind: string }) => entry.kind)).toEqual(["heading", "verse", "thought"]);
    await route.fulfill({ json: { summary: { corePoint: "Put on the new self daily.", keyVerses: [], takeaways: ["Start with one habit."], application: "Read with your kids." } } });
  });
  await page.getByRole("button", { name: "AI summary" }).click();
  await expect(page.getByRole("dialog")).toContainText("Put on the new self daily.");
  await page.keyboard.press("Escape");
  await page.reload();
  await page.getByRole("button", { name: "AI summary" }).click();
  await expect(page.getByRole("dialog")).toContainText("Read with your kids.");
});

test("an empty new note is discarded", async ({ page }) => {
  await page.goto("/app");
  await page.getByRole("button", { name: "New note" }).click();
  await page.getByRole("button", { name: back }).click();
  await expect(page.locator(".pv")).toHaveCount(0);
});

test.describe("touch notebook", () => {
  test.use({ hasTouch: true, isMobile: true });

  test("a drag tilts the page and snaps to the adjacent note without opening it", async ({ page, context }) => {
    await page.goto("/app");
    for (const title of ["First sermon", "Second sermon"]) {
      await page.getByRole("button", { name: "New note" }).click();
      await page.getByLabel("Title", { exact: true }).fill(title);
      await page.getByRole("button", { name: back }).click();
      await expect(page.locator(".slot:not([inert]) .pv-title")).toHaveText(title);
    }
    await expect(page.locator("html")).not.toHaveAttribute("data-vt");
    const box = await page.locator(".slot:not([inert]) .book").boundingBox();
    expect(box!.width).toBeLessThan(355);
    expect(box!.height).toBeLessThan(480);
    expect(await page.locator(".slot:not([inert]) .page").count()).toBe(1);
    const cdp = await context.newCDPSession(page);
    const y = Math.round(box!.y + 95);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 78, y }] });
    for (const x of [105, 147, 189, 230, 274, 319, 365]) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y }] });
    }
    await expect.poll(() => page.locator('.book[data-slot="1"]').evaluate((el) => Math.abs(parseFloat(el.style.getPropertyValue("--turn")) || 0))).toBeGreaterThan(3);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect(page.locator(".slot:not([inert]) .pv-title")).toHaveText("First sermon");
    await expect(page).toHaveURL(/\/app$/);
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(page.locator(".slot:not([inert]) .pv-title")).toHaveText("Second sermon");
  });
});

test("account form handles the emailed code flow", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Sign in" }).click();
  const form = page.getByLabel("Email", { exact: true });
  const unconfigured = page.getByText("Accounts aren't set up on this server yet.", { exact: false });
  await expect(form.or(unconfigured)).toBeVisible();
  test.skip(await unconfigured.isVisible(), "Supabase public settings are not configured");
  await page.route("**/auth/v1/**", async (route) => {
    const req = route.request();
    const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    const path = new URL(req.url()).pathname;
    if (path.endsWith("/otp")) {
      expect(req.postDataJSON().email).toBe("reader@example.invalid");
      return route.fulfill({ headers, json: {} });
    }
    if (path.endsWith("/verify")) return route.fulfill({ headers, json: {
      access_token: "test-token", refresh_token: "test-refresh", expires_in: 3600, token_type: "bearer",
      user: { id: "user-1", aud: "authenticated", role: "authenticated", email: "reader@example.invalid", app_metadata: {}, user_metadata: {} },
    } });
    return route.fulfill({ headers, json: {} });
  });
  await form.fill("reader@example.invalid");
  await page.getByRole("button", { name: "Send sign-in email" }).click();
  await page.getByLabel("Email code").fill("123456");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText("Signed in as reader@example.invalid")).toBeVisible();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(form).toBeVisible();
});
