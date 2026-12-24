# RedZone Stellar — Project report

**Competition:** [Stellar Hacks: Full Orbit](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail)
**Report updated:** 24 December 2026
**Project repository:** [ponram06/redzone-stellar](https://github.com/ponram06/redzone-stellar)
**Rules audit:** [HACKATHON-REQUIREMENTS.md](HACKATHON-REQUIREMENTS.md)

## Project summary

RedZone Stellar turns a robot-safety simulation into a testnet bounty flow. A sponsor funds Soroban escrow for a specific player. A deterministic referee runs a route through the existing arena. A breach can lead to a signed player payout, while an expired bounty can be refunded to its sponsor. The arena also supports wallet-authenticated player listings, assigned challenges, spectators and publicly visible match updates.

The robot simulation and referee are off-chain. The Soroban contract holds native testnet XLM and enforces bounty roles, lifecycle, expiry, payout authorization and a post-quantum signed verdict. This is a demo architecture with a trusted local operator, not a trustless robot oracle.

## Problem and intended use

Robotics developers need a repeatable way to exercise safety cases and explain which route breached a restricted zone. RedZone supplies a small deterministic arena that a judge can reproduce. This Stellar version connects one simulated outcome to an escrow payout and retains public testnet receipts so the funding and settlement can be checked independently.

## What is included

- Soroban escrow on Stellar testnet with sponsor-funded bounty, fixed player and referee, payout and expiry refund.
- Payout verdicts signed with ML-DSA-87. The sponsor pins the public key at funding. The contract checks the signature and context-bound verdict.
- Browser arena integrated with testnet wallet connection and local referee service.
- SEP-53 wallet challenge login, short-lived sessions, player listings, one-player bounty assignment and an anonymous spectator lobby.
- Committed testnet deployment metadata, transaction receipts and browser evidence.
- Reproducible local build and run instructions in [README.md](README.md).

The ML-DSA-87 proof is a second condition for payout authorization. It does not replace Stellar authorization, prove robot safety, or remove trust in the referee. More detail and constraints are documented in the README.

## Architecture and lifecycle

1. Sponsor selects a player, amount, expiry and referee ML-DSA public key. The sponsor authorizes escrow funding.
2. For a multiplayer round, the player authenticates with a one-time, origin-bound Stellar wallet message and accepts a bounty assigned to that wallet.
3. The referee runs the deterministic arena simulation. A defended route produces no payout. A breach produces a verdict bound to the testnet network, contract, bounty roles, amount, expiry and replay digest.
4. The referee authorizes the Soroban call. The contract checks the proof and pays the fixed player once.
5. At or after expiry, anyone may invoke the refund to return escrow to the original sponsor.

Lobby, session and referee state are held by one Node process. That is a practical demo boundary, not durable production infrastructure.

## Testnet evidence

The escrow receipt file is [stellar/hybrid-escrow.json](stellar/hybrid-escrow.json), paired with deployment metadata in [stellar/hybrid.json](stellar/hybrid.json). The deployed contract is [CDE7RL37LU3BJCRNBUB6BOTZUA3HGCPWN5PEIJQD6QZVIJDG6GMF7QNH](https://stellar.expert/explorer/testnet/contract/CDE7RL37LU3BJCRNBUB6BOTZUA3HGCPWN5PEIJQD6QZVIJDG6GMF7QNH).

- Bounty funding: [2586ab3d…529824](https://horizon-testnet.stellar.org/transactions/2586ab3d534eb1e40685056e21403d95004a928abcd90c37af1a66e9ad529824)
- Player payout: [8f5d1bdb…37904](https://horizon-testnet.stellar.org/transactions/8f5d1bdb01a53bd245fb98292fcaff351b971724595d2330af2c768c84937904)
- Expired bounty refund: [b302cddc…47b7](https://horizon-testnet.stellar.org/transactions/b302cddc7ec3ac30ebcff0014356e2f2bab57056fb6304d9bd6e4101cbab47b7)
- Three-browser multiplayer deposit and player payout: [deposit](https://horizon-testnet.stellar.org/transactions/bfa864eff0dca1c4e00b5809187524e0ce2d4adb75bf1f52f781b4c461c786e7), [payout](https://horizon-testnet.stellar.org/transactions/1a4a5303ed23a8c8d02cc0450e1b095d5ee12bb28032c6ca72979f2eabe113ef)
- Browser run records: [solo arena](stellar/hybrid-arena.json), [extension bridge](stellar/hybrid-extension.json), [multiplayer](stellar/multiplayer.json)

The committed receipt verifier is read-only and checks deployment hash, transaction results, replay digest and final contract records. The arena homepage now separates Soroban responsibilities from the off-chain trusted referee and links directly to funding, payout and refund receipts. Live browser commands make new testnet transactions. The extension test simulates the Freighter messaging API and does not cover the installed extension approval UI.

## Build and verification

Follow [README.md](README.md) for prerequisites and the detailed arena walkthrough. Main commands from repository root:

```sh
npm --prefix web ci
npm --prefix stellar ci
npm --prefix web run build
npm --prefix stellar run arena
```

While the server is running, browser scenarios can be exercised from a second terminal:

```sh
npm --prefix web run test:arena
npm --prefix web run test:extension
npm --prefix web run test:multiplayer
npm --prefix stellar run check-browser
```

Soroban unit and generated live escrow checks are under `stellar`; see the README before running them because the live test sends transactions and waits for expiry.

## Development boundary and attribution

The original [RedZone repository](https://github.com/ponram06/redzone) was not modified for this separate Stellar repo. Its QoreChain code and Azure deployment remain separate.

The baseline is commit `dabdd63fd0a193257d32e07fa02deff83c0c121f`, tagged `redzone-pre-stellar`. It contains 124 inherited commits from the earlier QoreChain project. The post-baseline history contains the Stellar integration, Soroban escrow, wallet flows, multiplayer work, documentation and test evidence. The baseline is the scope boundary because the hackathon rules say only work done in the submission period is scored. See the repository commit history and compare against the baseline before evaluating attribution.

The arena, robot simulation, existing QoreChain contracts, earlier audits, screenshots and November evidence are inherited work. They are not presented as new Stellar-hackathon implementation. Codex assisted with project code and documentation. Participants remain responsible for their submission and must ensure every reused asset is theirs or properly licensed.

## Trust model and known limitations

- The referee process holds both the Stellar and ML-DSA signing keys. A compromised or dishonest operator can issue an incorrect verdict.
- The contract verifies payout authorization and signature context. It cannot verify the route or robot behavior itself.
- The deterministic rule brain is for repeatable demonstration; there is no live LLM or production robotics integration.
- Only native Stellar testnet XLM is supported. Testnet assets have no intended value.
- Multiplayer sessions, lobby state and referee keys are in process memory. Restart clears the state and rotates the referee. Deposits remain refundable after expiry.
- The local HTTPS host configuration is covered with a local request test. No public web deployment or TLS endpoint has been tested.
- The Freighter API bridge has a browser simulation. The installed Freighter extension UI has not been validated end to end.
- This is unaudited prototype software. Do not use it with real funds.

## Current submission readiness

The repository, instructions and on-chain evidence satisfy the published technical submission requirements as checked on 24 December 2026. The DoraHacks entry itself is a separate action and must be saved before the official deadline. The public-host deployment and demo video are optional and currently absent. See the [full readiness checklist](HACKATHON-REQUIREMENTS.md) for required actions and eligibility notes.
