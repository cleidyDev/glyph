import { chromium } from "playwright";

const baseUrl = process.env.GLYPH_PREVIEW_URL ?? "http://127.0.0.1:4321/";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });

const consoleErrors = [];
page.on("console", (msg) => {
  if (msg.type() === "error") consoleErrors.push(msg.text());
});
page.on("pageerror", (error) => {
  consoleErrors.push(error.message);
});

await page.goto(baseUrl, { waitUntil: "networkidle" });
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

await page.click("[data-style='binary']");
await page.click("[data-sample='neon']");
await page.waitForTimeout(300);
await page.click("[data-preset='ambar']");
await page.waitForTimeout(200);

const downloadPromise = page.waitForEvent("download");
await page.click("[data-export='png']");
const download = await downloadPromise;
const downloadName = download.suggestedFilename();
if (!downloadName.includes("glyph-binary-2x.png")) {
  throw new Error(`unexpected PNG download: ${downloadName}`);
}

await page.click("[data-style='ansi']");
const ansiDownloadPromise = page.waitForEvent("download");
await page.click("[data-export='text']");
const ansiDownload = await ansiDownloadPromise;
if (!ansiDownload.suggestedFilename().endsWith(".ans")) {
  throw new Error(`unexpected ANSI download: ${ansiDownload.suggestedFilename()}`);
}

const canvasBox = await page.locator("[data-canvas='preview']").boundingBox();
if (!canvasBox || canvasBox.width < 100 || canvasBox.height < 80) {
  throw new Error("preview canvas is too small");
}

if (consoleErrors.length > 0) {
  throw new Error(`console errors:\n${consoleErrors.join("\n")}`);
}

console.log(JSON.stringify({ title, status, afterCopy, canvasBox, downloadName }, null, 2));
await browser.close();
