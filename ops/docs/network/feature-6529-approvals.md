# 6529 Approvals

A Safe can record a test approval on Sepolia. As of 29 December 2026, the [6529 Network](https://gateway.6529.io/v1/approvals?height=127815) does not accept approval proofs. The [deployment guide](https://github.com/6529-Collections/6529-approvals/blob/main/docs/deployments.md) lists the test contracts. Neither runs on Ethereum mainnet.

## Location in the site

Find `6529 Approvals` under `Network & Reputation` in the About menu or the sidebar. You can also open `/network/approvals` directly. The page connects to no wallet and sends no transaction.

## How an approval travels

The [study guide](https://github.com/6529-Collections/6529-approvals/blob/main/STUDY.md#how-a-safe-uses-it) describes the planned flow. On a narrow screen the steps stack vertically. The last two carry the label `Not live yet`.

1. Enough owners sign to meet the Safe’s threshold.
2. The Safe calls the 6529 Approvals contract on Ethereum. Each call covers one action on one 6529 network. One Ethereum transaction can contain several calls.
3. After Ethereum finalizes the approval, someone with an eligible key wallet submits proof to the 6529 Network and pays the network fee. The proof covers the stored approval and shows that the wallet had code before the approval.
4. The 6529 Network checks the proof and the action. The proof counts as the Safe’s signature. The action must still meet the network’s rules.

## Page sections

- `Why it is needed` explains why a Safe needs another way to sign. Its owners hold keys. The Safe itself has no private key.
- `Planned uses for a Safe` describes the first proposal and the wider scope of rule version 19. The [original five actions](https://github.com/6529-Collections/6529-validator/blob/9e8e0f7258955d3236a4571ea42eff8f390437f7/crates/chain-tx/src/approvals.rs#L123-L132) were to transfer a balance, claim a pending transfer, leave an identity, revoke a delegation the Safe made or renounce one it received. [Rule version 19](https://github.com/6529-Collections/6529-validator/blob/9e8e0f7258955d3236a4571ea42eff8f390437f7/crates/chain-tx/src/wallet_delegates.rs#L1-L28) also covers naming a delegate to act for the Safe. The contract can record approvals for validator keys and votes, but the [validator checks transaction proofs only](https://github.com/6529-Collections/6529-validator/blob/9e8e0f7258955d3236a4571ea42eff8f390437f7/crates/chain-tx/src/approvals.rs#L515-L523).
- `What the contract can and cannot do` explains the effect of an approval. The contract cannot move funds on Ethereum or access your tokens. An approval can authorize a transfer on the 6529 Network. Check who controls each wallet in your identity. If a contract forwards calls for anyone, anyone can approve in its name and act for that identity. The [contract](https://github.com/6529-Collections/6529-approvals/blob/39f0cddef103be7d30fa92982cfefbcb76d502d1/src/Approvals.sol#L121-L131) rejects a second write to the same record and has no way to erase it. The record stays on Ethereum even after the approved action expires.
- `Where it stands` links to the Sepolia contract and the [public repository for the deployed version](https://github.com/6529-Collections/6529-approvals/tree/39f0cddef103be7d30fa92982cfefbcb76d502d1). The [review index](https://github.com/6529-Collections/6529-approvals/blob/39f0cddef103be7d30fa92982cfefbcb76d502d1/docs/security/reviews.md) links to six reports and summarizes one other completed review. The contract has had no external audit.
- `Help review it` links to the study guide, the code review guide and the Sepolia testing guide.
- `Technical facts` explains what the contract records. The length and first three bytes of the caller’s code alone cannot establish that the caller is a Safe. The table lists the Sepolia address, code hash, deployment date and block, compiler and license.

## Common scenarios

- To check what you can test now, read `Where it stands` and follow `Test it on Sepolia`.
- To reproduce the Sepolia build, follow the [deployment guide](https://github.com/6529-Collections/6529-approvals/blob/main/docs/deployments.md). The Sepolia contract uses the MIT build. The Apache 2.0 build on the repository’s main branch has a different address and code hash.
- To ask a question, follow the Ministry of Validation wave link or open an issue on GitHub. Report vulnerabilities privately through the security policy under `Where to send what you find`.

## Edge cases

On narrow screens, the address and code hash wrap in the table. Screen readers announce the links that open a new tab. The Ministry of Validation wave opens in the app.

## Failure and recovery

The page shows a dated snapshot. The status, identity migration and Sepolia deployment dates follow your language settings and stay on the same calendar day in every time zone. If GitHub or the Sepolia explorer is down, the address and code hash remain on the page.

## Related pages

- [Network Index](README.md)
- [Safe Collecting](../delegation/feature-safe-collecting.md)
- [Wallet Consolidation](feature-tdh-consolidation.md)
- [Identities Move to the 6529 Network](../profiles/feature-identity-move-to-6529-network.md)
- [Validator download page](../validator-download-page.md)

## Source

- `app/network/approvals/`
- `i18n/messages/approvals.en-US.json`
- `components/about/about.routes.ts`
