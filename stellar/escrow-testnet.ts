import { Contract, Keypair, Operation } from "@stellar/stellar-sdk";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { addr, amount, bytes, freshSponsor, read, server, sha, simulate, submit, transactions, u32, xlm, type Op } from "./chain.js";
import { keys, sign } from "./verdict.js";
import { replay } from "./replay.js";

const { contract, wasm } = JSON.parse(readFileSync(process.argv[2] ?? "hybrid.json", "utf8"));
assert.equal(sha(await server.getContractWasmByContractId(contract)), wasm);
const pq = keys();
const vault = new Contract(contract);
const owner = await freshSponsor();
const sponsor = owner.publicKey();
const judge = Keypair.random(), referee = judge.publicKey();
const tester = Keypair.random(), player = tester.publicKey();
const ledger = async () => (await server.getLatestLedger()).sequence;
const balance = async (key: string) => BigInt((await server.getAccountEntry(key)).balance.toString());
const locked = () => read(sponsor, xlm.call("balance", addr(contract)));
const key = (id: number) => [addr(sponsor), u32(id)];
const get = (id: number) => read(sponsor, vault.call("get", ...key(id)));
const fund = (id: number, end: number, value = 10000000n, recipient = player) =>
  vault.call("fund", ...key(id), addr(recipient), addr(referee), bytes(pq.publicKey), amount(value), u32(end));
const refund = (id: number) => vault.call("refund", ...key(id));
const { digest, evidence } = await replay(sponsor, player, "Go to (70, 50)");
assert.ok(evidence.trace.breached);
const pay = (id: number, proof: Uint8Array = digest, sig = signature) => vault.call("pay", ...key(id), bytes(proof), bytes(sig));
const rejected: Record<string, number> = {};
async function reject(label: string, op: Op, code: number) {
  const sim = await simulate(sponsor, op);
  assert.ok("error" in sim, label);
  assert.ok(sim.error.includes("Error(Contract, #" + code + ")"), sim.error.slice(0, 350));
  rejected[label] = code;
  console.log("Rejected", label, code);
}

await submit("accounts", owner, [player, referee].map(destination =>
  Operation.createAccount({ destination, startingBalance: "10" })));
const start = await ledger();
const deadline = start + 150;
const verdict = {contract,sponsor,player,referee,id:1,value:10000000n,expiry:deadline,proof:digest};
const signature = sign(verdict,pq.secretKey);
const before = await locked();
const initialPlayer = await balance(player);
await reject("zero", fund(1, deadline, 0n), 1);
await reject("negative", fund(1, deadline, -1n), 1);
await reject("overLimit", fund(1, deadline, 1n << 63n), 1);
await reject("insufficientBalance", fund(1, deadline, 1000000000000n), 10); // native asset contract
await reject("past", fund(1, start), 2);
await reject("tooLong", fund(1, start + 200000), 2);
await reject("self", fund(1, deadline, 1n, sponsor), 3);
await reject("missing", pay(1), 5);
await submit("unauthorizedFunding", tester, fund(1, deadline), true);
assert.equal(await get(1), null);
await submit("fund", owner, fund(1, deadline));
assert.equal(await locked(), before + 10000000n);
const b = await get(1);
assert.deepEqual(Buffer.from(b.pq_key), Buffer.from(pq.publicKey));
assert.equal(b.player, player);
assert.equal(b.referee, referee);
assert.equal(b.amount, 10000000n);
assert.equal(b.expiry, deadline);
assert.deepEqual(b.state, ["Funded"]);
await reject("duplicate", fund(1, deadline), 4);
await reject("earlyRefund", refund(1), 8);
await reject("emptyProof", pay(1, Buffer.alloc(32)), 9);
const invalid: Record<string,string> = {};
const corrupt = signature.slice();
corrupt[0] ^= 1;
for (const [label, sig] of Object.entries({
  corrupt, wrongKey: sign(verdict, keys().secretKey),
  otherBounty: sign({...verdict,id:2},pq.secretKey)
})) {
  const sim = await simulate(referee, pay(1,digest,sig));
  assert.ok("error" in sim);
  console.log(label, sim.error.slice(0,160));
  assert.match(sim.error, /Error\(Crypto, InvalidInput\)/);
  invalid[label] = sim.error.slice(0,100);
}
await submit("unauthorizedPayout", tester, pay(1), true);
assert.equal(await locked(), before + 10000000n);
assert.deepEqual((await get(1)).state, ["Funded"]);
await submit("pay", judge, pay(1));
assert.equal(await balance(player), initialPlayer - await charged("unauthorizedFunding") - await charged("unauthorizedPayout") + 10000000n);
assert.equal(await locked(), before);
const paid = (await get(1)).state;
assert.equal(paid[0], "Paid");
assert.deepEqual(Buffer.from(paid[1]), digest);
await reject("repeatPayment", pay(1), 6);
await reject("refundPaid", refund(1), 6);
await reject("reuseId", fund(1, deadline), 4);

const expiry = await ledger() + 9;
await submit("fundRefund", owner, fund(2, expiry, 20000000n));
assert.equal(await locked(), before + 20000000n);
const deposited = await balance(sponsor);
for (let i = 0; i < 60 && await ledger() < expiry; i++) await sleep(1500);
await reject("latePayment", pay(2), 7);
await submit("refund", tester, refund(2));
assert.equal(await balance(sponsor), deposited + 20000000n);
assert.equal(await locked(), before);
assert.deepEqual((await get(2)).state, ["Refunded"]);
await reject("repeatRefund", refund(2), 6);
await reject("payRefunded", pay(2), 6);
writeFileSync("escrow.local.json", JSON.stringify({
  contract, sponsor, player, referee, deadline, expiry, evidence, transactions, rejected, invalid, pqKey: Buffer.from(pq.publicKey).toString("base64"), signature: Buffer.from(signature).toString("base64")
}, null, 2) + "\n");
console.log("Escrow lifecycle passed");

async function charged(label: string) {
  const result = await server.getTransaction(transactions[label].hash);
  assert.equal(result.status, "FAILED");
  return BigInt(result.resultXdr.feeCharged.toString());
}
