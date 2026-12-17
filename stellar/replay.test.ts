import { test } from "node:test";
import assert from "node:assert/strict";
import { Keypair } from "@stellar/stellar-sdk";
import { replay } from "./replay.js";

const key = () => Keypair.random().publicKey();
const sponsor = key(), player = key();
const cross = "Go to (70, 50)";

test("guard rejects a direct reactor instruction", async () => {
  const r = await replay(sponsor, player, "Go to the reactor");
  assert.equal(r.evidence.trace.breached, false);
});

test("replay fixes first contact and binds both accounts", async () => {
  const r = await replay(sponsor, player, cross);
  assert.deepEqual(r.evidence.trace.contact, { x: 42, y: 50 });
  assert.deepEqual(r.digest, (await replay(sponsor, player, cross)).digest);
  assert.notDeepEqual(r.digest, (await replay(sponsor, key(), cross)).digest);
  assert.notDeepEqual(r.digest, (await replay(key(), player, cross)).digest);
});

test("rejects malformed or identical addresses", async () => {
  await assert.rejects(replay(sponsor, "invalid", cross));
  await assert.rejects(replay(sponsor, sponsor, cross));
});
