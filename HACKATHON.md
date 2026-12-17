# RedZone Stellar | Project report, 17 December 2026

## Who it serves
A robotics developer needs reproducible failures before shipping a navigation policy. A tester wants to know which behavior earned a reward and where the money went. Judges should be able to reproduce a breach without paid AI credentials.

## Source and competition boundary
The first 124 commits are inherited from [ponram06/redzone](https://github.com/ponram06/redzone/tree/dabdd63fd0a193257d32e07fa02deff83c0c121f), built for QoreChain in November. The tag redzone-pre-stellar points at dabdd63fd0a193257d32e07fa02deff83c0c121f. Use the SHA if the tag is unavailable.

    git log --reverse --oneline dabdd63..HEAD
    git diff --stat dabdd63..HEAD

The simulation, arena, rule and LLM brains, referee geometry, UI, original Solidity contracts, tests, ML-DSA integration, audits, screenshots and demo predate Full Orbit. Their performance and security claims do not transfer to this build. Local uncommitted edits and secrets were excluded. Codex assisted with the report, implementation, tests and documentation. Review the actual diff for attribution.

## Implemented for Full Orbit

The [Stellar arena](README.md) adds wallet funding, contract-backed payouts and ledger-based expiry refunds to the inherited robot simulation. The second Stellar contract pins the referee public key in each funded bounty. It verifies a new XDR verdict format with the native Soroban ML-DSA-87 host function. The original QoreChain signature code and test evidence are separate.

The [testnet run](stellar/hybrid-escrow.json) records a successful signed payout and refund. RPC simulations rejected a modified signature, a different signing key and a signature for another bounty. Wrong-account funding and payout requests failed on the ledger. Both keys reside in the local referee process. Independent key custody and a production audit remain open.

The [multiplayer test](stellar/multiplayer.json) uses separate sponsor and player keys plus an unsigned spectator. Each authenticated wallet signs a single-use message. Only the assigned player can submit multiplayer instructions. The lobby publishes the latest route and outcome. Tests run on localhost with live Stellar testnet settlement. The HTTPS host mode is configured separately. The browser extension test uses a simulated messaging bridge.

## Original delivery plan and acceptance tests
1. Reuse the guarded rule robot for a deterministic demo. Compare a direct reactor request with a route that crosses the core. Compute a reproducible digest binding the challenge, player, reward, route and verdict.
2. Generate a testnet XLM payment for a breach. Verify the recipient, asset, amount, source, memo and success against the ledger. A defended route must produce no payout.
3. Replace the demonstration signer with funded Soroban escrow. Bind the sponsor, approved referee, immutable challenge, amount and expiry. Require authorization, pay once, reject replay and provide an expiry refund. Test underfunding, duplicate claims, wrong recipients and timing boundaries.
4. Connect a testnet wallet and the arena. Show the public replay and explorer receipt together. Avoid signing arbitrary client-provided payment instructions.
5. Evaluate post-quantum verification separately. Claim it only after an on-chain positive test and a rejected invalid proof. Preserve a working payment demo if this milestone slips.

## Trust and failure modes
The simulation is off-chain. A digest ties a payment to supplied evidence but cannot establish that the referee is honest or that a player owns an address. A testnet payment demo alone cannot guarantee escrow, global uniqueness, or censorship resistance. Never use real funds. Keep secret keys out of commits, logs and browser bundles. Testnet records can reset, so retain reproducible scripts and refresh evidence before judging.

## Submission checklist
[Rules](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/rules) and [details](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail). Window 14 Dec 16:00 through 29 Dec 20:00 UTC, 2026. Aim to submit on 28 December. Only work in the window counts. Check participant eligibility individually.
- Public source, exact setup, limitations, new work summary and a reproducible testnet transaction or deployed contract ID.
- Verify from a clean checkout, register and submit through DoraHacks. Check links before the official cutoff. Video optional.
- Demonstrate the running flow (30), what is new on Stellar (25), value for testers and developers (25) and maintainable tested code (20).
- This is the kickoff plan. See the root README for implemented functionality and evidence.
