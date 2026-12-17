import { Address, Contract, TransactionBuilder, scValToNative } from "@stellar/stellar-sdk";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { addr, networkPassphrase, read, server, sha, u32 } from "./chain.js";
import { verify } from "./verdict.js";
import { replay } from "./replay.js";

const load = (path: string) => JSON.parse(readFileSync(path, "utf8"));
const deployment = load(process.argv[3] ?? "hybrid.json");
const { contract, sponsor, referee, player, evidence, transactions, deadline, expiry, pqKey, signature } =
  load(process.argv[2] ?? "hybrid-escrow.json");
assert.equal(contract, deployment.contract);
assert.equal(sha(await server.getContractWasmByContractId(contract)), deployment.wasm);
const { digest, evidence: replayed } = await replay(sponsor, player, evidence.instruction);
assert.deepEqual(replayed, evidence);
assert.ok(replayed.trace.breached);
const escrow = new Contract(contract);

async function check(label: string, signer: string, method: string, args: unknown[], success = true) {
  const record = transactions[label];
  assert.match(record.hash, /^[0-9a-f]{64}$/);
  const response = await fetch("https://horizon-testnet.stellar.org/transactions/" + record.hash,
    { signal: AbortSignal.timeout(20000) });
  assert.ok(response.ok, label + " HTTP " + response.status);
  const tx = await response.json();
  assert.equal(tx.successful, success);
  assert.equal(record.status, success ? "SUCCESS" : "FAILED");
  assert.equal(tx.ledger, record.ledger);
  const envelope = TransactionBuilder.fromXDR(tx.envelope_xdr, networkPassphrase);
  assert.equal(Buffer.from(envelope.hash()).toString("hex"), record.hash);
  assert.ok("source" in envelope);
  assert.equal(envelope.source, signer);
  assert.equal(envelope.operations.length, 1);
  const op = envelope.operations[0];
  assert.ok(!op.source && op.type === "invokeHostFunction" && op.func.type === "hostFunctionTypeInvokeContract");
  const call = op.func.invokeContract;
  assert.equal(Address.fromScAddress(call.contractAddress).toString(), contract);
  assert.equal(call.functionName.toString(), method);
  const decoded = call.args.map(v => scValToNative(v));
  assert.deepEqual(decoded.map(v => v instanceof Uint8Array ? Buffer.from(v) : v), args);
  console.log(label, record.status, tx.ledger);
}

const publicKey = Buffer.from(pqKey,"base64");
const sig = Buffer.from(signature,"base64");
const verdict = {contract,sponsor,player,referee,id:1,value:10000000n,expiry:deadline,proof:digest};
assert.ok(verify(verdict,sig,publicKey));
assert.ok(!verify({...verdict,id:2},sig,publicKey));
const first = [sponsor, 1, player, referee, publicKey, 10000000n, deadline];
await check("unauthorizedFunding", player, "fund", first, false);
await check("fund", sponsor, "fund", first);
await check("unauthorizedPayout", player, "pay", [sponsor, 1, digest, sig], false);
await check("pay", referee, "pay", [sponsor, 1, digest, sig]);
await check("fundRefund", sponsor, "fund", [sponsor, 2, player, referee, publicKey, 20000000n, expiry]);
await check("refund", player, "refund", [sponsor, 2]);
assert.ok(transactions.pay.ledger < deadline && transactions.refund.ledger >= expiry);
for (const id of [1, 2]) {
  const b = await read(sponsor, escrow.call("get", addr(sponsor), u32(id)));
  assert.deepEqual(Buffer.from(b.pq_key), publicKey);
  assert.equal(b.player, player);
  assert.equal(b.referee, referee);
  assert.equal(b.amount, BigInt(id) * 10000000n);
  assert.equal(b.expiry, id === 1 ? deadline : expiry);
  if (id === 1) {
    assert.equal(b.state[0], "Paid");
    assert.deepEqual(Buffer.from(b.state[1]), digest);
  } else assert.deepEqual(b.state, ["Refunded"]);
}
console.log("Verified deployed code, transactions, replay and both terminal states.");
