import type { Hex } from "viem";

/**
 * Transaction vectors for 6529 AI's operations, copied from the 6529
 * validator's vendored copies of 6529 AI's files (`crates/chain-tx/vectors/
 * ai`) at release 0.31.12, commit 0d5bd14f. The validator's own API tests
 * replay both files (`chain-api` `api_mode/tests/ai.rs`, `ai_channels.rs`).
 * Only accepted transactions are copied, with the values these tests use:
 * each body, its header's fields (decoded from the vector's `ceHeader`),
 * and `tx`'s typeHash, ceBody, headerHash, payloadHash and txId.
 *
 * - `chain-stage1-vectors.json` (sha256
 *   811eb48182a72fcb1f89cfd69be9876753724f2154672bdf7104ceaac3d9c263):
 *   `vectors` 4 and 8 (the model list, rule version 12), 10, 36, 54 and 70
 *   (the paid channels, rule version 15).
 * - `chain-transactions-vectors.json` (sha256
 *   631fe4abb036623c9ade6457faacd787b55c3e2e48a7dba1ef387fc801425b74):
 *   `vectors` 30, 38, 55 and 72 (providers and serving keys).
 *
 * Every vector is on the same devnet: NETWORK_ID and its domain separator
 * are the files' own. 6529 AI's own copy of the channel vectors,
 * `crates/ai-chain/tests/stage1-channels.json` at 5a0306b0 (sha256
 * ee4855c57caf63bdd2fb1db6742b2d13c89ae74782dd1b9a565090e6f52174e0),
 * holds the same CHANNEL_CLAIM and CHANNEL_CLOSE_COOP transactions, by
 * txId, that the channels file test rebuilds.
 */

export const AI_NETWORK_ID: Hex =
  "0x53929f81f84ac199d1155e0cff0ae25cc43ca45d7434abdabf675c583f1c02b5";
export const AI_DOMAIN_SEPARATOR: Hex =
  "0x4427b1088ce2c047409473fac8231104b423a6d0cc591039710270c869d1d0b2";

const ZERO: Hex = `0x${"00".repeat(32)}`;
const word = (wallet: string): Hex => `0x${"00".repeat(12)}${wallet.slice(2)}`;

/** The header fields every vector shares: a wallet's own, fee mode 3. */
const BASE_HEADER = {
  principal: ZERO,
  keyType: 1,
  authRef: ZERO,
  nonceLane: 0,
  ethRefNumber: 0n,
  ethRefHash: ZERO,
  feeMode: 3,
  sponsorRef: ZERO,
  tipPerRU: 0n,
} as const;

export interface AiVector {
  readonly name: string;
  readonly header: Record<string, unknown>;
  readonly body: Record<string, unknown>;
  readonly typeHash: Hex;
  readonly ceBody: Hex;
  readonly headerHash: Hex;
  readonly payloadHash: Hex;
  readonly txId: Hex;
}

const MODEL_WALLET = "0x6813eb9362372eef6200f3b1dbc3f819671cba69";
const PROVIDER_1 = "0xcd2a3d9f938e13cd947ec05abc7fe734df8dd826";
const PAYER_A = "0x7e5f4552091a69125d5dfcb7b8c2659029395bdf";

/** The first channel, opened by `CHANNEL_OPEN` below. */
export const CHANNEL_1: Hex =
  "0xdabf31a8cd41a428fdf9de4c6f859a8e3869c1763b6532d6fa691cee5f1c1847";

