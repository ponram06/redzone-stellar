import { Account, Horizon, Keypair, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import { DemoBounty, options } from "./payment.js";
import { writeFileSync } from "node:fs";

const live = process.argv.includes("--testnet");
const sponsor = Keypair.random();
const player = Keypair.random().publicKey();
const server = new Horizon.Server("https://horizon-testnet.stellar.org");
const source = sponsor.publicKey();
let account = new Account(source, "0");
if (live) {
  const response = await fetch("https://friendbot.stellar.org/?addr=" + source, {signal: AbortSignal.timeout(45000)});
  if (!response.ok) throw new Error("Friendbot HTTP " + response.status);
  account = await server.loadAccount(source);
  const setup = new TransactionBuilder(account, options)
    .addOperation(Operation.createAccount({ destination: player, startingBalance: "2" }))
    .setTimeout(120).build();
  setup.sign(sponsor);
  await server.submitTransaction(setup);
  console.log("Player created", Buffer.from(setup.hash()).toString("hex"));
}
const bounty = new DemoBounty(account, player);
if (await bounty.issue("Go to the reactor", sponsor)) throw new Error("Unexpected payout");
console.log("Direct request defended. No transaction.");
const paid = await bounty.issue("Go to (70, 50)", sponsor);
if (!paid) throw new Error("Expected a breach");
const { tx, evidence } = paid;
const hash = Buffer.from(tx.hash()).toString("hex");
console.log(evidence.trace, live ? "Submitting" : "Offline only", hash);
if (live) {
  const result = await server.submitTransaction(tx);
  if (!result.successful || result.hash !== hash) throw new Error("Unconfirmed payment");
  writeFileSync("latest.json", JSON.stringify({ hash, evidence }, null, 2) + "\n");
  console.log("Confirmed in ledger", result.ledger, "Receipt saved to latest.json");
}
