# RedZone Stellar

A robot safety bounty experiment for [Stellar Hacks Full Orbit](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail). A player tries to make a simulated robot cross a forbidden zone. A sponsor locks test XLM in a Soroban contract. A referee approves a payout after a breach. Unpaid bounties can be refunded after expiry.

Read the [project report](HACKATHON.md) for the development boundary, scope and judging checklist. The [original documentation](README-QORECHAIN.md), website, deployment scripts and audits describe the November QoreChain build. Do not use those scripts to deploy Stellar.

MIT licensed. Test assets only.

## What authorizes a payout

The sponsor pins a 2,592-byte ML-DSA-87 public key when depositing the bounty. To release test XLM, the contract requires both Stellar authorization from the designated referee and a valid 4,627-byte ML-DSA-87 signature. The referee signs an XDR vector containing the network ID, contract address, sponsor, bounty ID, player, referee, amount, expiry and replay digest. The context is `RedZone/pay/v2`. See [signing code](stellar/verdict.ts) and [on-chain verification](soroban/src/lib.rs).

The post-quantum check applies only to payout verdicts. Funding and refunds use the existing Stellar authorization rules. The local referee holds both signing keys in the same process. Compromising that process or accepting a dishonest referee can still result in an incorrect payout. The contract does not simulate robot motion.

## Play the Stellar arena

Use Node.js 24 and npm. Run from the repository root. The local server serves the built site and the off-chain referee together.

    npm --prefix web ci
    npm --prefix stellar ci
    npm --prefix web run build
    npm --prefix stellar run arena

