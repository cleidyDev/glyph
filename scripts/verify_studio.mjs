import { chromium } from "playwright";

const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
await page.goto("http://127.0.0.1:4173/", { waitUntil: "networkidle" });
await page.waitForSelector("[data-canvas='preview']");

const title = await page.title();
if (!title.includes("Glyph")) throw new Error(`unexpected title: ${title}`);

await page.click("[data-sample='paisagem']");
await page.waitForTimeout(300);
await page.click("[data-style='ascii']");
await page.click("text=Detalhada");
await page.locator("[data-control='density']").fill("90");
await page.check("[data-control='invert']");
await page.click("[data-preset='ciano']");
await page.waitForTimeout(300);

const status = await page.locator("header p").last().textContent();
await page.click("[data-export='copy']");
await page.waitForTimeout(200);
const afterCopy = await page.locator("header p").last().textContent();

await page.click("[data-style='ansi']");
await page.click("[data-ansi-mode='256']");
await page.check("[data-control='original-colors']");
await page.waitForTimeout(200);

const canvasBox = await page.locator("[data-canvas='preview']").boundingBox();
if (!canvasBox || canvasBox.width < 100 || canvasBox.height < 80) {
  throw new Error("preview canvas is too small");
}

console.log(JSON.stringify({ title, status, afterCopy, canvasBox }, null, 2));
await browser.close();
