import { chromium } from "playwright";
import { mkdir, copyFile } from "node:fs/promises";
import path from "node:path";

const docs = "/workspace/docs/screenshots";
const artifacts = "/opt/cursor/artifacts";
const strawberry = "/workspace/fixtures/strawberry-square.jpg";
await mkdir(docs, { recursive: true });
await mkdir(artifacts, { recursive: true });

const browser = await chromium.launch({ channel: "chrome", headless: true });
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
await page.setInputFiles("input[type='file']", strawberry);
await page.waitForTimeout(700);
await page.click("[data-style='binary']");
await page.waitForTimeout(400);

await save("strawberry-studio.png", true);

const downloadPromise = page.waitForEvent("download");
await page.click("[data-export='png']");
const download = await downloadPromise;
await download.saveAs(path.join(docs, "strawberry-binary-export.png"));
await copyFile(
  path.join(docs, "strawberry-binary-export.png"),
  path.join(artifacts, "strawberry-binary-export.png"),
);
await copyFile(
  path.join(docs, "strawberry-binary-export.png"),
  path.join(docs, "strawberry-binary.png"),
);
await copyFile(
  path.join(docs, "strawberry-binary.png"),
  path.join(artifacts, "strawberry-binary.png"),
);

await page.click("[data-style='ansi']");
await page.check("[data-control='original-colors']");
await page.waitForTimeout(400);
await saveCanvas("strawberry-ansi.png");

await page.click("[data-style='ascii']");
await page.uncheck("[data-control='original-colors']");
await page.waitForTimeout(400);
await saveCanvas("strawberry-ascii.png");

await page.click("[data-style='binary']");
await page.check("[data-control='original-colors']");
await page.waitForTimeout(400);
await saveCanvas("strawberry-binary-color.png");

await browser.close();
console.log("strawberry screenshots written");
