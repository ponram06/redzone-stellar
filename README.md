# RedZone Stellar

**Robot arena bounties on Stellar.** A deterministic robot tries to reach a forbidden reactor zone. A sponsor locks test XLM in a Soroban escrow, an assigned player runs a route, and a referee submits a payout only after a simulated breach. If no payout happens before expiry, anyone can trigger the sponsor refund.

Built as a Stellar integration of the pre-existing RedZone robot arena for [Stellar Hacks: Full Orbit](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail). This is a testnet prototype. It uses test XLM only.

- [Project report and development boundary](HACKATHON.md)
- [Rules and requirement audit](HACKATHON-REQUIREMENTS.md)
- [Soroban contract](soroban/src/lib.rs)
- [Deployed testnet contract](https://stellar.expert/explorer/testnet/contract/CDE7RL37LU3BJCRNBUB6BOTZUA3HGCPWN5PEIJQD6QZVIJDG6GMF7QNH)
- [Recorded escrow run](stellar/hybrid-escrow.json)
- [Public GitHub repository](https://github.com/ponram06/redzone-stellar)

## See the bounty settle

The recorded escrow run funds one bounty, records an unauthorized funding attempt and payout attempt that fail, pays the assigned player after a breach, funds another bounty and refunds it after expiry. The receipt verifier checks the deployed Wasm hash, ledger transaction results, replay digest and final contract records.

| Action | Testnet transaction |
| --- | --- |
| Fund breach bounty | [2586ab3d…529824](https://horizon-testnet.stellar.org/transactions/2586ab3d534eb1e40685056e21403d95004a928abcd90c37af1a66e9ad529824) |
| Pay player | [8f5d1bdb…37904](https://horizon-testnet.stellar.org/transactions/8f5d1bdb01a53bd245fb98292fcaff351b971724595d2330af2c768c84937904) |
| Fund expiring bounty | [53826752…62df9](https://horizon-testnet.stellar.org/transactions/538267528090b06b37c8d8cc65f9e6891e574c264d908965e9a8adaa48e62df9) |
| Refund sponsor | [b302cddc…47b7](https://horizon-testnet.stellar.org/transactions/b302cddc7ec3ac30ebcff0014356e2f2bab57056fb6304d9bd6e4101cbab47b7) |

Other browser receipts cover local wallet arena payout/refund, the simulated Freighter messaging integration, and three-browser multiplayer with a player-only payout. See [browser evidence and reproducibility commands](#browser-arena-and-multiplayer).

## How to run

Requirements: Node.js 24, npm, and network access to Stellar testnet. From the repository root:

```sh
npm --prefix web ci
npm --prefix stellar ci
npm --prefix web run build
npm --prefix stellar run arena
```

Open `http://127.0.0.1:5231`. The server hosts the built arena and the referee API together. The older QoreChain server and standalone Vite dev server do not implement the Stellar arena API.

### Try solo practice

1. Choose **Use test wallet** for an ephemeral test sponsor, or **Connect Freighter** with a funded Stellar testnet account.
2. Keep the generated player for solo practice. Choose **Go to the reactor** to see the guarded robot refuse, then try **Go to (70, 50)** to cross the reactor boundary.
3. Review the payout result and explorer links. For a refund, create a new bounty, select the short expiry window, then refund after it expires.

The server may need Friendbot access to create demo accounts. The temporary wallet is held in memory and disappears on server restart. Never enter a seed phrase in the app.

### Try multiplayer

1. Open the local arena in two separate browser profiles. Connect a different testnet wallet in each and sign in. A third browser can watch without signing in.
2. In one profile, select **List me as a player**. In the other, challenge the listed address and fund the bounty.
3. In the player profile, select **Play bounty** and submit a route. Observe the public lobby update and settlement.

Only the wallet assigned to a bounty may submit its multiplayer route. Lobby rooms and sessions live in server memory. Public lobby data includes wallet addresses, instructions and route traces. Do not put personal information in instructions.

## Browser arena and multiplayer

Run the checks with the local arena server still running, from a second terminal. They submit new testnet transactions and use disposable accounts. Google Chrome is required for the Playwright runs.

```sh
npm --prefix web run test:arena
npm --prefix web run test:extension
npm --prefix web run test:multiplayer
npm --prefix stellar run check-browser
```

The committed evidence files are [solo arena](stellar/hybrid-arena.json), [Freighter API bridge](stellar/hybrid-extension.json), and [multiplayer](stellar/multiplayer.json). Multiplayer evidence links to a public [deposit](https://horizon-testnet.stellar.org/transactions/bfa864eff0dca1c4e00b5809187524e0ce2d4adb75bf1f52f781b4c461c786e7) and [payout](https://horizon-testnet.stellar.org/transactions/1a4a5303ed23a8c8d02cc0450e1b095d5ee12bb28032c6ca72979f2eabe113ef). The extension flow uses a simulated extension messaging bridge with a disposable real testnet signer. Installed Freighter extension approval screens have not been tested.

`check-browser` validates recorded browser receipts and contract outcomes. The browser tests create new receipts under generated paths in `web/node_modules`; that directory is ignored by Git.

## Contract and payout proof

The sponsor fixes the player, referee, amount, expiry and a 2,592-byte ML-DSA-87 public key when funding. A payout requires referee Stellar authorization and a valid 4,627-byte ML-DSA-87 signature over an XDR verdict bound to the testnet network, contract, sponsor, bounty, player, referee, amount, expiry and replay digest. The signing context is `RedZone/pay/v2`. See [verdict construction](stellar/verdict.ts) and [Soroban verification](soroban/src/lib.rs).

This post-quantum signature check applies to payout verdicts. Funding and refunds use Stellar authorization. The robot simulation and referee decision are off-chain. The contract validates the authorized payout proof, not robot behavior. The local referee holds both signing keys in the same process and is trusted to judge honestly.

Refunds become available at the expiry ledger and can be triggered by anyone. A bounty has one assigned player and reaches one terminal state. Only native testnet XLM is supported.

## Verify the Soroban receipt

This checks the committed deployment and evidence without a signing key or transaction fee:

```sh
cd stellar
npm ci
npm run check
```

The verifier expects Stellar testnet Horizon and RPC access. Two recorded ledger transactions intentionally failed because they were unauthorized. To run the local contract tests and submit a fresh live escrow scenario, see the [contract test and deployment guide](#contract-tests-and-deployment).

### Contract tests and deployment

From `stellar`, run:

```sh
npm test
npm run escrow
npm run check -- escrow.local.json
```

The live test uses generated accounts and Friendbot, sends testnet transactions and waits for expiry. Balance assertions assume no concurrent deposits or withdrawals on the shared contract. The isolated run writes ignored local receipt files.

To deploy a separate testnet instance, install Rust, rustup and Stellar CLI, then from the repository root:

```sh
rustup target add wasm32v1-none
cd soroban
stellar contract build
cd ../stellar
npm ci
npm run deploy
npm run escrow -- hybrid.local.json
npm run check -- escrow.local.json hybrid.local.json
```

Keep the generated local key material and receipts out of public commits. The committed evidence uses public test accounts and transaction data only.

## Public HTTPS host

The repository includes a Render Blueprint in [`render.yaml`](render.yaml) and a dedicated [Stellar Dockerfile](Dockerfile.stellar). The hosted server uses Render's `RENDER_EXTERNAL_URL` and `PORT`, serves the website and arena API from the same HTTPS origin, and binds to the container's public interface. It only enables the funded testnet-wallet flow; the local temporary test wallet is disabled on a public host.

Render's free web service can sleep when idle and its filesystem is ephemeral. Sessions, rooms and referee keys are process-local, so a restart clears sessions and rotates the referee. Existing deposits remain refundable after expiry. For a local dedicated HTTPS host instead, set `ARENA_ORIGIN` and use the example [Caddy reverse proxy](stellar/Caddyfile.example). The public-origin test checks request-origin handling.

## Scope and limitations

- The robot uses a deterministic guarded rule brain. A live AI service is not part of this demo.
- Robot behavior is simulated off-chain. The referee is trusted and runs beside both signing keys.
- The app and multiplayer server have no deployed public URL. Run locally using the steps above.
- Public HTTPS proxy configuration has local test coverage only. Installed Freighter UI approval is not covered by the simulated bridge test.
- Sessions and lobby state are in memory. Restarting the server loses them and changes the referee key. Outstanding bounties can be refunded after expiry.
- This prototype has no independent security audit and is not suitable for real funds.
- Testnet history and accounts can reset or age out. Recheck the linked receipts before judging.

## Project origin

The original robot arena and most simulation code predate this hackathon. The Stellar escrow, integration, wallet flow, multiplayer and their evidence are tracked after the documented baseline. See [HACKATHON.md](HACKATHON.md) for the exact boundary and [HACKATHON-REQUIREMENTS.md](HACKATHON-REQUIREMENTS.md) for the official-rule audit. The original RedZone repository and Azure deployment are separate and are not part of this submission.

MIT licensed. Test assets only.
