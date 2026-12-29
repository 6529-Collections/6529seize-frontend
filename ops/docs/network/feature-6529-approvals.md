# 6529 Approvals

See the [Network Index](README.md).

## Overview

The 6529 Approvals page explains the plan for a Safe to authorize an action on the 6529 Network through an Ethereum contract. As of 29 December 2026, you can test the contract on Sepolia. It has no Ethereum mainnet deployment. The 6529 Network has code to check transaction approvals and has yet to enable them.

## Location in the Site

Find `6529 Approvals` under `Network & Reputation` in the About menu or the sidebar. You can also open `/network/approvals` directly. The page connects to no wallet and sends no transaction.

## Reading the Page

The list `How an approval travels` shows four steps. On a narrow screen the steps stack vertically. The last two carry the label `Not live yet`.

1. Enough owners sign to meet the Safe’s threshold.
2. The Safe calls the 6529 Approvals contract on Ethereum. Each call covers one action on one 6529 network. One Ethereum transaction can contain several calls.
3. After Ethereum finalizes the approval, someone with an eligible key wallet submits proof to the 6529 Network and pays the network fee. The proof covers the stored approval and shows that the wallet had code before the approval.
4. The 6529 Network checks the proof and the action. The proof counts as the Safe’s signature. The action must still meet the network’s rules.

## Page Sections

- `Why it is needed` explains why a Safe needs another way to sign. Its owners hold keys. The Safe itself has no private key.
- `What a Safe can do with it` describes the first proposal and the wider scope of rule version 19. The original five actions were to transfer a balance, claim a pending transfer, leave an identity, revoke a delegation the Safe made or renounce one it received. Rule version 19 also covers naming a delegate to act for the Safe. Direct approvals for validator keys and votes need separate support.
- `What the contract can and cannot do` explains the effect of an approval. The contract cannot move funds on Ethereum or access your tokens. An approval can authorize a transfer on the 6529 Network. Check who can make each wallet in your identity act. If a contract forwards calls for anyone, anyone can approve in its name and act for that identity. Approval records are permanent.
- `Where it stands` links to the Sepolia contract and the [public repository for the deployed version](https://github.com/6529-Collections/6529-approvals/tree/39f0cddef103be7d30fa92982cfefbcb76d502d1). The repository includes six review reports and a summary of the remaining review. The contract has had no external audit.
- `Help review it` links to the study guide, the code review guide and the Sepolia testing guide.
- `Technical facts` explains what the contract records. The length and first three bytes of the caller’s code alone cannot establish that the caller is a Safe. The table lists the Sepolia address, code hash, deployment date and block, compiler and license.

## Common Scenarios

- To check what you can test now, read `Where it stands` and follow `Test it on Sepolia`.
- To reproduce the Sepolia build, follow the [deployment guide](https://github.com/6529-Collections/6529-approvals/blob/main/docs/deployments.md). The Sepolia contract uses the MIT build. The Apache 2.0 build on the repository’s main branch has a different address and code hash.
- To ask a question, follow the Ministry of Validation wave link or open an issue on GitHub. Report vulnerabilities privately through the security policy under `Where to send what you find`.

## Edge Cases

On narrow screens, the address and code hash wrap in the table. Screen readers announce the links that open a new tab. The Ministry of Validation wave opens in the app.

## Failure and Recovery

The page shows a dated snapshot. If GitHub or the Sepolia explorer is down, the address and code hash remain on the page.

## Related Pages

- [Safe Collecting](../delegation/feature-safe-collecting.md)
- [Wallet Consolidation](feature-tdh-consolidation.md)
- [Identities Move to the 6529 Network](../profiles/feature-identity-move-to-6529-network.md)
- [Validator download page](../validator-download-page.md)

## Source

- `app/network/approvals/`
- `i18n/messages/approvals.en-US.json`
- `components/about/about.routes.ts`
