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

async function dragBy(dx, dy = 0) {
  const canvas = page.locator("[data-canvas='preview']");
  const box = await canvas.boundingBox();
  if (!box) throw new Error("missing canvas box");
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.5 + dx, box.y + box.height * 0.5 + dy, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(220);
}

async function setYaw(target) {
  const canvas = page.locator("[data-canvas='preview']");
  for (let i = 0; i < 8; i += 1) {
    const yaw = Number(await canvas.getAttribute("data-yaw"));
    let delta = target - yaw;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    if (Math.abs(delta) < 0.04) return;
    await dragBy(delta / 0.008, 0);
  }
}

async function setPitch(target) {
  const canvas = page.locator("[data-canvas='preview']");
  for (let i = 0; i < 6; i += 1) {
    const pitch = Number(await canvas.getAttribute("data-pitch"));
    const delta = target - pitch;
    if (Math.abs(delta) < 0.04) return;
    await dragBy(0, delta / 0.008);
  }
}

await page.goto(baseUrl, { waitUntil: "networkidle" });
await page.waitForSelector("[data-canvas='preview']");
await page.waitForTimeout(1000);

await save("studio-3d.png");
await pauseAndReset();
await saveCanvas("binary-3d.png");
await saveCanvas("rotate-front.png");

await dragBy(80, -8);
await saveCanvas("rotate-angle.png");
await save("studio-rotated.png");

await dragBy(110, 0);
await saveCanvas("rotate-side.png");

await page.click("[data-sample='circulo']");
await page.waitForTimeout(700);
await pauseAndReset();
await setYaw(0);
await setPitch(0.08);
await saveCanvas("sphere-front.png");
await save("studio-sphere-front.png");

await setYaw(Math.PI / 4);
await setPitch(0.18);
await saveCanvas("sphere-angle.png");

await setYaw(Math.PI / 2);
await setPitch(0.04);
await saveCanvas("sphere-side.png");
await save("studio-sphere-side.png");

await page.click("[data-sample='morango']");
await page.check("[data-control='original-colors']");
await page.waitForTimeout(700);
await pauseAndReset();
await setYaw(0.55);
await setPitch(0.22);
await saveCanvas("strawberry-volume-3d.png");
await save("studio-strawberry-3d.png");

await page.uncheck("[data-control='original-colors']");
await page.click("[data-sample='retrato']");
await page.waitForTimeout(500);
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

await page.click("[data-sample='circulo']");
await page.click("[data-style='binary']");
await page.uncheck("[data-control='original-colors']");
await page.click("[data-preset='branco']");
await page.waitForTimeout(500);
await page.click("[data-anim='reset']");
await page.check("[data-control='auto-rotate']");
await page.click("[data-anim-mode='spin']");
await page.waitForTimeout(4200);

await page.click("[data-sample='morango']");
await page.check("[data-control='original-colors']");
await page.waitForTimeout(2800);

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
  await video.saveAs(path.join(artifacts, "glyph_sphere_rotation_walkthrough.webm"));
}
await context.close();
await browser.close();
console.log("screenshots written to", docs);
