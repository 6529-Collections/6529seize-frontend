/**
 * A transfer draft the 6529 validator's own gateway made, copied from
 * crates/chain-api/src/api_mode/tests/wallet_tab_drafts.json at its
 * release/0.31.10 (blob 34660319ff4bb35b5ab41dc1fb89eb706d47c668), draft
 * "Pay: the fee shown before approving": the typed data's message, the
 * value the wallet is given to show and sign. Test data only.
 */
export const VALIDATOR_TRANSFER_MESSAGE = {
  body: {
    amount: "5000000000000000000",
    assetId:
      "0x805b35235135136ad5839eac3681ad25542413fad4eb1b6d19e9f491d047872e",
    memo: "0x0000000000000000000000000000000000000000000000000000000000000000",
    recipient:
      "0x0000000000000000000000009d9d9d9d9d9d9d9d9d9d9d9d9d9d9d9d9d9d9d9d",
    recipientKind: 2,
  },
  header: {
    authRef:
      "0x0000000000000000000000000000000000000000000000000000000000000000",
    ethRefHash:
      "0x0000000000000000000000000000000000000000000000000000000000000000",
    ethRefNumber: "0",
    expiresAt: "1800090000000",
    feeMode: 3,
    keyId: "0x000000000000000000000000a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1",
    keyType: 6,
    maxFee: "1759464000000000000",
    maxWork: "432240",
    nonce: "0",
    nonceLane: 0,
    notBefore: "1800003600000",
    principal:
      "0x0000000000000000000000000000000000000000000000000000000000000000",
    ruleVersion: 10,
    sponsorRef:
      "0x0000000000000000000000000000000000000000000000000000000000000000",
    tipPerRU: "0",
  },
} as const;
