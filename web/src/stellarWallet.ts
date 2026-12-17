import { Address, Contract, Keypair, Networks, StrKey, TransactionBuilder, nativeToScVal, rpc, scValToNative } from "@stellar/stellar-sdk";
import { getAddress, getNetwork, signMessage, isConnected, requestAccess, signTransaction } from "@stellar/freighter-api";
import deployment from "../../stellar/hybrid.json";

export const contract = deployment.contract;
const vault = new Contract(contract);
const server = new rpc.Server("https://soroban-testnet.stellar.org");
const networkPassphrase = Networks.TESTNET;
const addr = (s: string) => new Address(s).toScVal();
const u32 = (n: number) => nativeToScVal(n, { type: "u32" });
export type Wallet = { sponsor: string, local?: Keypair };
export type Round = { sponsor: string, player: string, referee: string, pqKey: string, id: number, expiry: number };

async function checkNetwork() {
  const net = await getNetwork();
  if (net.error || net.networkPassphrase !== networkPassphrase)
    throw Error("Switch the wallet to Stellar Testnet and try again.");
}

export async function connect(demo: boolean): Promise<Wallet> {
  if (demo) {
    const local = Keypair.random();
    return { sponsor: local.publicKey(), local };
  }
  if (!(await isConnected()).isConnected) throw Error("Install a Freighter-compatible wallet or use the test wallet.");
  const access = await requestAccess();
  if (access.error || !StrKey.isValidEd25519PublicKey(access.address)) throw Error("Wallet access declined.");
  await checkNetwork();
  await server.getAccount(access.address).catch(() => { throw Error("Fund this wallet on testnet before connecting."); });
  return { sponsor: access.address };
}

export const ledger = async () => (await server.getLatestLedger()).sequence;
export async function inspect(round: Round) {
  const tx = new TransactionBuilder(await server.getAccount(round.sponsor), {networkPassphrase, fee:"1000"})
    .addOperation(vault.call("get", addr(round.sponsor), u32(round.id))).setTimeout(60).build();
  const sim = await server.simulateTransaction(tx);
  if (!("result" in sim) || !sim.result) throw Error("Could not read the escrow.");
  const b = scValToNative(sim.result.retval);
  if (!b) return "Missing";
  if (toHex(b.pq_key) !== round.pqKey || b.player !== round.player || b.referee !== round.referee || b.amount !== 10000000n || b.expiry !== round.expiry)
    throw Error("Escrow terms do not match the arena.");
  return b.state[0] as string;
}

function toHex(key: Uint8Array) {
  return Array.from(key, n => n.toString(16).padStart(2, "0")).join("");
}

export async function transact(wallet: Wallet, r: Round, method: "fund" | "refund", onHash: (hash: string) => void) {
  if (wallet.sponsor !== r.sponsor) throw Error("Reconnect the original sponsor.");
  if (!StrKey.isValidEd25519PublicKey(r.player) || new Set([r.player, r.referee, r.sponsor]).size !== 3)
    throw Error("Enter a distinct, funded Stellar player address.");
  if (method === "fund") await server.getAccount(r.player);
  if (!/^[a-f0-9]{5184}$/.test(r.pqKey)) throw Error("Invalid ML-DSA-87 key");
  const publicKey = Uint8Array.from(r.pqKey.match(/../g)!, hex => parseInt(hex, 16));
  const terms = method === "fund" ? [addr(r.player), addr(r.referee), nativeToScVal(publicKey),
    nativeToScVal(10000000n, { type: "i128" }), u32(r.expiry)] : [];
  const tx = await server.prepareTransaction(new TransactionBuilder(await server.getAccount(r.sponsor),
    { networkPassphrase, fee: "1000" }).addOperation(vault.call(method, addr(r.sponsor), u32(r.id), ...terms))
    .setTimeout(120).build());
  let outbound: Parameters<typeof server.sendTransaction>[0] = tx;
  if (wallet.local) tx.sign(wallet.local);
  else {
    await checkNetwork();
    if ((await getAddress()).address !== r.sponsor) throw Error("Wallet account changed. Reconnect.");
    const response = await signTransaction(tx.toXdr(), { networkPassphrase, address: r.sponsor });
    if (response.error || !response.signedTxXdr) throw Error("Wallet did not sign.");
    const signed = TransactionBuilder.fromXDR(response.signedTxXdr, networkPassphrase);
    if (!signed.hash().every((v, i) => tx.hash()[i] === v) || !signed.signatures.length)
      throw Error("Wallet returned a different or unsigned transaction.");
    outbound = signed;
  }
  const sent = await server.sendTransaction(outbound);
  if (sent.status !== "PENDING") throw Error("Submission returned " + sent.status);
  onHash(sent.hash);
  const result = await server.pollTransaction(sent.hash, { attempts: 30, sleepStrategy: () => 1000 });
  if (result.status !== "SUCCESS") throw Error("Transaction " + result.status + ". Check the receipt before retrying.");
}

export async function signLogin(wallet: Wallet, message: string) {
  const prefix = "Sign in to RedZone on Stellar Testnet for 30 minutes.\nThis does not authorize payments.\n" +
    location.origin + "\n" + wallet.sponsor + "\n";
  if (!message.startsWith(prefix) || !/^Expires [0-9T:.Z-]+\nNonce [a-f0-9]{64}$/.test(message.slice(prefix.length)))
    throw Error("Invalid login challenge");
  if (wallet.local) {
    const input = new TextEncoder().encode("Stellar Signed Message:\n" + message);
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", input));
    return btoa(String.fromCharCode(...wallet.local.sign(digest)));
  }
  await checkNetwork();
  const signed = await signMessage(message, { address: wallet.sponsor, networkPassphrase });
  if (signed.error || !signed.signedMessage || signed.signerAddress !== wallet.sponsor)
    throw Error("Sign-in declined or wallet changed.");
  return typeof signed.signedMessage === "string" ? signed.signedMessage :
    btoa(String.fromCharCode(...signed.signedMessage));
}
