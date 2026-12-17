import { Address, Operation } from "@stellar/stellar-sdk";
import { readFileSync, writeFileSync } from "node:fs";
import { freshSponsor, sha, submit, transactions } from "./chain.js";
import assert from "node:assert/strict";

const wasm = readFileSync("../soroban/target/wasm32v1-none/release/redzone_escrow.wasm");
const signer = await freshSponsor();
const wasmHash = await submit("upload", signer, Operation.uploadContractWasm({ wasm }));
assert.equal(Buffer.from(wasmHash).toString("hex"), sha(wasm));
const contract = await submit("deploy", signer, Operation.createCustomContract({
  address: new Address(signer.publicKey()), wasmHash
}));
assert.match(contract, /^C[A-Z2-7]{55}$/);
console.log("Deployed", contract);
writeFileSync("deployment.local.json", JSON.stringify({
  contract, wasm: sha(wasm), deployer: signer.publicKey(), transactions
}, null, 2) + "\n");
