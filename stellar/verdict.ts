import { ml_dsa87 } from "@noble/post-quantum/ml-dsa.js";
import { nativeToScVal } from "@stellar/stellar-sdk";
import { createHash } from "node:crypto";
import { addr, amount, bytes, networkPassphrase, u32 } from "./chain.js";

export const keys = () => ml_dsa87.keygen();
const options = { context: Buffer.from("RedZone/pay/v2") };
const network = createHash("sha256").update(networkPassphrase).digest();

export type Verdict = {
  contract: string; sponsor: string; id: number; player: string; referee: string;
  value: bigint; expiry: number; proof: Uint8Array;
};

// Match the contract's tuple encoded as an XDR ScVal vector.
function message(v: Verdict) {
  return nativeToScVal([bytes(network), addr(v.contract), addr(v.sponsor), u32(v.id),
    addr(v.player), addr(v.referee), amount(v.value), u32(v.expiry), bytes(v.proof)]).toXdr();
}
export const sign = (v: Verdict, secret: Uint8Array) => ml_dsa87.sign(message(v), secret, options);
export const verify = (v: Verdict, signature: Uint8Array, publicKey: Uint8Array) =>
  ml_dsa87.verify(signature, message(v), publicKey, options);
