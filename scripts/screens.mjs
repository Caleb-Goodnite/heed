// Screenshots at 390x844 and 1280x800 in both themes. Needs `npm run dev` (seeding is dev-only).
// Usage: node scripts/screens.mjs [baseURL]
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";

const base = process.argv[2] || "http://localhost:3000";
mkdirSync("screens", { recursive: true });
const browser = await chromium.launch();
const errors = [];
for (const [w, h] of [[390, 844], [1280, 800]]) {
  for (const theme of ["light", "charcoal"]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
    await ctx.addInitScript((t) => localStorage.setItem("heed-settings", JSON.stringify({ theme: t })), theme);
    const page = await ctx.newPage();
    page.on("console", (m) => m.type() === "error" && errors.push(`${w} ${theme}: ${m.text()}`));
    page.on("pageerror", (e) => errors.push(`${w} ${theme}: ${e.message}`));
    const tag = `${w}-${theme}`;
    await page.goto(`${base}/app?seed=1`);
    await page.waitForSelector(".book");
    await page.waitForTimeout(400);
    await page.screenshot({ path: `screens/${tag}-notebook.png` });
    // previous spread
    await page.keyboard.press("ArrowLeft");
    await page.waitForTimeout(700);
    await page.screenshot({ path: `screens/${tag}-notebook-prev.png` });
    await page.locator(".book:not([inert]) .pv").first().click();
    await page.waitForSelector(".sheet-body");
    await page.waitForTimeout(900);
    await page.screenshot({ path: `screens/${tag}-editor.png` });
    await page.locator(".refs .link").first().click();
    await page.waitForTimeout(600);
    await page.screenshot({ path: `screens/${tag}-verse.png` });
    await page.goto(`${base}/app?view=settings`);
    await page.waitForTimeout(500);
    await page.screenshot({ path: `screens/${tag}-settings.png` });
    await page.goto(`${base}/`);
    await page.waitForTimeout(300);
    await page.screenshot({ path: `screens/${tag}-home.png` });
    await ctx.close();
  }
}
await browser.close();
console.log(errors.length ? errors.join("\n") : "no console errors");
