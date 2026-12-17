import { randomBytes, createHash } from "node:crypto";
import { Keypair, StrKey } from "@stellar/stellar-sdk";

export class AccessError extends Error {
  constructor(message: string, readonly status = 401) { super(message); }
}

const token = () => randomBytes(32).toString("hex");
type Entry = { address: string; until: number };
export const messageHash = (message: string) =>
  createHash("sha256").update("Stellar Signed Message:\n").update(message).digest();

export class Sessions {
  private challenges = new Map<string, Entry & {message: string}>();
  private sessions = new Map<string, Entry>();
  constructor(private origin: string, private clock = Date.now) {}

  issue(address: string) {
    if (typeof address !== "string" || !StrKey.isValidEd25519PublicKey(address))
      throw new AccessError("Invalid Stellar address", 400);
    const now = this.clock();
    for (const map of [this.challenges, this.sessions]) {
      for (const [id, item] of map) if (item.until <= now) map.delete(id);
      if (map.size >= 2000) throw new AccessError("Arena is busy", 429);
    }
    const nonce = token(), until = now + 120000;
    const message = [
      "Sign in to RedZone on Stellar Testnet for 30 minutes.",
      "This does not authorize payments.", this.origin, address,
      "Expires " + new Date(until).toISOString(), "Nonce " + nonce
    ].join("\n");
    this.challenges.set(nonce, { message, address, until });
    return { nonce, message };
  }

  login(nonce: string, signature: string) {
    const item = this.challenges.get(nonce);
    this.challenges.delete(nonce);
    if (!item || item.until <= this.clock() || typeof signature !== "string" ||
        !/^[A-Za-z0-9+/]{86}==$/.test(signature) ||
        !Keypair.fromPublicKey(item.address).verify(messageHash(item.message), Buffer.from(signature, "base64")))
      throw new AccessError("Invalid or expired sign-in. Connect again.");
    const id = token();
    this.sessions.set(id, { address: item.address, until: this.clock() + 1800000 });
    return id;
  }

  account(id: string) {
    const entry = this.sessions.get(id);
    if (!entry || entry.until <= this.clock()) throw new AccessError("Sign in again to continue.");
    return entry.address;
  }
  logout(id: string) { this.sessions.delete(id); }
}
