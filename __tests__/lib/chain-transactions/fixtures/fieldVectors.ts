import type { Hex } from "viem";

/**
 * Test vectors copied from 6529validator at release 0.31.10, for what a
 * /transactions/do field puts into the body's bytes (do/entry.ts). Only
 * the values these tests use are here, as the files give them.
 *
 * From `crates/chain-tx/vectors/spec/chain-spec-vectors.json` (sha256 of
 * the file: f2444b2ef9237e6679e0b9be1a06798dcd89ce82a6f98ce03c62ce1a1cf3097d):
 * `1.keys.walletA` and `1.keys.walletB`, each a test wallet's address and
 * the key id a transaction it signs carries.
 *
 * From `crates/chain-tx/vectors/spec/vectors-statements.json` (sha256 of
 * the file: 66aa359c583b317674596091a2370e34265389edacb22804332813f9b588111a):
 * `clientDocs`, each a statement document's text and its bytes.
 */

export const WALLET_KEYS = {
  walletA: {
    address: "0x45fecbe4e9dbbb1ffb5a27ebb4eb78f7d0fde9f0" as Hex,
    keyId:
      "0x00000000000000000000000045fecbe4e9dbbb1ffb5a27ebb4eb78f7d0fde9f0" as Hex,
  },
  walletB: {
    address: "0xee5c9c469ad48537b6385396cdf815551289f271" as Hex,
    keyId:
      "0x000000000000000000000000ee5c9c469ad48537b6385396cdf815551289f271" as Hex,
  },
} as const;

export const CLIENT_DOCS: readonly {
  readonly document: string;
  readonly documentBytes: Hex;
}[] = [
  {
    document:
      '{"schema":"6529.StatementDoc.v1","type":1,"value":"Collector of on-chain art."}',
    documentBytes:
      "0x7b22736368656d61223a22363532392e53746174656d656e74446f632e7631222c2274797065223a312c2276616c7565223a22436f6c6c6563746f72206f66206f6e2d636861696e206172742e227d",
  },
  {
    document:
      '{"schema":"6529.StatementDoc.v1","type":782,"value":"https://example.com/gallery","label":"My gallery"}',
    documentBytes:
      "0x7b22736368656d61223a22363532392e53746174656d656e74446f632e7631222c2274797065223a3738322c2276616c7565223a2268747470733a2f2f6578616d706c652e636f6d2f67616c6c657279222c226c6162656c223a224d792067616c6c657279227d",
  },
];
