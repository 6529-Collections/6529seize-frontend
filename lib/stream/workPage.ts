import { unlessHistory } from "./history";
import { sha256, type Address, type Hex } from "viem";

import { contentStoreAbi, streamAbi, workFactsAbi } from "./abis";
import { getStreamClient } from "./clientSource";
import { getStreamInstance } from "./instances";
import { itemHashOf } from "./item";
import { readSplit, type Split } from "./money";
import { readStartItem } from "./reads";

/**
 * A work's permanent facts for its page, in the shape of the 6529 Stream SDK's
 * `readWorkPage` (6529-stream-sdk `src/reads/workPage.ts`). The site does not
 * use the SDK, so this file copies that read, and a switch to the SDK replaces
 * this file.
 * Every part carries the contract and function it was read from.
 */

/** `Outcome` (CoreTypes.sol): how a 1/1's first sale ended, as the token records it. */
const OUTCOME_NAMES = ["none", "sold", "unsold", "rescued"] as const;
type FirstSaleOutcome = (typeof OUTCOME_NAMES)[number] | "unknown";

/** `FileRole` (ContentTypes.sol). An unknown role is treated as auxiliary. */
const FILE_ROLE_NAMES = ["primary", "preview", "auxiliary"] as const;

/** A contract the facts were read from: its name, the functions called, its address and its source. */
interface ContractSource {
  readonly kind: "contract";
  readonly contract: string;
  readonly address: Address;
  readonly reads: string;
  /** The Solidity file at the instance's deployed commit. */
  readonly url: string;
}

/**
 * A transaction whose calldata the facts were decoded from (the SDK's
 * `FactSource` kind "transaction"): its hash, and the contract it called.
 */
interface TransactionSource {
  readonly kind: "transaction";
  readonly transactionHash: Hex;
  readonly contract: string;
  readonly address: Address;
  readonly reads: string;
}

export type FactSource = ContractSource | TransactionSource;

interface WorkPageFile {
  readonly fileId: Hex;
  readonly role: (typeof FILE_ROLE_NAMES)[number];
  /** Null when the content store's `fileInfo` could not be read. */
  readonly mimeType: string | null;
  readonly length: bigint | null;
  /** The SHA-256 the content store recorded; null when `fileInfo` could not be read. */
  readonly sha256: Hex | null;
  /**
   * "verified": the stored bytes hash to it; "notStored": registered only (served off chain);
   * "incomplete": registered, but not every chunk is stored yet; "mismatch": they do not;
   * "unread": large, encoded or unreadable, not checked here (with null details when
   * even `fileInfo` failed).
   */
  readonly check: "verified" | "notStored" | "incomplete" | "mismatch" | "unread";
}

export interface WorkPageFacts {
  readonly itemHash: Hex;
  readonly artistId: bigint;
  readonly collection: { readonly id: bigint; readonly name: string };
  readonly serial: number;
  readonly editionMaster: boolean;
  readonly firstSale: FirstSaleOutcome;
  readonly royalty: { readonly receiver: Address; readonly percent: number; readonly locked: boolean };
  readonly record: { readonly opened: boolean; readonly finalized: boolean; readonly onChainComplete: boolean; readonly fileId: Hex };
  readonly license: { readonly spdxId: string; readonly textFileId: Hex; readonly locked: boolean } | null;
  readonly files: readonly WorkPageFile[];
  /** The seller vault and the item's payees; null unless the item is proven to be this work's. */
  readonly split: Split | null;
  readonly checks: {
    /** The item found in the start transaction hashes to the item hash the token stores. */
    readonly itemMatchesToken: boolean | null;
  };
  /** Each card's sources, in the order its facts appear. */
  readonly sources: Readonly<Record<"work" | "record" | "files" | "money", readonly FactSource[]>>;
}

const SHARE_DENOMINATOR = 100_000;
/** Files above this are listed with their recorded hash but not fetched to check. */
const MAX_CHECKED_BYTES = 262_144n;

function sourceUrl(path: string): string {
  return `https://github.com/6529-Collections/6529-stream/blob/${getStreamInstance().sourceCommit}/${path}`;
}

function roleName(role: number): WorkPageFile["role"] {
  return FILE_ROLE_NAMES[role] ?? "auxiliary";
}

/** A file whose details could not be read: listed, because `factsOf` says it exists. */
function unreadFile(fileId: Hex, role: number): WorkPageFile {
  return { fileId, role: roleName(role), mimeType: null, length: null, sha256: null, check: "unread" };
}

