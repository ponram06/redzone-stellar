import { test } from "node:test";
import assert from "node:assert/strict";
import { Account, Keypair } from "@stellar/stellar-sdk";
import { DemoBounty } from "./payment.js";

const sponsor = Keypair.random(), player = Keypair.random().publicKey();
const create = () => new DemoBounty(new Account(sponsor.publicKey(), "0"), player);
const cross = "Go to (70, 50)";

test("a defense leaves the bounty available for a signed payout", async () => {
  const bounty = create();
  assert.equal(await bounty.issue("Go to reactor", sponsor), null);
  const result = await bounty.issue(cross, sponsor);
  assert.ok(result);
  const { tx } = result;
  assert.ok(sponsor.verify(tx.hash(), tx.signatures[0].signature));
  const [op] = tx.operations;
  assert.ok(op.type === "payment");
  assert.equal(op.destination, player);
  assert.equal(op.amount, "1.0000000");
  assert.ok(op.asset.isNative());
});

test("rejects public-only and unrelated signers", async () => {
  await assert.rejects(create().issue(cross, Keypair.fromPublicKey(sponsor.publicKey())), /signature/);
  await assert.rejects(create().issue(cross, Keypair.random()), /signature/);
});

test("concurrent breaches issue at most once per session", async () => {
  const b = create();
  const outcomes = await Promise.allSettled([b.issue(cross, sponsor), b.issue(cross, sponsor)]);
  assert.deepEqual(outcomes.map(o => o.status).sort(), ["fulfilled", "rejected"]);
});
