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
await page.waitForTimeout(700);

const title = await page.title();
if (!title.includes("Glyph")) throw new Error(`unexpected title: ${title}`);

const view = await page.locator("[data-canvas='preview']").getAttribute("data-view");
if (view !== "3d") throw new Error(`expected 3d view, got ${view}`);

await page.uncheck("[data-control='auto-rotate']");
await page.click("[data-anim='reset']");
const canvas = page.locator("[data-canvas='preview']");
const box = await canvas.boundingBox();
if (!box || box.width < 100 || box.height < 80) {
  throw new Error("preview canvas is too small");
}

const yawBefore = await canvas.getAttribute("data-yaw");
await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
await page.mouse.down();
await page.mouse.move(box.x + box.width * 0.5 + 120, box.y + box.height * 0.5, { steps: 8 });
await page.mouse.up();
await page.waitForTimeout(150);
const yawAfter = await canvas.getAttribute("data-yaw");
if (!yawBefore || !yawAfter || yawBefore === yawAfter) {
  throw new Error(`camera yaw did not change: ${yawBefore} -> ${yawAfter}`);
}

await page.click("[data-anim='reset']");
await page.check("[data-control='auto-rotate']");
await page.click("[data-anim-mode='orbit']");
await page.waitForTimeout(400);
const orbitYaw = await canvas.getAttribute("data-yaw");
await page.waitForTimeout(500);
const orbitYawLater = await canvas.getAttribute("data-yaw");
if (orbitYaw === orbitYawLater) {
  throw new Error("orbit animation did not change yaw");
}

await page.click("[data-sample='circulo']");
await page.waitForTimeout(400);
await page.click("[data-sample='morango']");
await page.check("[data-control='original-colors']");
await page.waitForTimeout(400);
await page.uncheck("[data-control='original-colors']");
await page.click("[data-sample='paisagem']");
await page.waitForTimeout(300);
await page.click("[data-style='ascii']");
await page.click("text=Detalhada");
await page.locator("[data-control='density']").fill("90");
await page.check("[data-control='invert']");
await page.click("[data-preset='ciano']");
await page.waitForTimeout(300);

await page.click("[data-export='copy']");
await page.waitForTimeout(200);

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
if (!downloadName.includes("glyph-binary-3d-2x.png")) {
  throw new Error(`unexpected PNG download: ${downloadName}`);
}

await page.click("[data-style='ansi']");
const ansiDownloadPromise = page.waitForEvent("download");
await page.click("[data-export='text']");
const ansiDownload = await ansiDownloadPromise;
if (!ansiDownload.suggestedFilename().endsWith(".ans")) {
  throw new Error(`unexpected ANSI download: ${ansiDownload.suggestedFilename()}`);
}

if (consoleErrors.length > 0) {
  throw new Error(`console errors:\n${consoleErrors.join("\n")}`);
}

console.log(JSON.stringify({ title, yawBefore, yawAfter, downloadName }, null, 2));
await browser.close();
