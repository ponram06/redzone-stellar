import { Address, Asset, Contract, Keypair, Networks, Operation, TransactionBuilder,
  nativeToScVal, rpc, scValToNative } from "@stellar/stellar-sdk";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";

export const server = new rpc.Server("https://soroban-testnet.stellar.org");
export const networkPassphrase = Networks.TESTNET;
export const sha = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
export const addr = (key: string) => new Address(key).toScVal();
export const u32 = (n: number) => nativeToScVal(n, { type: "u32" });
export const amount = (n: bigint) => nativeToScVal(n, { type: "i128" });
export const bytes = (b: Uint8Array) => nativeToScVal(Buffer.from(b));
export const xlm = new Contract(Asset.native().contractId(networkPassphrase));
export type Op = ReturnType<Contract["call"]>;
export type TxRecord = { hash: string, ledger: number, status: string };
export const transactions: Record<string, TxRecord> = {};

export async function freshSponsor() {
  assert.equal((await server.getNetwork()).passphrase, networkPassphrase);
  const signer = Keypair.random();
  const r = await fetch("https://friendbot.stellar.org/?addr=" + signer.publicKey(),
    { signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw Error("Friendbot HTTP " + r.status);
  for (let i = 0; i < 15; i++) {
    try { await server.getAccount(signer.publicKey()); return signer; }
    catch { await sleep(1000); }
  }
  throw Error("Sponsor has not reached the RPC yet");
}

async function build(source: string, ops: Op[]) {
  const tx = new TransactionBuilder(await server.getAccount(source),
    { networkPassphrase, fee: "1000" });
  ops.forEach(op => tx.addOperation(op));
  return tx.setTimeout(180).build();
}

export async function simulate(source: string, op: Op) {
  return server.simulateTransaction(await build(source, [op]));
}

export async function read(source: string, op: Op) {
  const sim = await simulate(source, op);
  if ("error" in sim) throw Error(sim.error);
  assert.ok(sim.result);
  return scValToNative(sim.result.retval);
}

export async function submit(label: string, signer: Keypair, op: Op | Op[], expectFailure = false) {
  const raw = await build(signer.publicKey(), Array.isArray(op) ? op : [op]);
  const tx = Array.isArray(op) ? raw : await server.prepareTransaction(raw);
  tx.sign(signer);
  const sent = await server.sendTransaction(tx);
  assert.equal(sent.status, "PENDING", label + " submission " + sent.status);
  console.log(label, sent.hash);
  const result = await server.pollTransaction(sent.hash, { attempts: 30, sleepStrategy: () => 1000 });
  if (result.status === "NOT_FOUND") throw Error("Unconfirmed " + sent.hash);
  transactions[label] = { hash: sent.hash, ledger: result.ledger, status: result.status };
  assert.equal(result.status, expectFailure ? "FAILED" : "SUCCESS", label);
  if (result.status === "SUCCESS" && result.returnValue) return scValToNative(result.returnValue);
}
