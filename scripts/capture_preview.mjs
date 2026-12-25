import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";

const out = "/tmp/glyph-preview";
const baseUrl = process.env.GLYPH_PREVIEW_URL ?? "http://127.0.0.1:4321/";
await mkdir(out, { recursive: true });

const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
});
const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
await page.goto(baseUrl, { waitUntil: "networkidle" });
await page.waitForSelector("[data-canvas='preview']");
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/studio.png`, fullPage: true });

const canvas = page.locator("[data-canvas='preview']");
await canvas.screenshot({ path: `${out}/binary.png` });

await page.click("[data-style='ansi']");
await page.click("[data-control='original-colors']");
await page.waitForTimeout(400);
await canvas.screenshot({ path: `${out}/ansi.png` });

await page.click("[data-style='ascii']");
await page.waitForTimeout(400);
await canvas.screenshot({ path: `${out}/ascii.png` });

await browser.close();
console.log("captured", out);
