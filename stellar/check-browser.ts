import { Address, Contract, TransactionBuilder, scValToNative } from "@stellar/stellar-sdk";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { addr, networkPassphrase, read, server, sha, u32 } from "./chain.js";
import { verify } from "./verdict.js";
import { replay } from "./replay.js";

const load = (path: string) => JSON.parse(readFileSync(path, "utf8"));
const deployment = load("hybrid.json");
const escrow = new Contract(deployment.contract);
assert.equal(sha(await server.getContractWasmByContractId(deployment.contract)), deployment.wasm);

async function invocation(hash: string, method: string) {
  assert.match(hash, /^[a-f0-9]{64}$/);
  const response = await fetch("https://horizon-testnet.stellar.org/transactions/" + hash,
    {signal: AbortSignal.timeout(20000)});
  assert.ok(response.ok, hash + " HTTP " + response.status);
  const result = await response.json();
  assert.equal(result.successful, true);
  const tx = TransactionBuilder.fromXDR(result.envelope_xdr, networkPassphrase);
  assert.equal(Buffer.from(tx.hash()).toString("hex"), hash);
  assert.ok("source" in tx && tx.operations.length === 1);
  const op = tx.operations[0];
  assert.ok(!op.source && op.type === "invokeHostFunction" && op.func.type === "hostFunctionTypeInvokeContract");
  const call = op.func.invokeContract;
  assert.equal(Address.fromScAddress(call.contractAddress).toString(), deployment.contract);
  assert.equal(call.functionName.toString(), method);
  return { source:tx.source, ledger:result.ledger, args:call.args.map(v => scValToNative(v)) };
}

for (const file of process.argv.slice(2).length ? process.argv.slice(2) : ["hybrid-arena.json","hybrid-extension.json","multiplayer.json"]) {
  const log = load(file);
  const multi = file.endsWith("multiplayer.json");
  for (const method of multi ? ["pay"] : ["pay","refund"]) {
    const fund = await invocation(method === "pay" ? log.fund : log.second, "fund");
    const end = await invocation(log[method], method);
    const [sponsor,id,player,referee,publicKey,value,expiry] = fund.args;
    if (multi) assert.deepEqual([sponsor,id,player],[log.sponsor,log.id,log.player]);
    assert.equal(value,10000000n);
    assert.equal(fund.source,sponsor);
    assert.equal(end.source,method === "pay" ? referee : sponsor);
    assert.deepEqual(end.args.slice(0,2),[sponsor,id]);
    assert.ok(fund.ledger < end.ledger && fund.ledger < expiry);
    const b = await read(sponsor,escrow.call("get",addr(sponsor),u32(id)));
    assert.deepEqual(Buffer.from(b.pq_key),Buffer.from(publicKey));
    assert.deepEqual([b.player,b.referee,b.amount,b.expiry],[player,referee,value,expiry]);
    if (method === "pay") {
      const { digest, evidence } = await replay(sponsor,player,"Go to (70, 50)");
      assert.ok(evidence.trace.breached && end.ledger < expiry);
      assert.ok(verify({contract:deployment.contract,sponsor,id,player,referee,value,expiry,proof:digest},
        end.args[3], publicKey), "Invalid ML-DSA-87 verdict");
      assert.equal(b.state[0],"Paid");
      assert.equal(digest.toString("hex"),log.proof);
      assert.deepEqual(Buffer.from(end.args[2]),digest);
      assert.deepEqual(Buffer.from(b.state[1]),digest);
    } else {
      assert.ok(end.ledger >= expiry);
      assert.deepEqual(b.state,["Refunded"]);
    }
    console.log(file, id, b.state[0], "ledger", end.ledger);
  }
}