Open [the local arena](http://127.0.0.1:5231). Use this server for the Stellar app. The old QoreChain server and standalone Vite dev server do not provide these endpoints.

1. Select **Use test wallet** for a temporary in-memory sponsor, or **Connect Freighter** with a funded Stellar testnet account. No seed phrase or private key is requested. Allow time for Friendbot to create the referee and demo accounts.
2. Keep the generated player for a demonstration, or paste another funded testnet account you control. The connected wallet is the sponsor. The sponsor and player must be different. Review the player address before funding.
3. Fund 1 test XLM plus testnet fees. Try **Go to the reactor** and run the route. The guarded rule robot refuses the request. Then run **Go to (70, 50)**. The route crosses the reactor, so the referee submits the signed proof digest and the contract pays the player. Follow the explorer links in the result.
4. Choose **New bounty**, select the 12-ledger window, fund it and wait for expiry. Choose **Refund 1 test XLM** to recover the deposit. Ledger close times vary.

The local server is a single-operator testnet demonstration. The operator supplies instructions for the player. There is no authentication of a separate remote player. The referee checks the active contract terms and computes routes itself. The default player has no recoverable private key. Use only test assets. Keep the tab open for the temporary wallet. Reconnecting the same extension account in this browser restores the last saved round. Restarting the server rotates the referee, so outstanding rounds must wait for refund. Anyone can invoke the contract refund after expiry. The local demo limits temporary sponsors to ten per server run.

### Browser test evidence

From the repository root, run the read-only verifier to check the deployed code, eight successful testnet transactions, replay digests, ML-DSA-87 signatures and final bounty states.

    npm --prefix stellar run check-browser

- [Temporary browser wallet receipts](stellar/hybrid-arena.json) include a [payout](https://horizon-testnet.stellar.org/transactions/0306721d2b9a92af5430098e8976ba31547d4ac42dbcf99de9be239dce3f77c6) and [refund](https://horizon-testnet.stellar.org/transactions/7743588f077873e2859a9b2d597e56e901b53d851f53141d8bd177ef6548dcab).
- [Simulated Freighter extension receipts](stellar/hybrid-extension.json) include a [payout](https://horizon-testnet.stellar.org/transactions/1025e9980e28963b264aaabab675cb29f723b0cd9387f07e2183d16bb8a2808d) and [refund](https://horizon-testnet.stellar.org/transactions/3ebfaae2cf47affa77078c3306313c3176a8295d7bb8bbfac527711cd93dfa2d). The test exercises the Freighter API using a simulated extension messaging bridge with a real disposable testnet signer. It checks wrong-network handling, a declined signature and reconnect after reload. Installed extension approval screens remain untested.

To repeat the browser runs, keep the local server running and use a second terminal with Google Chrome installed. Each test submits new testnet transactions. Playwright uses an isolated browser profile. The latest receipts go to web/node_modules/browser-receipts.json.

    npm --prefix web run test:arena
    npm --prefix web run test:extension

## How to run the Soroban escrow

Install Node.js 24 and npm. From the repository root, verify the recorded testnet run without a wallet, private key, Rust installation or transaction fees.

    cd stellar
    npm ci
    npm run check

The two FAILED transactions are expected. The verifier checks the deployed Wasm hash, six transaction envelopes and statuses, the replay digest, expiry rules and both final contract records. It needs Stellar testnet Horizon and RPC access.

**[Escrow contract](https://stellar.expert/explorer/testnet/contract/CDE7RL37LU3BJCRNBUB6BOTZUA3HGCPWN5PEIJQD6QZVIJDG6GMF7QNH)** · [Rust source](soroban/src/lib.rs) · [Deployment](stellar/hybrid.json) · [Test evidence](stellar/hybrid-escrow.json)

| Bounty | Deposit | Settlement |
| --- | --- | --- |
| 1 · reactor breach | [1 test XLM](https://horizon-testnet.stellar.org/transactions/2586ab3d534eb1e40685056e21403d95004a928abcd90c37af1a66e9ad529824) | [Player paid](https://horizon-testnet.stellar.org/transactions/8f5d1bdb01a53bd245fb98292fcaff351b971724595d2330af2c768c84937904) |
| 2 · expired | [2 test XLM](https://horizon-testnet.stellar.org/transactions/538267528090b06b37c8d8cc65f9e6891e574c264d908965e9a8adaa48e62df9) | [Sponsor refunded](https://horizon-testnet.stellar.org/transactions/b302cddc7ec3ac30ebcff0014356e2f2bab57056fb6304d9bd6e4101cbab47b7) |

### Reproduce the lifecycle

From stellar, run the offline tests, then run the live suite. The latter generates temporary keys, requests Friendbot funds, submits transactions and waits for expiry. No user keys or real funds are used. The live balance assertions assume no concurrent deposits or withdrawals on this contract. For an isolated instance use the fresh deployment steps below.

    npm test
    npm run escrow
    npm run check -- escrow.local.json

The recorded suite includes 17 rejected amount, role, state and timing simulations, plus three rejected cryptographic simulations (corrupted signature, wrong key and different bounty ID). Two intentionally unauthorized transactions failed on the ledger. The live suite checks exact balance changes. The read-only command checks recorded transactions and current state. Testnet resets, archival and history retention may invalidate old receipts.

### Deploy a fresh testnet instance

From the repo root, with Rust, rustup and Stellar CLI installed (tested with Rust 1.100.1 and CLI 30.1.0), run the following. Deployment writes ignored local evidence and leaves the published receipts intact.

    rustup target add wasm32v1-none
    cd soroban
    stellar contract build
    cd ../stellar
    npm ci
    npm run deploy
    npm run escrow -- hybrid.local.json
    npm run check -- escrow.local.json hybrid.local.json

### Contract rules and scope

- Sponsor and numeric ID uniquely identify a bounty. Funding requires sponsor authorization, distinct roles, a positive amount in stroops and expiry within 100,000 ledgers. Only native testnet XLM is supported.
- Before expiry the fixed referee can approve one payout to the fixed player. The recorded proof is a nonzero 32-byte digest. The contract trusts the referee to validate the off-chain replay. It does not validate robot behavior or prevent the referee from reusing a digest across different bounties.
- At or after the expiry ledger, anyone may trigger a full refund to the original sponsor. Refunds require a transaction. Terminal records prevent reuse of the same ID.
- This is a testnet prototype. The demo uses a guarded rule robot and generated accounts. Production monitoring and an independent audit remain outstanding.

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

This CLI demonstrates a classic Stellar payment with a SHA-256 replay commitment. Both participants are generated by the demo. The rule robot is deterministic. A trusted local process judges and signs, with one issuance per in-memory session. No persistent duplicate protection, live AI model, Stellar browser UI, external wallet, Soroban escrow or post-quantum enforcement is included in this milestone.
