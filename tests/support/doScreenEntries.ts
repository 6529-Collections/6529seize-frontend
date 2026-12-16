import type { Hex } from "viem";

import {
  doEntry,
  type DoBody,
  type DoEntry,
} from "@/lib/chain-transactions/do/entry";

/**
 * Made-up /transactions/do entries over real operations, for the screen's
 * tests and its renders: a wallet's delegation with a pick whose items
 * share a value, an identity's merge another wallet signs too, and a
 * document a person replaces after typing its handle. None of them is a
 * screen the site offers.
 */

export const DO_WALLET: Hex = "0x1111111111111111111111111111111111111111";
export const DO_OTHER_WALLET: Hex =
  "0x2222222222222222222222222222222222222222";
export const DO_COLLECTION: Hex = "0x3333333333333333333333333333333333333333";
export const DO_IDENTITY_ID: Hex = `0x${"ab".repeat(32)}`;
export const DO_FROM_ID: Hex = `0x${"cd".repeat(32)}`;
export const DO_TOKEN: Hex = `0x${"00".repeat(31)}07`;

/** What the delegation entry reads: the tokens it offers, as items. */
interface TokenReads {
  readonly tokens: readonly {
    readonly key: string;
    readonly expiry: number;
  }[];
}

/**
 * DELEGATION_SET: two tokens with the same ID that differ only in what
 * picking them sets (their expiry, which the form never shows), told
 * apart by their keys.
 */
export const DELEGATION_TEST_ENTRY: DoEntry = doEntry<TokenReads>({
  op: "DELEGATION_SET",
  row: "testDelegation",
  slug: "test-delegation",
  actor: "wallet",
  reads: () =>
    Promise.resolve({
      tokens: [
        { key: "first", expiry: 1_767_225_600 },
        { key: "second", expiry: 1_798_761_600 },
      ],
    }),
  fields: {
    useCase: {
      kind: "choice",
      choices: [
        { value: 1, words: "transactions.records.words.scopeIdentity" },
        { value: 2, words: "transactions.records.words.scopeWallet" },
      ],
    },
    tokenId: {
      kind: "pick",
      items: (reads) =>
        reads.tokens.map((token) => ({
          key: token.key,
          value: DO_TOKEN,
          say: {
            words: "transactions.doScreen.document.file",
            values: { name: token.key },
          },
          sets: { expiry: token.expiry },
        })),
      fills: ["expiry"],
    },
  },
  prefill: (): DoBody => ({ collection: DO_COLLECTION }),
});

/** What the merge entry reads: the wallets of the identity it merges. */
interface MergeReads {
  readonly fromWallets: readonly Hex[];
}

/**
 * IDENTITY_MERGE: the identity merges another one, whose wallet signs too
 * (role 5); merging itself is refused in the entry's own words.
 */
export const MERGE_TEST_ENTRY: DoEntry = doEntry<MergeReads>({
  op: "IDENTITY_MERGE",
  row: "testMerge",
  slug: "test-merge",
  actor: "identity",
  reads: () => Promise.resolve({ fromWallets: [DO_OTHER_WALLET] }),
  fields: {
    from: { kind: "identity" },
    maxUnits: { kind: "number", min: 1n, max: 64n },
  },
  guard: (body, _reads, ctx) =>
    body["from"] === ctx.identity?.id
      ? { words: "transactions.doScreen.problem.noIdentity" }
      : null,
  signers: [
    {
      role: 5,
      words: "transactions.doScreen.signers.each",
      wallets: (_body, reads) => reads.fromWallets,
    },
  ],
});

/** What the document entry reads: the version it replaces. */
interface ProfileReads {
  readonly version: number;
}

/**
 * PROFILE_REPLACE: a document, at the version the screen read, confirmed
 * by typing the identity's handle.
 */
export const PROFILE_TEST_ENTRY: DoEntry = doEntry<ProfileReads>({
  op: "PROFILE_REPLACE",
  row: "testProfile",
  slug: "test-profile",
  actor: "identity",
  reads: () => Promise.resolve({ version: 4 }),
  fields: {
    expectedVersion: { kind: "fixed", value: (_body, reads) => reads.version },
  },
  confirm: {
    kind: "type",
    words: "transactions.send.confirm.body",
    text: () => "tester",
  },
});

export const DO_TEST_ENTRIES: readonly DoEntry[] = [
  DELEGATION_TEST_ENTRY,
  MERGE_TEST_ENTRY,
  PROFILE_TEST_ENTRY,
];