export const AI_VECTORS = {
  /** stage 1, vector 4: a model of 2.5 GB, MODEL number 1. */
  MODEL_REGISTER: {
    name: "MODEL_REGISTER accepted: a model of 2.5 GB",
    header: {
      ...BASE_HEADER,
      ruleVersion: 12,
      keyId: word(MODEL_WALLET),
      nonce: 0n,
      notBefore: 1_799_413_950_000n,
      expiresAt: 1_799_417_550_000n,
      maxFee: 100_000_000_000_000_000n,
      maxWork: 173_800n,
    },
    body: {
      kind: 1,
      inputs: 1,
      outputs: 1,
      filesCid:
        "0x017012201e4b2c281a3a7afa0cdf9c83f8aa9d68bd7b468462f2fc6288e408372e6207f4",
      cidProfile: 2,
      filesRoot:
        "0x26a76a45266e46f9651254193b0d0d16d6343b23322fab8dcce37b3021c52041",
      totalBytes: 2_497_281_344n,
      licenseId: 1,
      licenseClass: 1,
      conditions: 1,
      engines: 1,
      manifestCid:
        "0x01551220adeb410c6a8d7bec141b231d8e19ca68e1251c638ea218dc3c17c784e22264b9",
      manifestSha256:
        "0xadeb410c6a8d7bec141b231d8e19ca68e1251c638ea218dc3c17c784e22264b9",
      baseModelId: ZERO,
      relation: 0,
      auditRef: [],
    },
    typeHash:
      "0x4f089dd886997303aa32f3d7c7850342c3962788cfb7f5537b5c7ad66288ece1",
    ceBody:
      "0x0101000100000024017012201e4b2c281a3a7afa0cdf9c83f8aa9d68bd7b468462f2fc6288e408372e6207f40226a76a45266e46f9651254193b0d0d16d6343b23322fab8dcce37b3021c520410000000094d97d400001010000000100010000002401551220adeb410c6a8d7bec141b231d8e19ca68e1251c638ea218dc3c17c784e22264b9adeb410c6a8d7bec141b231d8e19ca68e1251c638ea218dc3c17c784e22264b900000000000000000000000000000000000000000000000000000000000000000000000000",
    headerHash:
      "0xee787ffc1177582155a03d9ca89eae01af32d3d56ee35337ea0b5e17924f3e25",
    payloadHash:
      "0x76285415f88f5b6edf34dd00aa251e32c87476236ec22c52b5b246f9326f0667",
    txId: "0x949dfba5c0c4295add096df9c2d13e3233dbe45e7b158107b76ff2ff0c42a350",
  },
  /** stage 1, vector 8: its registrant withdraws the entry above. */
  MODEL_WITHDRAW: {
    name: "MODEL_WITHDRAW accepted: its registrant withdraws it",
    header: {
      ...BASE_HEADER,
      ruleVersion: 12,
      keyId: word(MODEL_WALLET),
      nonce: 2n,
      notBefore: 1_799_414_070_000n,
      expiresAt: 1_799_417_670_000n,
      maxFee: 100_000_000_000_000_000n,
      maxWork: 124_300n,
    },
    body: {
      modelId:
        "0xf35886e395f2d78e52b862b891381a467ed40177ecc56344a046e9f8dea36ed3",
    },
    typeHash:
      "0xddd64cf4d2f32df28a11a861c97e3f72fc2a8cece45e0c07c121f81ca7438f2d",
    ceBody:
      "0xf35886e395f2d78e52b862b891381a467ed40177ecc56344a046e9f8dea36ed3",
    headerHash:
      "0xdbbeb01092b36257b28c3abc7cbf66608b281e5543afa22bf67815500d44a067",
    payloadHash:
      "0x2a54d4de9f29bd7951bbe68a92a1376b98feed000d8595f69794ea0bf2c92ae9",
    txId: "0xac1a55c0e2ccac44230c610893cdc74c92baf173823e46032da719eb9c89e61a",
  },
  /** providers, vector 30: inference and VMs, one onion contact. */
  PROVIDER_REGISTER: {
    name: "PROVIDER_REGISTER accepted: the first provider",
    header: {
      ...BASE_HEADER,
      ruleVersion: 10,
      keyId: word(PROVIDER_1),
      nonce: 0n,
      notBefore: 1_797_330_330_000n,
      expiresAt: 1_797_333_930_000n,
      maxFee: 50_000_000_000_000_000n,
      maxWork: 174_500n,
    },
    body: {
      offers: 3,
      classes: 1,
      docCid:
        "0x0155122076961c62254b873b9608c7845303182fb0a76c9a2b5d6bed2519b62e2dcc8f8b",
      docHash:
        "0x76961c62254b873b9608c7845303182fb0a76c9a2b5d6bed2519b62e2dcc8f8b",
      contact: [
        "0xbd033ba23217d564f65e288b6ad9c9bbc5d25a20985dbb2bfee2a9b5577189b6c39497660311b1",
      ],
    },
    typeHash:
      "0xc9530572c10785d5f50edd491d0d26d260f2787a0bd680f83d9260aaaa326ef9",
    ceBody:
      "0x0301000000240155122076961c62254b873b9608c7845303182fb0a76c9a2b5d6bed2519b62e2dcc8f8b76961c62254b873b9608c7845303182fb0a76c9a2b5d6bed2519b62e2dcc8f8b0000000100000027bd033ba23217d564f65e288b6ad9c9bbc5d25a20985dbb2bfee2a9b5577189b6c39497660311b1",
    headerHash:
      "0x8729df976f30d141e9d86dd4a15887fe3866833052924ac2b843ba852ecb9455",
    payloadHash:
      "0x9eb0247cd3b5bb539c5c2d1df9a324599a2324a7fe2189520bb7f141517a3317",
    txId: "0xbeb4358ada210976dfd60496cf3dd6d626da778dea9c14d9c09a73ea54662faa",
  },
  /** providers, vector 38: resume, with a QUIC contact added. */
  PROVIDER_UPDATE: {
    name: "PROVIDER_UPDATE accepted: resume, with a contact added",
    header: {
      ...BASE_HEADER,
      ruleVersion: 10,
      keyId: word(PROVIDER_1),
      nonce: 6n,
      notBefore: 1_797_330_570_000n,
      expiresAt: 1_797_334_170_000n,
      maxFee: 50_000_000_000_000_000n,
      maxWork: 132_000n,
    },
    body: {
      expectedVersion: 2,
      offers: 3,
      classes: 1,
      docCid:
        "0x0155122076961c62254b873b9608c7845303182fb0a76c9a2b5d6bed2519b62e2dcc8f8b",
      docHash:
        "0x76961c62254b873b9608c7845303182fb0a76c9a2b5d6bed2519b62e2dcc8f8b",
      pause: 2,
      contact: [
        "0xbd033ba23217d564f65e288b6ad9c9bbc5d25a20985dbb2bfee2a9b5577189b6c39497660311b1",
        "0x04c000020a910211b1cd03",
      ],
    },
    typeHash:
      "0xbf58a3732753ba77b73304754cc2041fb14246561fb98049616872f94cbbd637",
    ceBody:
      "0x000000020301000000240155122076961c62254b873b9608c7845303182fb0a76c9a2b5d6bed2519b62e2dcc8f8b76961c62254b873b9608c7845303182fb0a76c9a2b5d6bed2519b62e2dcc8f8b020000000200000027bd033ba23217d564f65e288b6ad9c9bbc5d25a20985dbb2bfee2a9b5577189b6c39497660311b10000000b04c000020a910211b1cd03",
    headerHash:
      "0x6a5456f8cbcb617be20e870adc2162d5ac021e4c3415180978de5620598b1916",
    payloadHash:
      "0xbb89a56b48ccd9f7d9938274cbd7a2c6b44f0e6d2467acc8c31771bf2db6b791",
    txId: "0x800ec5326a71a378fb9b98ba2d56c7eb10791c17c55bc838299b4f618dbe63e1",
  },
  /** providers, vector 55: the signed form, two new keys, posted by another. */
  SERVING_GRANT_POST: {
    name: "SERVING_GRANT accepted: two new keys, posted by another account",
    header: {
      ...BASE_HEADER,
      ruleVersion: 10,
      keyId: word(PAYER_A),
      nonce: 6n,
      notBefore: 1_797_330_960_000n,
      expiresAt: 1_797_334_560_000n,
      maxFee: 50_000_000_000_000_000n,
      maxWork: 528_400n,
    },
    body: {
      account: PROVIDER_1,
      authVersion: 1n,
      keys: [
        "0x9d947eab6d88e75aeba5d3dadf53bd7b40a56ea0e2986cdd35b1cac650eee41d",
        "0x07d6b38d7bfe900325f93b2ecb9c4da60eaeadf82d1be66ed7778c54dcc19d1f",
      ],
      keyProofs: [
        "0x902d4b821e90e40b1ea45dc6d9f33ab8a8d0a6eebae845b94ad072f3f7b3cfb3001f023186070ca8ddc39a5c10eda7428f3777b4d0239b85aaa76ba8dfca3704",
        "0x106019d6a9db6ba5117aeb50d2b4aa130a64c541e8550793b1f9f2f863a5db41f53b75f32ecf2a5a012e0e5470f885e1e200147ab11e52e620cc18b9c72bb904",
      ],
      keyCount: 2,
      postBefore: 1_797_416_400_999n,
      anchorEpoch: 1373n,
      anchorMix:
        "0x53651d0153624b8bd96ca5812d1f1aa2b91fd2807a3bfaa970549d0c4bd01f9d",
      signature:
        "0x10279eed08f2e08e77bfcea3a9468ab93994534173af0b6ce0e24387104c5666767024685e7601f14aef461318cf2c116828a64cef1463ae1063ad66dba8d6421c",
    },
    typeHash:
      "0xa18e544ab03ad6ad9643bc83e41b692e1aa1e4b44f424ca6c6c26c55a659a7d2",
    ceBody:
      "0x0001cd2a3d9f938e13cd947ec05abc7fe734df8dd8260000000000000001000000029d947eab6d88e75aeba5d3dadf53bd7b40a56ea0e2986cdd35b1cac650eee41d07d6b38d7bfe900325f93b2ecb9c4da60eaeadf82d1be66ed7778c54dcc19d1f0000000200000040902d4b821e90e40b1ea45dc6d9f33ab8a8d0a6eebae845b94ad072f3f7b3cfb3001f023186070ca8ddc39a5c10eda7428f3777b4d0239b85aaa76ba8dfca370400000040106019d6a9db6ba5117aeb50d2b4aa130a64c541e8550793b1f9f2f863a5db41f53b75f32ecf2a5a012e0e5470f885e1e200147ab11e52e620cc18b9c72bb90402000001a27e5db867000000000000055d53651d0153624b8bd96ca5812d1f1aa2b91fd2807a3bfaa970549d0c4bd01f9d0000004110279eed08f2e08e77bfcea3a9468ab93994534173af0b6ce0e24387104c5666767024685e7601f14aef461318cf2c116828a64cef1463ae1063ad66dba8d6421c",
    headerHash:
      "0xbb97760c8a91d23ba86b9590349e45b4811990345d528ebdf1b0ffe8d4caac24",
    payloadHash:
      "0xfab94fa18fe59efcdab02b75a58ee14084a48e7e9e95dfd99f2b7ccbcfe4eea9",
    txId: "0xda4231819b269f8802ec09aa3344a3be4d2d450d4c91426251939426839a16a1",
  },
  /** providers, vector 72: the own form, sent by the provider's wallet. */
  SERVING_GRANT_OWN: {
    name: "SERVING_GRANT accepted: the own form, while PAUSED",
    header: {
      ...BASE_HEADER,
      ruleVersion: 10,
      keyId: word("0x2b5ad5c4795c026514f8317c7a215e218dccd6cf"),
      nonce: 3n,
      notBefore: 1_797_331_320_000n,
      expiresAt: 1_797_334_920_000n,
      maxFee: 50_000_000_000_000_000n,
      maxWork: 390_500n,
    },
    body: {
      account: "0x2b5ad5c4795c026514f8317c7a215e218dccd6cf",
      authVersion: 1n,
      keys: [
        "0xd019d73cacf781fb70bd9a012dbe246f47e5df413895de12401da00ee82ab505",
      ],
      keyProofs: [
        "0x2ce435009c70b4509f8d283ca7178a50cac85890a9a98ded3c109dac4bf82e9d1d09364af6fe4efabbead5a06cf37dc3d3f32701ea9d91a557ce5a9a76ebc506",
      ],
      keyCount: 1,
      postBefore: 1_797_416_400_000n,
      postBeforeSeconds: 1_797_416_400n,
    },
    typeHash:
      "0xa7ad551b3e69e2c32736484ac9a4bb30a2138104c9312605046984582b332abb",
    ceBody:
      "0x00022b5ad5c4795c026514f8317c7a215e218dccd6cf000000000000000100000001d019d73cacf781fb70bd9a012dbe246f47e5df413895de12401da00ee82ab50500000001000000402ce435009c70b4509f8d283ca7178a50cac85890a9a98ded3c109dac4bf82e9d1d09364af6fe4efabbead5a06cf37dc3d3f32701ea9d91a557ce5a9a76ebc50601000001a27e5db480000000006b2265d0",
    headerHash:
      "0x7299d76f77490f500a7ee2a6e6ce56b15cc49d2e5b668439835dfc8702a669fb",
    payloadHash:
      "0x472e997c37f1b8d5d775b49c39ca4c23c5c423e30cd1f920aa9ad31c8bf154a9",
    txId: "0xdbac848024854b4b68feab38044a357f043aeac1233fe43fbde2224ca6ba5469",
  },
  /** stage 1, vector 10: payer A to provider 1, 5, for 30 days. */
  CHANNEL_OPEN: {
    name: "CHANNEL_OPEN accepted: payer A to provider 1",
    header: {
      ...BASE_HEADER,
      ruleVersion: 15,
      keyId: word(PAYER_A),
      nonce: 0n,
      notBefore: 1_799_417_730_000n,
      expiresAt: 1_799_421_330_000n,
      maxFee: 100_000_000_000_000_000n,
      maxWork: 183_850n,
    },
    body: {
      provider: word(PROVIDER_1),
      amount: 5_000_000_000_000_000_000n,
      expiresAt: 1_802_010_330_000n,
      keyType: 2,
      key: "0x0dcb6b40f441c9071414f631d9596221d13710f8fd6af90bc258d52fb5eebdcd",
    },
    typeHash:
      "0xa50895b740252bf78b3d6e3804f7b7e1376f741d862bac6d384b02d54649c10e",
    ceBody:
      "0x000000000000000000000000cd2a3d9f938e13cd947ec05abc7fe734df8dd82600000000000000004563918244f40000000001a3902f8390020dcb6b40f441c9071414f631d9596221d13710f8fd6af90bc258d52fb5eebdcd",
    headerHash:
      "0xd31d53e033a1aa738fd0425145090c4c9742c74bf9598924c446d06f4537e93f",
    payloadHash:
      "0xbcc887d9e64f4356da31fc922ebee0c5572ba9dcaee087b23471ed63ec057af7",
    txId: "0x7ec66622465b8119f0d478092ee0406ffef2f43cc083a86a7a15d0917a3a2343",
  },
  /** stage 1, vector 36: 1.5 by the Ed25519 voucher key, all of it new. */
  CHANNEL_CLAIM: {
    name: "CHANNEL_CLAIM accepted: 1.5, all of it new",
    header: {
      ...BASE_HEADER,
      ruleVersion: 15,
      keyId: word(PROVIDER_1),
      nonce: 2n,
      notBefore: 1_799_418_720_000n,
      expiresAt: 1_799_422_320_000n,
      maxFee: 100_000_000_000_000_000n,
      maxWork: 157_550n,
    },
    body: {
      channelId: CHANNEL_1,
      cumulative: 1_500_000_000_000_000_000n,
      increase: 1_500_000_000_000_000_000n,
      seq: 1n,
      lastReceipt: ZERO,
      issuedAt: 1_799_419_320_000n,
      signature:
        "0x0b4f02245530d9f8ff93cd47b51376985ad5956bbcc11b1b63c743d6e0a0a3a9d8f1e3cc810a95a183d1de48ef9561e1d0044bf25e468479cd954024e0df7803",
    },
    typeHash:
      "0x8205c38b10b720a7d140563a5562c78c078dfae56d1da987fa7165f72aeaf4f1",
    ceBody:
      "0xdabf31a8cd41a428fdf9de4c6f859a8e3869c1763b6532d6fa691cee5f1c1847000000000000000014d1120d7b160000000000000000000014d1120d7b16000000000000000000010000000000000000000000000000000000000000000000000000000000000000000001a2f5bfd6c0000000400b4f02245530d9f8ff93cd47b51376985ad5956bbcc11b1b63c743d6e0a0a3a9d8f1e3cc810a95a183d1de48ef9561e1d0044bf25e468479cd954024e0df7803",
    headerHash:
      "0x5a6543b8ffa51a6d355636f64588d128f03a1009332594b5959cbcd63c2eb976",
    payloadHash:
      "0xf7c04117285e6d3be3bbcce2a536456f96e8a9d730022c57dffae2d97d4ee613",
    txId: "0x8f8056b653eea187a21df5640d9eadec3a05176f893cb6a5bbcd086f0346f88e",
  },
  /** stage 1, vector 54: the provider sends it, the payer's voucher key signs. */
  CHANNEL_CLOSE_COOP_BY_PROVIDER: {
    name: "CHANNEL_CLOSE_COOP accepted: provider 1 sends it, 3.5 of 5 paid",
    header: {
      ...BASE_HEADER,
      ruleVersion: 15,
      keyId: word(PROVIDER_1),
      nonce: 14n,
      notBefore: 1_799_419_350_000n,
      expiresAt: 1_799_422_950_000n,
      maxFee: 100_000_000_000_000_000n,
      maxWork: 172_500n,
    },
    body: {
      channelId: CHANNEL_1,
      finalPaid: 3_500_000_000_000_000_000n,
      payerSig:
        "0x4f439c63e087114ebd9ed1079c3c5a6c059c77518fc28edabbf833cd900c643e710eefefa48495c015b5d4413ff054abb64000d779b68a2efed71218d9328c0a",
      providerSig: "0x",
      validUntil: 1_799_423_550_000n,
    },
    typeHash:
      "0xcde48c70481f1752e08e91663efcd30adc035775ecfefe51ef02d2f81ca58634",
    ceBody:
      "0xdabf31a8cd41a428fdf9de4c6f859a8e3869c1763b6532d6fa691cee5f1c1847000000000000000030927f74c9de0000000000404f439c63e087114ebd9ed1079c3c5a6c059c77518fc28edabbf833cd900c643e710eefefa48495c015b5d4413ff054abb64000d779b68a2efed71218d9328c0a00000000000001a2f6006230",
    headerHash:
      "0xf0398347824f3aae276e6bf2dd7d17986ab076f8adee2fd5c1b0f54973f31e1a",
    payloadHash:
      "0xe20bc9d502a516b4feeca7707970988658853a8b0077925f1705fd76f804b226",
    txId: "0x5900e0b2afc208005dc666e55ec3da710e685362a80ef8592eefbe653974ffc2",
  },
  /** stage 1, vector 70: the payer sends it, the provider's wallet signs. */
  CHANNEL_CLOSE_COOP_BY_PAYER: {
    name: "CHANNEL_CLOSE_COOP accepted: the payer sends it",
    header: {
      ...BASE_HEADER,
      ruleVersion: 15,
      keyId: word(PAYER_A),
      nonce: 15n,
      notBefore: 1_799_419_890_000n,
      expiresAt: 1_799_423_490_000n,
      maxFee: 100_000_000_000_000_000n,
      maxWork: 242_500n,
    },
    body: {
      channelId:
        "0x32f35a915b7641468df570eceaec14f5bbae025a44ab38ee32ee018441d202f0",
      finalPaid: 500_000_000_000_000_000n,
      payerSig: "0x",
      providerSig:
        "0x94c0bc5df4ad1938db5abcc925cce9fdb7451595532a12fdf32bb25b73d3c1fb1622d209b192b644d576745f0d1f84ee3e2b348f80a06e82a0cd5a18fa311c6e1b",
      validUntil: 1_799_424_090_000n,
    },
    typeHash:
      "0xcde48c70481f1752e08e91663efcd30adc035775ecfefe51ef02d2f81ca58634",
    ceBody:
      "0x32f35a915b7641468df570eceaec14f5bbae025a44ab38ee32ee018441d202f0000000000000000006f05b59d3b20000000000000000004194c0bc5df4ad1938db5abcc925cce9fdb7451595532a12fdf32bb25b73d3c1fb1622d209b192b644d576745f0d1f84ee3e2b348f80a06e82a0cd5a18fa311c6e1b000001a2f6089f90",
    headerHash:
      "0x04f3ce3e82f4ff9a241cc8be7f83093c0cf32f1c319c64c67132f280ee7c239e",
    payloadHash:
      "0x9959ace4e4c83fb7f1232c9e8bab510de644e54565a665eb7bba1ebe8fbd91e3",
    txId: "0x126da1275bfed8793112ab8792ede53d1959a04a5b9bee90a6a4182c68dafc3e",
  },
} as const satisfies Readonly<Record<string, AiVector>>;
