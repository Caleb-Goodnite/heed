// Renders the app icons from inline SVG with Playwright's Chromium. Run: npm run icons
import { chromium } from "@playwright/test";

const svg = (pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#EBE4D8"/>
  <rect x="${pad}" y="${pad}" width="${512 - pad * 2}" height="${512 - pad * 2}" fill="#FAF7F2"/>
  ${Array.from({ length: 9 }, (_, i) => `<rect x="${pad}" y="${pad + 60 + i * 44}" width="${512 - pad * 2}" height="3" fill="#E9E2D5"/>`).join("")}
  <rect x="${512 - pad - 110}" y="${pad - 4}" width="46" height="170" fill="#586852" style="clip-path:polygon(0 0,100% 0,100% 100%,50% 82%,0 100%)"/>
  <text x="${pad + 46}" y="${512 - pad - 70}" font-family="Lora, Georgia, serif" font-weight="500" font-size="${(512 - pad * 2) * 0.42}" fill="#2A2825">h</text>
</svg>`;

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [name, size, pad] of [["icon-192", 192, 40], ["icon-512", 512, 40], ["icon-maskable-512", 512, 96], ["apple-touch-icon", 180, 0]]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>body{margin:0}svg{width:${size}px;height:${size}px;display:block}</style>${svg(pad)}`);
  await page.screenshot({ path: `public/${name}.png` });
}
await browser.close();
console.log("icons written");
