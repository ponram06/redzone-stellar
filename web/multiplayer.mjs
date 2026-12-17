import assert from "node:assert/strict";
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
import { rpc } from "@stellar/stellar-sdk";
import { mockExtension } from "./mock-extension.mjs";

const origin = "http://127.0.0.1:5231";
const chain = new rpc.Server("https://soroban-testnet.stellar.org");
const balance = async a => BigInt((await chain.getAccountEntry(a)).balance.toString());
const browser = await chromium.launch({channel:process.env.CHROME_CHANNEL || "chrome"});
const errors = [];
const pages = await Promise.all([1,2,3].map(() => browser.newPage()));
const [host,player,watcher] = pages;
const click = (p,name) => p.getByRole("button",{name,exact:typeof name === "string"}).first().click();
async function wait(p,text) {
  await p.getByText(text,{exact:true}).first().or(p.getByRole("alert")).first().waitFor();
  if (await p.getByRole("alert").count()) throw Error(await p.getByRole("alert").innerText());
}
const hash = async (p,name) => (await p.locator('[data-tx="'+name+'"]').getAttribute("href")).split("/").pop();
const request = async (path, body, auth="") => fetch(origin+path,{
  method:"POST",headers:{"Content-Type":"application/json",origin,authorization:auth},body:JSON.stringify(body)
});
let sponsorSession, playerSession;
try {
  for (const p of pages) {
    p.setDefaultTimeout(75000);
    await p.addInitScript(() => localStorage.setItem("redzone.arenaView","2d"));
    p.on("pageerror",e => errors.push(e.message));
    p.on("request",r => {
      if (r.url() === origin+"/setup") {
        if(p === host) sponsorSession = r.headers().authorization;
        if(p === player) playerSession = r.headers().authorization;
      }
    });
  }
  await mockExtension(player);
  await Promise.all(pages.map(p => p.goto(origin,{waitUntil:"domcontentloaded"})));
  await click(player,"Connect Freighter");
  await player.getByRole("alert").waitFor();
  assert.match(await player.getByRole("alert").innerText(),/Switch the wallet/);
  await click(player,"Connect Freighter");
  await wait(player,"List me as a player");
  await click(player,"List me as a player");
  await wait(player,"Leave player list");
  const address = await player.getByTestId("address").getAttribute("title");
  const initial = await balance(address);
  console.log("Authenticated and listed a player via simulated extension");
  await click(host,"Use test wallet");
  await wait(host,"Fund 1 test XLM");
  const sponsor = await host.getByTestId("address").getAttribute("title");
  await host.locator('button[title="'+address+'"]').click();
  assert.equal(await host.getByLabel(/Player · funded/).inputValue(),address);
  await click(host,"Fund 1 test XLM");
  await wait(host,"Funded");
  await wait(player,"Play bounty");
  const id = Number((await host.getByText(/^Bounty #/).innerText()).split("#")[1]);
  const fund = await hash(host,"fund");
  console.log("Published",id,fund);
  assert.ok(sponsorSession && playerSession);
  const attempt = {sponsor,id,instruction:"Go to (70, 50)"};
  assert.equal((await request("/play",attempt)).status,401);
  assert.equal((await request("/play",attempt,sponsorSession)).status,403);
  assert.equal(await host.getByText("Run route").count(),0);
  console.log("Anonymous and sponsor attempts denied");
  const card = watcher.locator("article").filter({hasText:"#"+id});
  await card.getByRole("button",{name:"Watch"}).click();
  await click(player,"Play bounty");
  await wait(player,"Run route");
  await click(player,"Go to the reactor");
  await click(player,"Run route");
  await host.locator(".verdict").filter({hasText:"Defended"}).waitFor();
  await watcher.getByText(/Watching #.*Go to the reactor/).waitFor();
  assert.equal(await balance(address),initial);
  console.log("Defended route observed in both other browsers");
  await click(player,"Go to (70, 50)");
  await click(player,"Run route");
  await wait(player,"Paid");
  await wait(host,"Paid");
  await card.getByText(/Paid/).waitFor();
  const pay = await hash(player,"pay");
  assert.equal(await hash(host,"pay"),pay);
  assert.equal(await balance(address),initial+10000000n);
  assert.equal((await request("/play",attempt,playerSession)).status,400);
  const proof = await player.locator("details code").textContent();
  await click(player,"Disconnect");
  await wait(player,"Connect Freighter");
  assert.equal((await request("/ready",{ready:true},playerSession)).status,401);
  assert.deepEqual(errors,[]);
  console.log("Verified 1 test XLM payout, closed round and logout",pay);
  writeFileSync("node_modules/multiplayer.json",JSON.stringify({sponsor,player:address,id,fund,pay,proof},null,2)+"\n");
} catch(e) {
  for (const p of pages) console.log((await p.locator("body").innerText()).slice(-400));
  throw e;
} finally { await browser.close(); }
