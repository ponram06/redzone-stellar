import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { replay } from "./replay.js";

const { hash, evidence } = JSON.parse(readFileSync(process.argv[2] ?? "receipt.json", "utf8"));
assert.match(hash, /^[a-f0-9]{64}$/);
const { sponsor, player, instruction } = evidence;
const round = await replay(sponsor, player, instruction);
assert.deepEqual(evidence, round.evidence, "Replay differs from recorded evidence");
assert.ok(round.evidence.trace.breached, "No breach");
const url = "https://horizon-testnet.stellar.org/transactions/" + hash;
async function get(path: string) {
  const res = await fetch(url + path, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error("Horizon HTTP " + res.status);
  return res.json();
}
const [tx, operations] = await Promise.all([get(""), get("/operations")]);
assert.equal(tx.hash, hash);
assert.equal(tx.successful, true);
assert.equal(tx.source_account, sponsor);
assert.equal(tx.memo_type, "hash");
assert.equal(tx.memo, round.digest.toString("base64"));
assert.equal(tx.operation_count, 1);
const [op] = operations._embedded.records;
assert.equal(op.transaction_hash, hash);
assert.equal(op.type, "payment");
assert.equal(op.asset_type, "native");
assert.equal(op.from, sponsor);
assert.equal(op.to, player);
assert.equal(op.amount, round.evidence.amount);
console.log("Verified breach, replay hash and 1 test XLM payment in ledger", tx.ledger, url);
