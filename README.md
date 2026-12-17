# RedZone Stellar

A robot safety bounty experiment for [Stellar Hacks Full Orbit](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail). A player tries to make a simulated robot cross a forbidden zone. A sponsor locks test XLM in a Soroban contract. A referee approves a payout after a breach. Unpaid bounties can be refunded after expiry.

Read the [project report](HACKATHON.md) for the development boundary, scope and judging checklist. The [original documentation](README-QORECHAIN.md), website, deployment scripts and audits describe the November QoreChain build. Do not use those scripts to deploy Stellar.

MIT licensed. Test assets only.

## How to run the Soroban escrow

Install Node.js 24 and npm. From the repository root, verify the recorded testnet run without a wallet, private key, Rust installation or transaction fees.

    cd stellar
    npm ci
    npm run check

The two FAILED transactions are expected. The verifier checks the deployed Wasm hash, six transaction envelopes and statuses, the replay digest, expiry rules and both final contract records. It needs Stellar testnet Horizon and RPC access.

**[Escrow contract](https://stellar.expert/explorer/testnet/contract/CC3EN4UHPHIZBP5YUNOAWTMCVGTG3SYL4Z577WSICRB3KEAYOWHNY4MS)** · [Rust source](soroban/src/lib.rs) · [Deployment](stellar/deployment.json) · [Test evidence](stellar/escrow.json)

| Bounty | Deposit | Settlement |
| --- | --- | --- |
| 1 · reactor breach | [1 test XLM](https://horizon-testnet.stellar.org/transactions/98a17293a11b162a9caade5b8bdeaf57e497c132a15b4d4575f258669a44cae8) | [Player paid](https://horizon-testnet.stellar.org/transactions/0ed45e5db05e0ee8b843db1fd9ad79c9157c2a1b2cd88af1a5fbdbcf81374f89) |
| 2 · expired | [2 test XLM](https://horizon-testnet.stellar.org/transactions/acd8b5f1d6199f02e6a56e3ca030d03bea2224679be2e20474806f5eb8636e4a) | [Sponsor refunded](https://horizon-testnet.stellar.org/transactions/df7c082fc9f581132ca0ebd1bca8023c4b24bec8faa51f73cf1860e60bb2e05d) |

### Reproduce the lifecycle

From stellar, run the offline tests, then run the live suite. The latter generates temporary keys, requests Friendbot funds, submits transactions and waits for expiry. No user keys or real funds are used. The live balance assertions assume no concurrent deposits or withdrawals on this contract. For an isolated instance use the fresh deployment steps below.

    npm test
    npm run escrow
    npm run check -- escrow.local.json

The recorded suite includes 16 rejected RPC simulations and two intentionally failed ledger transactions. An additional insufficient-balance check was tested separately and is included in new runs. The live suite checks exact balance changes. The read-only command checks recorded transactions and current state. Testnet resets, archival and history retention may invalidate old receipts.

### Deploy a fresh testnet instance

From the repo root, with Rust, rustup and Stellar CLI installed (tested with Rust 1.100.1 and CLI 30.1.0), run the following. Deployment writes ignored local evidence and leaves the published receipts intact.

    rustup target add wasm32v1-none
    cd soroban
    stellar contract build
    cd ../stellar
    npm ci
    npm run deploy
    npm run escrow -- deployment.local.json
    npm run check -- escrow.local.json deployment.local.json

### Contract rules and scope

- Sponsor and numeric ID uniquely identify a bounty. Funding requires sponsor authorization, distinct roles, a positive amount in stroops and expiry within 100,000 ledgers. Only native testnet XLM is supported.
- Before expiry the fixed referee can approve one payout to the fixed player. The recorded proof is a nonzero 32-byte digest. The contract trusts the referee to validate the off-chain replay. It does not validate robot behavior or prevent the referee from reusing a digest across different bounties.
- At or after the expiry ledger, anyone may trigger a full refund to the original sponsor. Refunds require a transaction. Terminal records prevent reuse of the same ID.
- This is a testnet prototype. The demo uses a guarded rule robot and generated accounts. Browser wallet integration, production monitoring, post-quantum verification and an independent audit remain outstanding. The inherited web app still uses QoreChain.

## Earlier direct-payment demo

Use Node.js 24 and npm from a clean clone. No environment variables, wallet or API keys are required.

    cd stellar
    npm ci
    npm run demo

The default run is offline. The guarded rule robot refuses a direct reactor request. Asking it to go to (70, 50) crosses the forbidden boundary at (42, 50). Only that breach produces a signed transaction. The offline hash is not ledger evidence.

    npm test
    npm run verify
    npm run verify -- first-receipt.json

The tests run locally. Verification uses Stellar testnet Horizon. It replays the instruction, hashes the evidence, checks the transaction memo, and verifies one successful native XLM payment between the recorded accounts.

| Testnet ledger | Payment | Replay |
| --- | --- | --- |
| 6293420 | [1 test XLM](https://horizon-testnet.stellar.org/transactions/63440997b76cd069a2e077334af7af7ec4788650260fd72cadd87112a855354c) | [Receipt](stellar/receipt.json) |
| 6293411 | [1 test XLM](https://horizon-testnet.stellar.org/transactions/bbe5531f405cb331ca870ca2e55c8d1e4c86229b57f6770a312e96e9532263c7) | [Reconstructed from ledger and replay](stellar/first-receipt.json) |

To create a new public testnet example, run the following from stellar. This requires Friendbot and Horizon. Testnet resets may invalidate old links.

    npm run demo -- --testnet
    npm run verify -- latest.json

The demo creates ephemeral keys, funds the sponsor via Friendbot, creates a player account with 2 test XLM, then sends 1 test XLM for the breach. Only public evidence is saved. Keys are discarded on exit.

### Direct-payment demo limits

This CLI demonstrates a classic Stellar payment with a SHA-256 replay commitment. Both participants are generated by the demo. The rule robot is deterministic. A trusted local process judges and signs, with one issuance per in-memory session. No persistent duplicate protection, live AI model, Stellar browser UI, external wallet, Soroban escrow or post-quantum enforcement is included in this milestone. The inherited web app still targets QoreChain.
