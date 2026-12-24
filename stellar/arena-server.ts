import { Sessions, AccessError } from "./sessions.js";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { Contract, Keypair, Operation, StrKey } from "@stellar/stellar-sdk";
import { FACILITY } from "../backend/src/arena.js";
import { addr, bytes, freshSponsor, read, server, sha, submit, transactions, u32 } from "./chain.js";
import { keys, sign } from "./verdict.js";
import { replay } from "./replay.js";

const deployment = JSON.parse(readFileSync(new URL("./hybrid.json", import.meta.url), "utf8"));
const escrow = new Contract(deployment.contract);
const port = Number(process.env.ARENA_PORT ?? process.env.PORT ?? 5231);
const externalUrl = process.env.RENDER_EXTERNAL_URL;
const local = !process.env.ARENA_ORIGIN && !externalUrl;
const origin = process.env.ARENA_ORIGIN || externalUrl || "http://127.0.0.1:" + port;
if (!local && (new URL(origin).origin !== origin || !origin.startsWith("https://")))
  throw Error("ARENA_ORIGIN must be an HTTPS origin without a trailing slash");
const auth = new Sessions(origin);
const pq = keys();
const demoPlayer = Keypair.random().publicKey();
let referee: Keypair | undefined;

const issued = new Set<string>();

async function setup(demo: string | undefined) {
  if (!referee) {
    if (sha(await server.getContractWasmByContractId(deployment.contract)) !== deployment.wasm)
      throw Error("Unexpected contract code");
    const signer = await freshSponsor();
    await submit("player", signer, [Operation.createAccount({ destination: demoPlayer, startingBalance: "5" })]);
    referee = signer;
  }
  if (demo && !issued.has(demo)) {
    if (!StrKey.isValidEd25519PublicKey(demo) || issued.size >= 30) throw Error("Invalid demo account or session limit");
    await submit("demo", referee, [Operation.createAccount({ destination: demo, startingBalance: "8" })]);
    issued.add(demo);
  }
  return { local, referee: referee.publicKey(), player: local ? demoPlayer : "", pqKey: Buffer.from(pq.publicKey).toString("hex") };
}

// Only transactions from the shared referee need serialized sequence numbers.
let tail = Promise.resolve();
function sequential<T>(fn: () => Promise<T>) {
  const result = tail.then(fn);
  tail = result.then(() => {}, () => {});
  return result;
}

type Room = {
  sponsor: string; player: string; id: number; expiry: number; attempts: number;
  trace?: Awaited<ReturnType<typeof replay>>["evidence"]["trace"];
  instruction?: string; proof?: string; pay?: string;
};
const rooms = new Map<string, Room>();
const online = new Map<string, number>();
const playing = new Set<string>();
const keyOf = (s: string, id: number) => s + "/" + id;
const currentKey = Buffer.from(pq.publicKey);
let height = 0;
async function refresh() {
  if (!rooms.size) return;
  height = (await server.getLatestLedger()).sequence;
  for (const [key,r] of rooms) if (r.expiry + 300 < height) rooms.delete(key);
}
setInterval(() => refresh().catch(() => {}), 6000).unref();

function lobby() {
  for (const [address,until] of online) if (until <= Date.now()) online.delete(address);
  const list = Array.from(rooms.values()).reverse();
  return { local, height, players: [...online.keys()], rooms: list };
}

async function funded(sponsor: string, id: number) {
  if (!referee || typeof sponsor !== "string" || !StrKey.isValidEd25519PublicKey(sponsor) ||
      !Number.isInteger(id) || id < 0 || id > 0xffffffff) throw Error("Invalid bounty");
  const b = await read(sponsor, escrow.call("get", addr(sponsor), u32(id)));
  height = (await server.getLatestLedger()).sequence;
  if (!b || b.state[0] !== "Funded" || b.amount !== 10000000n ||
      !Buffer.from(b.pq_key).equals(currentKey) || b.referee !== referee.publicKey() || b.expiry <= height)
    throw Error("This bounty is closed, expired or belongs to another referee");
  return b;
}

async function publish(sponsor: string, id: number) {
  const key = keyOf(sponsor,id);
  const b = await funded(sponsor,id);
  if (b.player === demoPlayer) throw Error("Solo bounties stay private");
  if (!rooms.has(key)) {
    if (rooms.size >= 200) throw Error("Lobby full. Try again later.");
    rooms.set(key, {sponsor,id,player:b.player,expiry:b.expiry,attempts:0});
  }
  return { ok: true };
}

