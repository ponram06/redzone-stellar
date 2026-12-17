import { Account, Asset, BASE_FEE, Keypair, Memo, Networks, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import { replay } from "./replay.js";

export const options = { fee: BASE_FEE, networkPassphrase: Networks.TESTNET };

// A single demo session owns one fixed challenge. Never retry an ambiguous
// submission with a fresh sequence number. Look up the original hash first.
export class DemoBounty {
  #issued = false;
  constructor(private account: Account, private player: string) {}

  async issue(instruction: string, signer: Keypair) {
    const sponsor = this.account.accountId();
    if (signer.publicKey() !== sponsor || !signer.canSign()) throw new Error("Sponsor signature required");
    const { evidence, digest } = await replay(sponsor, this.player, instruction);
    if (!evidence.trace.breached) return null;
    if (this.#issued) throw new Error("Already issued");
    const tx = new TransactionBuilder(this.account, options)
      .addMemo(Memo.hash(digest))
      .addOperation(Operation.payment({
        destination: this.player, asset: Asset.native(), amount: evidence.amount,
      }))
      .setTimeout(120).build();
    tx.sign(signer);
    this.#issued = true;
    return { evidence, tx };
  }
}
