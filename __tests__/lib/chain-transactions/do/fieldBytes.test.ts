/**
 * @jest-environment node
 */
import type { Hex } from "viem";

import {
  CLIENT_DOCS,
  WALLET_KEYS,
} from "@/__tests__/lib/chain-transactions/fixtures/fieldVectors";
import { T4_BALANCE_TRANSFER } from "@/__tests__/lib/chain-transactions/fixtures/transferVectors";
import { decodeCe, encodeCe, hexBytes, toHex } from "@/lib/chain/codec/ce";
import { BALANCE_TRANSFER_BODY, RECIPIENT_KIND } from "@/lib/chain/codec/ops";
import { string } from "@/lib/chain/codec/schema";
import { addressWord } from "@/lib/chain-identity/state";

/**
 * The two rules do/entry.ts gives for what a /transactions/do field puts
 * into the body's bytes, held to the 6529 validator's own vectors
 * (fieldVectors.ts, transferVectors.ts): a wallet in a 32-byte field is
 * its address word, and text is its UTF-8 as typed, never normalised.
 */

/** A bound past every text here; a string field's own is in its codec. */
const TEXT = string(1024);

/** What the codec writes for a text in a string field, after its length. */
const textBytes = (text: string): Hex =>
  toHex(encodeCe(TEXT, text).subarray(4));

describe("a wallet in a 32-byte field", () => {
  it.each(Object.entries(WALLET_KEYS))(
    "is its address word, the key id the vectors give %s",
    (_, wallet) => {
      expect(addressWord(wallet.address)).toBe(wallet.keyId);
    }
  );

  it("is the recipient word of the vectors' transfer to an address", () => {
    const body = decodeCe(
      BALANCE_TRANSFER_BODY,
      hexBytes(T4_BALANCE_TRANSFER.ceBody)
    );
    expect(body.recipientKind).toBe(RECIPIENT_KIND.ADDRESS);
    expect(body.recipient).toBe(addressWord(WALLET_KEYS.walletB.address));
  });
});

describe("text in the body", () => {
  it.each(CLIENT_DOCS.map((doc, i) => [i, doc] as const))(
    "is its UTF-8, as the vectors write document %i",
    (_, doc) => {
      expect(textBytes(doc.document)).toBe(doc.documentBytes);
    }
  );

  it("keeps the text as typed, never normalising it", () => {
    // Made-up text: "café" typed two ways, its é one code point (NFC) or
    // an e and a combining accent (NFD). Each keeps its own bytes.
    const composed = "café";
    const decomposed = "café";
    expect(textBytes(composed)).toBe("0x636166c3a9");
    expect(textBytes(decomposed)).toBe("0x63616665cc81");
    expect(decodeCe(TEXT, encodeCe(TEXT, decomposed))).toBe(decomposed);
  });
});
