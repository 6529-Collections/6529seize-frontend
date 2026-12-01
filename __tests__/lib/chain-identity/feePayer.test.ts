import {
  confirmFeeLine,
  draftFeePayer,
  identityHoldsMoney,
  moneyRulesOf,
  type ChainDraftPayer,
} from "@/lib/chain-identity/feePayer";
import type { ChainDraft } from "@/lib/chain-identity/gateway";

const SIGNER = `0x${"aa".repeat(20)}` as const;
const OTHER = `0x${"bb".repeat(20)}` as const;
const PRINCIPAL = `0x${"0a".repeat(32)}` as const;

// The draft's own signer, written in upper case to check the match ignores case.
const draftWith = (feePayer: unknown) =>
  ({
    feePayer,
    signatures: [{ role: 0, keyType: 1, signer: `0x${"AA".repeat(20)}` }],
  }) as unknown as ChainDraft;

const IDENTITY: ChainDraftPayer = {
  kind: "identity",
  account: PRINCIPAL,
  signs: false,
};
const WALLET: ChainDraftPayer = {
  kind: "wallet",
  account: SIGNER,
  signs: true,
};
const OTHER_WALLET: ChainDraftPayer = {
  kind: "wallet",
  account: OTHER,
  signs: false,
};

it("says identities hold money only for known rule versions before 7", () => {
  expect(identityHoldsMoney(6)).toBe(true);
  expect(identityHoldsMoney(7)).toBe(false);
  expect(identityHoldsMoney(8)).toBe(false);
  expect(identityHoldsMoney(null)).toBeNull();
  expect(moneyRulesOf(6)).toBe("identity");
  expect(moneyRulesOf(7)).toBe("wallets");
  expect(moneyRulesOf(null)).toBe("unknown");
});

it("reads the payer a draft names, and nothing else", () => {
  expect(
    draftFeePayer(draftWith({ kind: "identity", account: PRINCIPAL }))
  ).toEqual(IDENTITY);
  expect(draftFeePayer(draftWith({ kind: "wallet", account: SIGNER }))).toEqual(
    WALLET
  );
  expect(draftFeePayer(draftWith({ kind: "wallet", account: OTHER }))).toEqual(
    OTHER_WALLET
  );
  expect(draftFeePayer(draftWith(null))).toBeNull();
  expect(draftFeePayer(draftWith(undefined))).toBeNull();
  expect(
    draftFeePayer(draftWith({ kind: "sponsor", account: SIGNER }))
  ).toBeNull();
  expect(draftFeePayer(draftWith({ kind: "wallet" }))).toBeNull();
  expect(draftFeePayer(draftWith({ kind: "wallet", account: "" }))).toBeNull();
  // An identity's account is 32 bytes, a wallet's 20.
  expect(
    draftFeePayer(draftWith({ kind: "identity", account: SIGNER }))
  ).toBeNull();
  expect(
    draftFeePayer(draftWith({ kind: "wallet", account: PRINCIPAL }))
  ).toBeNull();
});

it("picks the fee line from the rule version, the draft and the change", () => {
  const line = (
    payer: "identity" | "wallet",
    draftPayer: ChainDraftPayer | null,
    ruleVersion: number | null,
    keyType: 1 | 2 = 1
  ) => confirmFeeLine({ payer, draftPayer, keyType, ruleVersion });
  // Before the switch: today's payer.
  expect(line("identity", WALLET, 6)).toBe("identity");
  expect(line("wallet", null, 6)).toBe("wallet");
  // From the switch: the draft's payer, else none.
  expect(line("identity", WALLET, 7)).toBe("wallet");
  expect(line("identity", OTHER_WALLET, 7)).toBe("otherWallet");
  expect(line("identity", OTHER_WALLET, 7, 2)).toBe("otherWallet");
  expect(line("identity", IDENTITY, 7)).toBe("identity");
  expect(line("identity", null, 7)).toBe("unnamed");
  // Unknown: none, except where only the wallet can pay.
  expect(line("identity", IDENTITY, null)).toBe("unnamed");
  expect(line("wallet", null, null)).toBe("wallet");
  // A change with no identity behind it is the wallet's under every rule.
  expect(line("wallet", IDENTITY, 7)).toBe("wallet");
});
