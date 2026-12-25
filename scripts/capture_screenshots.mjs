import { chromium } from "playwright";
import { mkdir, copyFile } from "node:fs/promises";
import path from "node:path";

const docs = "/workspace/docs/screenshots";
const artifacts = "/opt/cursor/artifacts";
await mkdir(docs, { recursive: true });
await mkdir(artifacts, { recursive: true });

const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
});
const page = await browser.newPage({
  viewport: { width: 1440, height: 1100 },
  deviceScaleFactor: 1,
});

async function save(name, fullPage = false) {
  const dest = path.join(docs, name);
  await page.screenshot({ path: dest, fullPage });
  await copyFile(dest, path.join(artifacts, name));
}

async function saveCanvas(name) {
  const dest = path.join(docs, name);
  await page.locator("[data-canvas='preview']").screenshot({ path: dest });
  await copyFile(dest, path.join(artifacts, name));
}

await page.goto("http://127.0.0.1:4173/", { waitUntil: "networkidle" });
await page.waitForSelector("[data-canvas='preview']");
await page.waitForTimeout(900);

await save("studio-ui.png", true);
await saveCanvas("binary-output.png");

await page.click("[data-style='ansi']");
await page.check("[data-control='original-colors']");
await page.waitForTimeout(500);
await saveCanvas("ansi-output.png");
await save("studio-ansi.png");

await page.click("[data-style='ascii']");
await page.uncheck("[data-control='original-colors']");
await page.waitForTimeout(500);
await saveCanvas("ascii-output.png");

await page.click("[data-style='binary']");
await page.click("[data-preset='ambar']");
await page.locator("[data-control='background']").fill("#12080a");
await page.waitForTimeout(400);
await save("colors-custom.png", true);
await saveCanvas("binary-amber.png");

await page.click("[data-sample='neon']");
await page.waitForTimeout(500);
await page.check("[data-control='original-colors']");
await page.click("[data-style='ansi']");
await page.waitForTimeout(500);
await save("colors-original.png", true);
await saveCanvas("ansi-neon-original.png");

await page.click("[data-style='ascii']");
await page.waitForTimeout(400);
await saveCanvas("ascii-neon-original.png");

const downloadPromise = page.waitForEvent("download");
await page.click("[data-export='png']");
const download = await downloadPromise;
await download.saveAs(path.join(docs, "glyph-export-2x.png"));
await copyFile(path.join(docs, "glyph-export-2x.png"), path.join(artifacts, "glyph-export-2x.png"));

await browser.close();
console.log("screenshots written to", docs);