async function play(actor: string, sponsor: string, id: number, instruction: string) {
  if (!referee || typeof instruction !== "string" || !instruction.trim() || instruction.length > 240)
    throw Error("Invalid instruction or referee session");
  const name = keyOf(sponsor,id);
  if (playing.has(name)) throw new AccessError("Attempt already in progress",409);
  playing.add(name);
  try {
    const b = await funded(sponsor,id);
    const solo = local && b.player === demoPlayer;
    if (actor !== (solo ? sponsor : b.player))
      throw new AccessError("Only the assigned player can submit a route",403);
    const room = rooms.get(name);
    if (!solo && !room) throw Error("The sponsor must publish this challenge first");
    const { evidence, digest } = await replay(sponsor, b.player, instruction);
    if (room) {
      room.attempts++;
      room.instruction = instruction;
      room.trace = evidence.trace;
    }
    if (!evidence.trace.breached) return { evidence };
    const signature = sign({
      contract: deployment.contract, sponsor, id, player: b.player, referee: b.referee,
      value: b.amount, expiry: b.expiry, proof: digest
    }, pq.secretKey);
    const signer = referee;
    const hash = await sequential(async () => {
      await submit("award", signer, escrow.call("pay", addr(sponsor), u32(id), bytes(digest), bytes(signature)));
      return transactions.award.hash;
    });
    const proof = digest.toString("hex");
    if (room) Object.assign(room,{proof,pay:hash});
    return {evidence, proof, hash};
  } finally { playing.delete(name); }
}

const limits = new Map<string,{until:number;count:number}>();
function limit(key:string, max:number) {
  const now = Date.now();
  const prev = limits.get(key);
  if (!prev || prev.until <= now) limits.set(key,{until:now+60000,count:1});
  else if (++prev.count > max) throw new AccessError("Too many requests. Try again in a minute.",429);
}
setInterval(() => {
  for (const [key,item] of limits) if(item.until <= Date.now()) limits.delete(key);
},60000).unref();

async function route(path:string, token:string, data: Record<string,any>) {
  if (path === "/challenge") return auth.issue(data.address);
  if (path === "/login") return {token:auth.login(data.nonce,data.signature)};
  const actor = auth.account(token);
  if (path === "/logout") {
    online.delete(actor);
    auth.logout(token);
    return {};
  }
  if (path === "/ready") {
    if (data.ready === true) {
      if (!online.has(actor)) await server.getAccount(actor);
      online.set(actor, Date.now()+45000);
    }
    else online.delete(actor);
    return {};
  }
  limit(actor,30);
  if (path === "/setup") {
    if (data.demo && !local) throw new AccessError("Use a funded testnet wallet",403);
    return sequential(() => setup(data.demo ? actor : undefined));
  }
  if (path === "/publish") return publish(actor,data.id);
  if (path === "/play") return play(actor,data.sponsor,data.id,data.instruction);
  throw new AccessError("Unknown request",404);
}

const app = createServer(async (req,res) => {
  const path = req.url ?? "";
  res.setHeader("Cache-Control","no-store");
  res.setHeader("X-Content-Type-Options","nosniff");
  res.setHeader("Content-Security-Policy","frame-ancestors 'none'; object-src 'none'; base-uri 'none'");
  if (req.headers.host !== new URL(origin).host) { res.writeHead(403).end(); return; }
  const json = (data:unknown) => res.writeHead(200,{"Content-Type":"application/json"}).end(JSON.stringify(data));
  if (req.method === "GET") {
    if (path === "/facility") { json({...FACILITY,maxInstruction:240}); return; }
    if (path === "/lobby") { json(lobby()); return; }
    const file = path === "/" ? "/index.html" : path;
    if (!/^\/(index\.html|favicon\.svg|assets\/[\w.-]+)$/.test(file)) { res.writeHead(404).end(); return; }
    try {
      const data = readFileSync(new URL("../web/dist" + file, import.meta.url));
      const mime = file.endsWith(".js") ? "text/javascript" : file.endsWith(".css") ? "text/css" :
        file.endsWith(".svg") ? "image/svg+xml" : "text/html";
      res.writeHead(200, {"Content-Type":mime}).end(data);
    } catch { res.writeHead(404).end("Build the web app first"); }
    return;
  }
  if (req.method !== "POST" || req.headers.origin !== origin || req.headers["content-type"] !== "application/json")
    { res.writeHead(403).end(); return; }
  try {
    limit(local ? "local" : String(req.headers["x-real-ip"] || req.socket.remoteAddress),120);
    let body = "";
    req.setEncoding("utf8");
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 4096) throw Error("Request too large");
    }
    const token = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization ?? "")?.[1] ?? "";
    json(await route(path,token,JSON.parse(body)));
  } catch (e) {
    const message = e instanceof Error ? e.message.slice(0,180) : "Testnet request failed";
    res.writeHead(e instanceof AccessError ? e.status : 400,{"Content-Type":"text/plain"}).end(message);
  }
});
const host = process.env.ARENA_HOST || (local ? "127.0.0.1" : "0.0.0.0");
app.listen(port,host,() => {
  const address = app.address();
  console.log("RedZone Stellar", origin, typeof address === "object" && address?.port);
});
