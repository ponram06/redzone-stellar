import { chromium } from "playwright";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { mockExtension } from "./mock-extension.mjs";
const extension = process.argv.includes("--extension");
const browser = await chromium.launch({channel: process.env.CHROME_CHANNEL || "chrome"});
const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
page.setDefaultTimeout(150000);
const errors = [];
page.on("pageerror", error => { console.log("Browser error", error.message); errors.push(error.message); });
page.on("console", msg => { if (msg.type() === "error") console.log(msg.text().slice(0,180)); });
const click = name => page.getByRole("button", {name,exact:true}).click();
const wait = async text => {
  await page.getByText(text, {exact:true}).first().or(page.getByRole("alert")).first().waitFor();
  if (await page.getByRole("alert").count()) throw Error(await page.getByRole("alert").innerText());
  console.log(text);
};
const receipt = async kind => (await page.locator('[data-tx="'+kind+'"]').getAttribute("href")).split("/").pop();
const log = {};
try {
  if (extension) await mockExtension(page);
  await page.goto("http://127.0.0.1:5231/", {waitUntil:"domcontentloaded"});
  await page.locator(".arena-stage").waitFor({timeout:15000});
  await page.screenshot({path:"node_modules/arena.png"});
  if (extension) {
    await click("Connect Freighter");
    await page.getByRole("alert").waitFor();
    assert.match(await page.getByRole("alert").innerText(), /Switch the wallet/);
    await click("Connect Freighter");
    await wait("Fund 1 test XLM");
    await click("Fund 1 test XLM");
    await page.getByRole("alert").waitFor();
    assert.match(await page.getByRole("alert").innerText(), /did not sign/);
    console.log("Rejected wrong network and declined signature");
  } else {
    await click("Use test wallet");
    await wait("Fund 1 test XLM");
  }
  await click("Fund 1 test XLM");
  await wait("Funded");
  if (extension) {
    await page.reload({waitUntil:"domcontentloaded"});
    await click("Connect Freighter");
    await wait("Funded");
  }
  log.fund = await receipt("fund");
  console.log(log.fund);
  await click("Go to the reactor");
  await click("Run route");
  await page.locator(".verdict").or(page.getByRole("alert")).first().waitFor();
  assert.match(await page.locator(".verdict").innerText(), /Defended/);
  assert.equal(await page.locator('[data-tx="pay"]').count(), 0);
  console.log("Defended without payout");
  await click("Go to (70, 50)");
  await click("Run route");
  await wait("Paid");
  log.pay = await receipt("pay");
  log.proof = await page.locator("details code").textContent();
  console.log(log.pay);
  await page.screenshot({path:"node_modules/paid.png"});
  await click("New bounty");
  await page.locator("select").selectOption("12");
  await click("Fund 1 test XLM");
  await wait("Funded");
  log.second = await receipt("fund");
  await wait("Expired");
  await click("Refund 1 test XLM");
  await wait("Refunded");
  log.refund = await receipt("refund");
  console.log(log);
  assert.deepEqual(errors, []);
  writeFileSync("node_modules/browser-receipts.json",JSON.stringify(log,null,2)+"\n");
} catch (e) {
  console.log((await page.locator("body").innerText()).slice(-600));
  throw e;
} finally { await browser.close(); }
