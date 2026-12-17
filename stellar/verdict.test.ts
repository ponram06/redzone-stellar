import assert from "node:assert/strict";
import { test } from "node:test";
import { StrKey, Keypair } from "@stellar/stellar-sdk";
import { readFileSync } from "node:fs";
import { keys, sign, verify, type Verdict } from "./verdict.js";
import { replay } from "./replay.js";

const log = JSON.parse(readFileSync(new URL("./hybrid-escrow.json",import.meta.url),"utf8"));
const { contract, sponsor, player, referee, deadline } = log;
const { digest } = await replay(sponsor,player,log.evidence.instruction);
const v: Verdict = { contract, sponsor, player, referee, expiry:deadline, id:1, value:10000000n, proof:digest };
const signature = Buffer.from(log.signature,"base64");
const publicKey = Buffer.from(log.pqKey,"base64");

test("verify recorded testnet verdict from replay without RPC access", () => {
  assert.equal(signature.length,4627);
  assert.equal(publicKey.length,2592);
  assert.ok(verify(v,signature,publicKey));
});

const other = Keypair.random().publicKey();
for (const [field, value] of Object.entries({
  contract: StrKey.encodeContract(Buffer.alloc(32,1)),
  sponsor:other, player:other, referee:other, expiry:deadline+1,
  id:2, value:v.value+1n, proof:Buffer.alloc(32,1)
})) {
  test("reject a changed " + field, () => {
    assert.equal(verify({...v,[field]:value},signature,publicKey),false);
  });
}

test("new keys sign only their own verdicts", () => {
  const pair = keys();
  const signed = sign(v,pair.secretKey);
  assert.ok(verify(v,signed,pair.publicKey));
  assert.equal(verify(v,signed,publicKey),false);
  signed[0] ^= 1;
  assert.equal(verify(v,signed,pair.publicKey),false);
});
