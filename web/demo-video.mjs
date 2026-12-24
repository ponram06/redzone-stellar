import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";

const outputDir = resolve("web/node_modules");
const output = resolve(outputDir, "redzone-stellar-demo.webm");
await mkdir(outputDir, { recursive: true });

const slides = [
  {
    image: "arena.png", tag: "REDZONE STELLAR · STELLAR HACKS: FULL ORBIT",
    title: "Can you trick a guarded robot?",
    body: "A robot arena where player routes become safety bounties.",
  },
  {
    image: "arena.png", tag: "THE CHALLENGE",
    title: "Reach the reactor without crossing the red zone.",
    body: "Players authenticate, join the arena, and attempt a route. The referee evaluates the result.",
  },
  {
    image: "paid.png", tag: "SOROBAN · TESTNET",
    title: "Bounty funding and settlement are recorded on Stellar.",
    body: "The screenshot shows a testnet payout receipt. Use the project’s explorer link to inspect the transaction.",
  },
  {
    image: "paid.png", tag: "WHAT IS ON-CHAIN",
    title: "Escrow enforces the assigned player and bounty outcome.",
    body: "Gameplay simulation and referee computation run off-chain; Soroban handles escrow state and payout/refund settlement.",
  },
  {
    image: "arena.png", tag: "TRY THE DEMO",
    title: "RedZone Stellar",
    body: "Live demo · Connect a Stellar testnet wallet · Fund, play, and inspect receipts\nTestnet project; not production funds.",
  },
];

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
*{box-sizing:border-box}html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#080a0e;color:#f3f5f7;font-family:Inter,system-ui,Segoe UI,sans-serif}
main{height:100%;display:grid;grid-template-columns:56% 44%;align-items:center;padding:54px 64px;gap:36px;background:radial-gradient(ellipse at 20% 45%,#252930 0,#101217 52%,#080a0e 100%)}
.visual{height:78vh;border:1px solid #424750;border-radius:14px;overflow:hidden;box-shadow:0 30px 90px #0009;background:#14171c;display:grid;place-items:center}.visual img{width:100%;height:100%;object-fit:contain}
.copy{padding-right:28px}.brand{font-size:13px;letter-spacing:.19em;color:#ff5359;font-weight:800;margin-bottom:26px}.line{width:52px;height:3px;background:#ff5359;margin:0 0 26px}.title{font-size:clamp(36px,4vw,58px);line-height:1.04;letter-spacing:-.04em;margin:0 0 20px}.body{font-size:21px;line-height:1.55;color:#b9bec7;white-space:pre-line;max-width:620px}.foot{position:absolute;bottom:24px;left:64px;color:#757c87;font-size:12px;letter-spacing:.08em}
</style></head><body><main><div class="visual"><img id="shot"></div><section class="copy"><div class="brand" id="tag"></div><div class="line"></div><h1 class="title" id="title"></h1><div class="body" id="body"></div></section></main><div class="foot">REDZONE STELLAR · SOROBAN TESTNET</div></body></html>`;

const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--disable-gpu"] });
const context = await browser.newContext({
  viewport: { width: 1600, height: 900 },
  recordVideo: { dir: outputDir, size: { width: 1600, height: 900 } },
});
const page = await context.newPage();
try {
  await page.setContent(html);
  for (const slide of slides) {
    await page.locator("#shot").evaluate((img, src) => { img.src = src; }, new URL(`./demo-video-assets/${slide.image}`, `file://${resolve("web/demo-video.mjs").replaceAll("\\", "/")}`).href);
    await page.locator("#tag").textContent(slide.tag);
    await page.locator("#title").textContent(slide.title);
    await page.locator("#body").textContent(slide.body);
    await page.waitForTimeout(4300);
  }
} finally {
  const video = page.video();
  await context.close();
  if (video) await video.saveAs(output);
  await browser.close();
}
console.log(output);
