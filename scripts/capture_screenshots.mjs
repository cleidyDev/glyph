import { chromium } from "playwright";
import { mkdir, copyFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const docs = path.join(root, "docs/screenshots");
const artifacts = "/opt/cursor/artifacts";
const baseUrl = process.env.GLYPH_PREVIEW_URL ?? "http://127.0.0.1:4321/";

await mkdir(docs, { recursive: true });
await mkdir(artifacts, { recursive: true });

const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
});
const context = await browser.newContext({
  viewport: { width: 1440, height: 1100 },
  deviceScaleFactor: 1,
  recordVideo: { dir: artifacts, size: { width: 1440, height: 1100 } },
});
const page = await context.newPage();

const consoleErrors = [];
page.on("console", (msg) => {
  if (msg.type() === "error") consoleErrors.push(msg.text());
});
page.on("pageerror", (error) => {
  consoleErrors.push(error.message);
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

async function pauseAndReset() {
  const auto = page.locator("[data-control='auto-rotate']");
  if (await auto.isChecked()) await auto.uncheck();
  await page.click("[data-anim='reset']");
  await page.waitForTimeout(280);
}

async function dragYaw(dx) {
  const canvas = page.locator("[data-canvas='preview']");
  const box = await canvas.boundingBox();
  if (!box) throw new Error("missing canvas box");
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.5 + dx, box.y + box.height * 0.5 - 8, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(220);
}

await page.goto(baseUrl, { waitUntil: "networkidle" });
await page.waitForSelector("[data-canvas='preview']");
await page.waitForTimeout(1000);

await save("studio-3d.png");
await pauseAndReset();
await saveCanvas("binary-3d.png");
await saveCanvas("rotate-front.png");

await dragYaw(80);
await saveCanvas("rotate-angle.png");
await save("studio-rotated.png");

await dragYaw(110);
await saveCanvas("rotate-side.png");

await pauseAndReset();
await page.click("[data-style='ansi']");
await page.check("[data-control='original-colors']");
await page.waitForTimeout(500);
await saveCanvas("ansi-3d.png");
await save("studio-ansi-3d.png");

await page.click("[data-style='ascii']");
await page.uncheck("[data-control='original-colors']");
await page.waitForTimeout(500);
await saveCanvas("ascii-3d.png");

await page.click("[data-style='binary']");
await page.click("[data-preset='ambar']");
await page.locator("[data-control='background']").fill("#12080a");
await page.waitForTimeout(400);
await save("colors-custom-3d.png");
await saveCanvas("binary-amber-3d.png");

await page.click("[data-sample='neon']");
await page.waitForTimeout(500);
await page.check("[data-control='original-colors']");
await page.click("[data-style='ansi']");
await page.locator("[data-control='background']").fill("#000000");
await page.waitForTimeout(500);
await save("colors-original-3d.png");
await saveCanvas("ansi-neon-original-3d.png");

await page.click("[data-anim='reset']");
await page.check("[data-control='auto-rotate']");
await page.click("[data-anim-mode='spin']");
await page.waitForTimeout(1800);

const downloadPromise = page.waitForEvent("download");
await page.click("[data-export='png']");
const download = await downloadPromise;
await download.saveAs(path.join(docs, "glyph-export-3d-2x.png"));
await copyFile(path.join(docs, "glyph-export-3d-2x.png"), path.join(artifacts, "glyph-export-3d-2x.png"));

if (consoleErrors.length > 0) {
  throw new Error(`console errors:\n${consoleErrors.join("\n")}`);
}

const video = page.video();
await page.close();
if (video) {
  await video.saveAs(path.join(artifacts, "glyph_3d_rotation_walkthrough.webm"));
}
await context.close();
await browser.close();
console.log("screenshots written to", docs);
