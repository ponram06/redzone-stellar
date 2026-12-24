# Hackathon requirements and rule audit

**Checked:** 24 December 2026 against the published [official rules](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/rules) and [hackathon details](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail). The platform countdown is the official deadline clock. Rules and dates can change; recheck DoraHacks before submission.

## Status at a glance

| Requirement | Status | Evidence or remaining action |
| --- | --- | --- |
| Public source repository | Met | [GitHub repository](https://github.com/ponram06/redzone-stellar) |
| Runs on Stellar testnet and has public contract/transaction references | Met in committed evidence | Deployed Soroban contract and payout/refund receipts in [README](README.md#see-the-bounty-settle) and `stellar/hybrid-escrow.json` |
| Clear setup and run instructions or live link | Met | Local install and arena launch in [README](README.md#how-to-run). No public live URL is deployed. |
| Public entry submitted on DoraHacks before deadline | **Not verified / still required** | Publish/save the BUIDL under the approved account and confirm the saved entry has the repo, summary and evidence links. |
| Only in-window implementation represented as new work | Documented boundary | [Baseline and commit history](HACKATHON.md#development-boundary-and-attribution). The inherited work is identified separately. |
| Eligibility for entrant and payee | User-confirmed, cannot independently verify | See Section 3 notes below. Preserve ability to satisfy winner identity and payment checks if selected. |
| Optional demo video | Optional, absent | A short real walkthrough could help judges verify the flow, but it is not a submission requirement. |
| Public production deployment | Optional for published requirement, absent | The documented localhost flow is the run path. A public HTTPS endpoint has not been deployed or validated. |

**Assessment:** The public demo homepage now explains the user flow, distinguishes Soroban settlement from the off-chain referee, and links to verified funding, payout and refund transactions. The repository contains the technical pieces named by the published Submission Requirements: public code, Stellar testnet operation evidenced by real transaction hashes and a contract ID, and clear setup instructions. The DoraHacks submission is not evidenced by this repository and remains a required external action. This checklist cannot certify entrant eligibility or guarantee a judging result.

## Published eligibility conditions

The official rules say entrants must meet these conditions both when entering and when a prize is paid. The user has stated they are eligible and approved a solo entry. A chat confirmation does not let this review independently validate legal status. The entrant must personally make sure they:

- Are at least 18 and the age of majority where they live.
- Are not a citizen, located in or ordinarily resident in the listed comprehensively sanctioned regions, and are not on applicable sanctions/restricted-party lists.
- May legally receive and hold cryptocurrency where they live.
- Are not an excluded SDF, hackathon-team or judge participant or a covered immediate family/household member.
- Do not violate another agreement by taking part.

If selected, the named solo payee may be asked for identity verification, sanctions screening, a controlled Stellar address and tax documents. The rules give a 14-day window after winner notice for the specified verification and payment steps. Do not put identity documents, seed phrases, private keys or private account data in this public repository.

## Rules and integrity review

| Rule area | Review result |
| --- | --- |
| Submission window | Rules state submissions run 14–29 December 2026 and close at the DoraHacks countdown. Finish the external submission before the displayed cutoff. Only work done in the stated period is scored. |
| Originality and permitted reuse | The report marks the QoreChain/RedZone baseline as inherited, identifies the separate Stellar implementation, and records AI assistance. The entrant remains responsible for verifying authorship, contributor attribution and licenses for every reused dependency, asset and service. |
| Secrets and harmful content | No secrets are intentionally documented. Recheck the final public diff and repository before submission. The app is labeled testnet-only, and the demo does not request seed phrases. |
| On-chain proof | Receipts point to testnet hashes and contract. Do not refresh or replace them with unrelated or borrowed transactions. Testnet may reset, so re-run the read-only checks shortly before judging if needed. |
| Fair judging | Use one DoraHacks entrant account, describe features and limitations plainly, and make no unverifiable claims. No hidden judging content or fake evidence is included in the docs. |
| Publicity and privacy | Rules treat submissions as public and grant the organizer a license to show and promote submitted materials. The demo lobby exposes wallet addresses, instructions and route traces, noted in README. |
| Conduct and legal compliance | Participant conduct and applicable rules remain the entrant's responsibility. |

## Scoring readiness

These are the published weights, not a predicted score. Judges can mark unsupported claims as not done.

| Category | Weight | Evidence / gap |
| --- | ---: | --- |
| Working product | 30 | Local arena and multiplayer walkthrough, Soroban testnet contract, payout/refund receipts and browser evidence. Gap: no public hosted URL; reviewers must run locally. |
| Innovation | 25 | Soroban escrow plus an ML-DSA-87-signed, context-bound payout verdict and wallet-authenticated player challenge flow. Keep claims scoped: robot simulation and referee are off-chain and the referee is trusted. |
| Market fit | 25 | Repeatable robot safety challenge and verifiable bounty settlement are documented. User validation, adoption or customer evidence is not included. |
| Code quality | 20 | TypeScript/Rust source, tests, reproducible setup and checked receipts. The system is a prototype, has in-memory state and has no independent audit. |

## Before pressing submit

1. Open the live [DoraHacks rules](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/rules) and [details](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail), and check the platform countdown.
2. Sign in with the approved entrant account and publish a solo project entry. Use the exact public repo link and include the testnet contract, payout/refund evidence and local run steps.
3. Describe RedZone as a Stellar testnet prototype. Disclose the inherited baseline and trust model. Do not claim public hosting, installed Freighter UI coverage, audit status or on-chain robot execution.
4. Preview the entry as a public judge would, confirm its links work, then save/submit before the deadline and retain the submission URL or confirmation.

The saved submission is not established by a clean Git commit or by this documentation. Verify it in DoraHacks itself.
