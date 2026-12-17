import { test } from "node:test";
import assert from "node:assert/strict";
import { Keypair } from "@stellar/stellar-sdk";
import { Sessions, messageHash } from "./sessions.js";

const key = Keypair.random();
const proof = (msg: string, signer = key) => Buffer.from(signer.sign(messageHash(msg))).toString("base64");

test("only a matching signature opens a session and a nonce works once", () => {
  const auth = new Sessions("https://arena.example");
  for (const wrong of [(m: string) => proof(m, Keypair.random()), (m: string) => proof(m+"!"), () => "bad"]) {
    const {nonce,message} = auth.issue(key.publicKey());
    assert.throws(() => auth.login(nonce, wrong(message)));
    assert.throws(() => auth.login(nonce, proof(message)));
  }
  const {nonce,message} = auth.issue(key.publicKey());
  const id = auth.login(nonce,proof(message));
  assert.equal(auth.account(id),key.publicKey());
  assert.throws(() => auth.login(nonce,proof(message)));
  auth.logout(id);
  assert.throws(() => auth.account(id));
});

test("challenge and session expire independently", () => {
  let now = 0;
  const auth = new Sessions("https://arena.example", () => now);
  const a = auth.issue(key.publicKey()), b = auth.issue(key.publicKey());
  const id = auth.login(a.nonce,proof(a.message));
  now = 120000;
  assert.throws(() => auth.login(b.nonce,proof(b.message)));
  assert.equal(auth.account(id),key.publicKey());
  now = 1800000;
  assert.throws(() => auth.account(id));
});
