import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";

const captureUrl = process.env.DEMO_CAPTURE_URL ?? "http://127.0.0.1:5174/demo-video.html";
const outputDir = resolve("web/node_modules");
const output = resolve(outputDir, "redzone-stellar-demo.webm");
await mkdir(outputDir, { recursive: true });

const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--use-gl=swiftshader", "--enable-webgl"],
});
const context = await browser.newContext({
  viewport: { width: 1600, height: 900 },
  deviceScaleFactor: 1,
  recordVideo: { dir: outputDir, size: { width: 1600, height: 900 } },
});
const page = await context.newPage();
page.on("pageerror", (error) => console.error("Page error:", error.message));

async function slide(key, duration) {
  await page.evaluate((name) => window.redzoneDemoSlide?.(name), key);
  await page.waitForTimeout(duration);
}

try {
  await page.goto(captureUrl, { waitUntil: "domcontentloaded" });
  await page.locator(".film-scene canvas").waitFor({ timeout: 30_000 });
  await page.waitForTimeout(8500);
  await slide("opening", 4500);
  await slide("facility", 6500);

  // A slow camera move across the real 3D scene, using the renderer's existing orbit controls.
  await page.mouse.move(1120, 470);
  await page.mouse.down();
  await page.mouse.move(940, 445, { steps: 36 });
  await page.mouse.up();
  await page.waitForTimeout(1600);

  await slide("funding", 7000);
  await slide("breach", 11_000);
  await slide("paid", 9500);
  await slide("refund", 7000);
  await slide("closing", 7000);
} finally {
  const video = page.video();
  await context.close();
  if (video) await video.saveAs(output);
  await browser.close();
}
console.log(output);
