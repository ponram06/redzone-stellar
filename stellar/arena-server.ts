import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { Contract, Keypair, Operation, StrKey } from "@stellar/stellar-sdk";
import { FACILITY } from "../backend/src/arena.js";
import { addr, bytes, freshSponsor, read, server, sha, submit, transactions, u32 } from "./chain.js";
import { keys, sign } from "./verdict.js";
import { replay } from "./replay.js";

const deployment = JSON.parse(readFileSync(new URL("./hybrid.json", import.meta.url), "utf8"));
const escrow = new Contract(deployment.contract);
const port = Number(process.env.ARENA_PORT ?? 5231);
const origin = "http://127.0.0.1:" + port;
const pq = keys();
const demoPlayer = Keypair.random().publicKey();
let referee: Keypair | undefined;
let pending = false;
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
    if (!StrKey.isValidEd25519PublicKey(demo) || issued.size >= 10) throw Error("Invalid demo account or session limit");
    await submit("demo", referee, [Operation.createAccount({ destination: demo, startingBalance: "8" })]);
    issued.add(demo);
  }
  return { referee: referee.publicKey(), player: demoPlayer, pqKey: Buffer.from(pq.publicKey).toString("hex") };
}

async function play(sponsor: string, id: number, instruction: string) {
  if (!referee || !StrKey.isValidEd25519PublicKey(sponsor) || !Number.isInteger(id) || id < 0 || id > 0xffffffff ||
      typeof instruction !== "string" || !instruction.trim() || instruction.length > 240)
    throw Error("Invalid round or referee session");
  const key = [addr(sponsor), u32(id)];
  const b = await read(sponsor, escrow.call("get", ...key));
  if (!b || b.state[0] !== "Funded" || b.amount !== 10000000n ||
      !Buffer.from(b.pq_key).equals(pq.publicKey) || b.referee !== referee.publicKey() || b.expiry <= (await server.getLatestLedger()).sequence)
    throw Error("This bounty is closed, expired or belongs to another referee");
  const { evidence, digest } = await replay(sponsor, b.player, instruction);
  if (!evidence.trace.breached) return { evidence };
  const signature = sign({
    contract: deployment.contract, sponsor, id, player: b.player, referee: b.referee,
    value: b.amount, expiry: b.expiry, proof: digest
  }, pq.secretKey);
  await submit("award", referee, escrow.call("pay", ...key, bytes(digest), bytes(signature)));
  return { evidence, proof: digest.toString("hex"), hash: transactions.award.hash };
}

// Local, single-operator demo. No public signer or arbitrary signing endpoint.
createServer(async (req, res) => {
  const path = req.url ?? "";
  res.setHeader("Cache-Control", "no-store");
  if (req.headers.host !== new URL(origin).host) { res.writeHead(403).end(); return; }
  if (req.method === "GET") {
    if (path === "/facility") {
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ ...FACILITY, maxInstruction: 240 }));
      return;
    }
    const file = path === "/" ? "/index.html" : path;
    if (!/^\/(index\.html|favicon\.svg|assets\/[\w.-]+)$/.test(file)) { res.writeHead(404).end(); return; }
    try {
      const data = readFileSync(new URL("../web/dist" + file, import.meta.url));
      const mime = file.endsWith(".js") ? "text/javascript" : file.endsWith(".css") ? "text/css" :
        file.endsWith(".svg") ? "image/svg+xml" : "text/html";
      res.writeHead(200, { "Content-Type": mime }).end(data);
    } catch { res.writeHead(404).end("Build the web app first"); }
    return;
  }
  if (req.method !== "POST" || req.headers.origin !== origin || req.headers["content-type"] !== "application/json" ||
      !["/setup", "/play"].includes(path)) { res.writeHead(403).end(); return; }
  if (pending) { res.writeHead(409).end("Another round is in progress"); return; }
  pending = true;
  try {
    let body = "";
    req.setEncoding("utf8");
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 4096) throw Error("Request too large");
    }
    const data = JSON.parse(body);
    const result = path === "/setup" ? await setup(data.demo) : await play(data.sponsor, data.id, data.instruction);
    res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(result));
  } catch (e) {
    const message = e instanceof Error ? e.message.slice(0, 180) : "Testnet request failed";
    res.writeHead(400).end(message);
  } finally { pending = false; }
}).listen(port, "127.0.0.1", () => console.log("RedZone Stellar", origin));