async function readFile(fileId: Hex, role: number): Promise<WorkPageFile> {
  const client = getStreamClient();
  const store = getStreamInstance().addresses.contentStore;
  const info = await client.readContract({ address: store, abi: contentStoreAbi, functionName: "fileInfo", args: [fileId] });
  const base = {
    fileId,
    role: roleName(role),
    mimeType: info.mimeType,
    length: info.length,
    sha256: info.sha256Hash,
  } as const;
  if (info.chunkCount === 0n) return { ...base, check: "notStored" };
  const complete = await client
    .readContract({ address: store, abi: contentStoreAbi, functionName: "isComplete", args: [fileId] })
    .catch(() => null);
  if (complete === false) return { ...base, check: "incomplete" };
  if (info.length > MAX_CHECKED_BYTES || info.encoding !== 0) return { ...base, check: "unread" };
  const bytes = await client
    .readContract({ address: store, abi: contentStoreAbi, functionName: "read", args: [fileId, 0n, info.length] })
    .catch(() => null);
  if (!bytes) return { ...base, check: "unread" };
  return { ...base, check: sha256(bytes) === info.sha256Hash ? "verified" : "mismatch" };
}

export async function readWorkPageFacts(args: {
  readonly token: Address;
  readonly tokenId: bigint;
  readonly firstStartTx: Hex | null;
  readonly curated: boolean;
}): Promise<WorkPageFacts> {
  const instance = getStreamInstance();
  const client = getStreamClient();
  const [work, facts] = await Promise.all([
    client.readContract({ address: args.token, abi: streamAbi, functionName: "workOf", args: [args.tokenId] }),
    client.readContract({ address: instance.addresses.workFacts, abi: workFactsAbi, functionName: "factsOf", args: [args.token, args.tokenId] }),
  ]);
  const [collection, files, started] = await Promise.all([
    client.readContract({ address: args.token, abi: streamAbi, functionName: "collectionOf", args: [BigInt(work.collectionId)] }),
    Promise.all(facts.media.map((file) => readFile(file.fileId, file.role).catch(() => unreadFile(file.fileId, file.role)))),
    args.firstStartTx ? readStartItem(args.firstStartTx, args.curated, { token: args.token, tokenId: args.tokenId }).catch(unlessHistory(null)) : Promise.resolve(null),
  ]);
  const contract = (name: string, address: Address, reads: string, path: string): FactSource => ({
    kind: "contract",
    contract: name,
    address,
    reads,
    url: sourceUrl(path),
  });
  const token = (reads: string): FactSource =>
    contract(args.curated ? "Stream6529" : "Independent Stream contract", args.token, reads, "src/core/StreamBase.sol");
  const workFacts = (): FactSource =>
    contract("StreamWorkFacts6529", instance.addresses.workFacts, "factsOf", "src/core/StreamWorkFacts6529.sol");
  const itemMatchesToken = started ? itemHashOf(started.item) === work.itemHash : null;
  // The split is shown only from an item that is proven to be this work's.
  const split = started && itemMatchesToken ? await readSplit(started.item.payees).catch(unlessHistory(null)) : null;
  return {
    itemHash: work.itemHash,
    artistId: BigInt(work.artistId),
    collection: { id: BigInt(work.collectionId), name: collection.name },
    serial: Number(work.serial),
    editionMaster: work.kind === 1,
    firstSale: OUTCOME_NAMES[work.outcome] ?? "unknown",
    royalty: {
      receiver: work.royaltyReceiver,
      percent: (Number(work.royaltyRate) / SHARE_DENOMINATOR) * 100,
      locked: work.royaltyRateLocked,
    },
    record: { opened: facts.opened, finalized: facts.finalized, onChainComplete: facts.onChainComplete, fileId: facts.recordFileId },
    license: facts.opened ? { spdxId: facts.licenseId, textFileId: facts.licenseTextFileId, locked: facts.licenseLocked } : null,
    files,
    split,
    checks: { itemMatchesToken },
    sources: {
      work: [token("workOf, collectionOf")],
      record: [workFacts()],
      files: [
        workFacts(),
        contract("ContentStore", instance.addresses.contentStore, "fileInfo, isComplete, read", "src/content/ContentStore.sol"),
      ],
      money: [
        token("workOf, royaltyInfo"),
        ...(split && args.firstStartTx
          ? [
              {
                kind: "transaction",
                transactionHash: args.firstStartTx,
                contract: args.curated ? "SaleStarter" : "EnglishAuction",
                address: args.curated ? instance.addresses.saleStarter : instance.addresses.englishAuction,
                reads: "start (the item, from its calldata)",
              } as const,
            ]
          : []),
        contract(
          "SplitLedger",
          instance.addresses.splitLedger,
          "WalletCreated, isWallet, walletFor, releasable, released (payees paid at Accounts.payoutAddress)",
          "src/economics/SplitLedger.sol"
        ),
      ],
    },
  };
}
