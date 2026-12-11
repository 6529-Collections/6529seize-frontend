import { accountsAbi, contentStoreAbi, englishAuctionAbi, independentRegistryAbi, saleStarterAbi, streamAbi } from "./abis";
import {
  decodeAbiParameters,
  encodeAbiParameters,
  getAbiItem,
  hexToBytes,
  isAddressEqual,
  zeroAddress,
  type Address,
  type Hex,
} from "viem";

import { getStreamClient } from "./clientSource";
import { LISTING_ACTIVE } from "./independent";
import { unlessHistory } from "./history";
import { gatherConsents, readConsentFiles } from "./independentConsentRead";
import { getStreamInstance } from "./instances";
import { FILE_ROLE } from "@6529-collections/stream-sdk";

import { decodeIndependentMint, decodeStreamMint, encodeIndependentMint, itemHashOf, mediaMatchesItem, type MediaFile, type PackageItem } from "./item";
import { mediaDataUrl } from "./content";
import { readVerifiedFile } from "./files";
import { IPFS_BLOCK_BYTES } from "./ipfs";
import { ipfsSourceOf, readIpfsFile } from "./ipfsArtRead";
import { scanLogs } from "./reads";

/**
 * An Independent Stream work approved by its artist is only a hash on chain,
 * so nobody else could start its sale. The create page therefore also stores
 * the start request itself as a small public file in the content store, under
 * this type. Any page can find it, check that the item is still approved and
 * unused, and offer "Start the sale" to everyone.
 *
 * The file is a convention of these test pages and is not part of the 6529
 * Stream protocol. No production source of start requests is built;
 * findStartableItems and findConsentRequests below read these files. Every
 * stored file is untrusted input: it is decoded
 * defensively, its item hash is recomputed, the item must be approved and
 * unused for that token, and the start call must simulate cleanly. Anything
 * that fails is skipped silently.
 */
export const START_FILE_MIME = "application/vnd.6529.stream-start";

const START_FILE_PARAMS = [{ type: "address" }, { type: "bytes" }] as const;

export function encodeStartFile(token: Address, item: PackageItem, media: readonly MediaFile[]): Uint8Array {
  return hexToBytes(encodeAbiParameters(START_FILE_PARAMS, [token, encodeIndependentMint(item, media)]));
}

export interface PendingStart {
  /** "independent": EnglishAuction.start(token, request); "curated": SaleStarter.start with the artist's signed move. */
  readonly kind: "independent" | "curated";
  readonly token: Address;
  readonly item: PackageItem;
  readonly media: readonly MediaFile[];
  /** The encoded IndependentMint, as EnglishAuction.start takes it. */
  readonly request: Hex;
  readonly itemHash: Hex;
}

function decodeStartFile(data: Hex): PendingStart | null {
  try {
    const [token, request] = decodeAbiParameters(START_FILE_PARAMS, data);
    const mint = decodeIndependentMint(request);
    if (!mint || !mediaMatchesItem(mint.item, mint.media)) return null;
    return { kind: "independent", token, item: mint.item, media: mint.media, request, itemHash: itemHashOf(mint.item) };
  } catch {
    return null;
  }
}

/**
 * A curated work its artist chose to let anyone start: the start request with
 * the artist's signed move (deadline 30 days after signing) and the media list, as
 * SaleStarter.start takes them. Same convention and checks as above.
 */
export const CURATED_START_FILE_MIME = "application/vnd.6529.stream-curated-start";

const CURATED_START_FILE_PARAMS = [
  { type: "bytes" },
  {
    type: "tuple[]",
    components: [
      { name: "fileId", type: "bytes32" },
      { name: "sha256Hash", type: "bytes32" },
      { name: "role", type: "uint8" },
    ],
  },
] as const;

export function encodeCuratedStartFile(request: Hex, media: readonly MediaFile[]): Uint8Array {
  return hexToBytes(encodeAbiParameters(CURATED_START_FILE_PARAMS, [request, media]));
}

function decodeCuratedStartFile(data: Hex, stream: Address): PendingStart | null {
  try {
    const [request, media] = decodeAbiParameters(CURATED_START_FILE_PARAMS, data);
    const mint = decodeStreamMint(request);
    if (!mint || !mediaMatchesItem(mint.item, media)) return null;
    return { kind: "curated", token: stream, item: mint.item, media, request, itemHash: itemHashOf(mint.item) };
  } catch {
    return null;
  }
}

const MANIFEST_REGISTERED = getAbiItem({ abi: contentStoreAbi, name: "ManifestRegistered" });

/** The start call of a pending start, as anyone sends it. */
export function startCallOf(start: PendingStart) {
  const instance = getStreamInstance();
  return start.kind === "curated"
    ? {
        address: instance.addresses.saleStarter,
        abi: saleStarterAbi,
        functionName: "start",
        args: [instance.addresses.englishAuction, instance.addresses.stream, start.request, start.media],
      } as const
    : {
        address: instance.addresses.englishAuction,
        abi: englishAuctionAbi,
        functionName: "start",
        args: [start.token, start.request],
      } as const;
}

/** Works their artists approved whose sale nobody has started yet, on either product. */
export async function findStartableItems(): Promise<PendingStart[]> {
  const instance = getStreamInstance();
  const client = getStreamClient();
  const manifests = await scanLogs({ address: instance.addresses.contentStore, event: MANIFEST_REGISTERED });
  const files = manifests.filter(
    (log) => (log.args.mimeType === START_FILE_MIME || log.args.mimeType === CURATED_START_FILE_MIME) && log.args.length <= 8_192n
  );
  const decoded = await Promise.all(
    files.map(async (log) => {
      const data = await client
        .readContract({
          address: instance.addresses.contentStore,
          abi: contentStoreAbi,
          functionName: "read",
          args: [log.args.fileId, 0n, log.args.length],
        })
        .catch(() => null);
      if (!data) return null;
      return log.args.mimeType === CURATED_START_FILE_MIME
        ? decodeCuratedStartFile(data, instance.addresses.stream)
        : decodeStartFile(data);
    })
  );
  // Every file is checked before duplicates are dropped, so a junk file stored first cannot hide the real one.
  const candidates = decoded.filter((entry): entry is PendingStart => entry !== null);
  // An Independent item must still be approved and unused in its contract's registry.
  const approvals = await Promise.all(
    candidates.map((entry) =>
      entry.kind === "curated"
        ? Promise.resolve(null)
        : client
            .readContract({
              address: instance.addresses.independentRegistry,
              abi: independentRegistryAbi,
              functionName: "itemOf",
              args: [entry.token, entry.itemHash],
            })
            .catch(() => null)
    )
  );
  const usable = candidates.filter((entry, index) => {
    if (entry.kind === "curated") return true;
    const approval = approvals[index];
    return !!approval && approval.approved && !approval.used;
  });
  // An Independent work with collaborators starts only with every consent, in party order.
  const needsConsents = usable.some((entry) => entry.kind === "independent" && entry.item.parties.length > 1);
  // A history failure is passed on (the page says so), never read as "no consents".
  const consentFiles = needsConsents ? await readConsentFiles().catch(unlessHistory([])) : [];
  const withConsents = await Promise.all(
    usable.map(async (entry) => {
      if (entry.kind === "curated" || entry.item.parties.length < 2) return entry;
      const approval = approvals[candidates.indexOf(entry)]!;
      const { consents, missing } = await gatherConsents(entry.token, entry.item, approval.royaltyRate, consentFiles).catch(
        unlessHistory({ consents: [] as Hex[], missing: [entry.token] })
      );
      return missing.length > 0 ? null : { ...entry, request: encodeIndependentMint(entry.item, entry.media, consents) };
    })
  );
  const approved = withConsents.filter((entry): entry is PendingStart => entry !== null);
  // Offer only starts the contracts would accept right now (a curated one checks the signed move too).
  const simulated = await Promise.all(
    approved.map((entry) =>
      client
        .simulateContract(startCallOf(entry) as never)
        .then(() => true)
        .catch(() => false)
    )
  );
  const seen = new Set<Hex>();
  return approved.filter((entry, index) => {
    if (!simulated[index] || seen.has(entry.itemHash)) return false;
    seen.add(entry.itemHash);
    return true;
  });
}

/** What the pages show of a work waiting to start. */
interface StartPreview {
  readonly title: string | null;
  readonly description: string | null;
  /** The art, or the work's small preview image when the art cannot be shown from the chain. */
  readonly image: string | null;
  /**
   * False when the art's bytes are not all on chain yet (a piece was never
   * stored): `image` is then the art read from IPFS, or the work's preview,
   * if it has either.
   */
  readonly artStored: boolean;
  /** No piece of the art is on chain: it was only registered, to be kept off chain. */
  readonly artOffChain: boolean;
  /** `image` is the art itself, read from IPFS and checked against the hash the start names. */
  readonly artFromIpfs: boolean;
}

/**
 * The title, description and picture of a work waiting to start, from its
 * stored record and media. The picture is the art when all of it is on chain.
 * Otherwise it is the art read from IPFS, for a file of one IPFS block (its
 * address follows from its hash; a larger file's is known only once its artist
 * links it, after the start), or the work's preview file, so a card is not
 * left blank.
 */
export async function readStartPreview(start: Pick<PendingStart, "item" | "media">): Promise<StartPreview> {
  // Every file is checked against the store's recorded hash; the media also against the
  // hash the start request names for it.
  const primaryFile = start.media[0];
  const previewFile = start.media.find((file, index) => index > 0 && file.role === FILE_ROLE.PREVIEW);
  const [record, primary, artStored] = await Promise.all([
    readVerifiedFile({ fileId: start.item.recordFileId, maxBytes: 16_384n }),
    primaryFile
      ? readVerifiedFile({ fileId: primaryFile.fileId, maxBytes: 262_144n, expectedSha256: primaryFile.sha256Hash })
      : Promise.resolve(null),
    primaryFile ? isFileStored(primaryFile.fileId) : Promise.resolve(false),
  ]);
  const { title, description } = recordText(record?.bytes);
  let shown = primary?.mimeType.startsWith("image/") ? primary : null;
  let artOffChain = false;
  let artFromIpfs = false;
  if (!shown && primaryFile && !artStored) {
    // A failed read here leaves the card with its preview; it is read again on the next visit.
    const source = await ipfsSourceOf(primaryFile.fileId, null).catch(() => null);
    artOffChain = source?.nothingOnChain === true;
    const file = source ? await readIpfsFile(source, IPFS_BLOCK_BYTES).catch(() => null) : null;
    if (file?.mimeType.startsWith("image/") && file.sha256.toLowerCase() === primaryFile.sha256Hash.toLowerCase()) {
      shown = file;
      artFromIpfs = true;
    }
  }
  if (!shown && previewFile) {
    const preview = await readVerifiedFile({ fileId: previewFile.fileId, maxBytes: 16_384n, expectedSha256: previewFile.sha256Hash });
    shown = preview?.mimeType.startsWith("image/") ? preview : null;
  }
  return { title, description, image: shown ? mediaDataUrl(shown.bytes, shown.mimeType) : null, artStored, artOffChain, artFromIpfs };
}

/** The title and description a stored record gives; neither when it is missing or is not JSON. */
function recordText(bytes: Uint8Array | undefined): { title: string | null; description: string | null } {
  if (!bytes) return { title: null, description: null };
  try {
    const json = JSON.parse(new TextDecoder().decode(bytes)) as { name?: unknown; description?: unknown };
    return {
      title: typeof json.name === "string" ? json.name : null,
      description: typeof json.description === "string" && json.description.trim() !== "" ? json.description : null,
    };
  } catch {
    return { title: null, description: null };
  }
}

/** Whether every byte of a file is in the content store. A failed read counts as stored: only a clear "no" is reported. */
async function isFileStored(fileId: Hex): Promise<boolean> {
  const complete = await getStreamClient()
    .readContract({ address: getStreamInstance().addresses.contentStore, abi: contentStoreAbi, functionName: "isComplete", args: [fileId] })
    .catch(() => null);
  return complete !== false;
}

/** An Independent work waiting for a collaborator's consent, with the rate and contract the consent is for. */
export interface ConsentRequest extends PendingStart {
  /** The approved royalty rate on resales (out of 100,000), read when the request was found. */
  readonly royaltyRate: number;
  /** The contract's own name (ERC-721 `name`), shown beside its address; empty if it has none. */
  readonly contractName: string;
}

/**
 * Whether the registry would mint this item in this contract for its lead:
 * the contract is listed, the lead's address as a number is the listing's
 * artist ID (`_checkParties`: `uint160(parties[0].account) == artistId`), and
 * that account can act now (not frozen, no replacement pending). Anyone with a
 * listed contract can approve any item hash in it, so a request from another
 * contract is not shown. A failed read throws: the page shows an error rather
 * than silently dropping a request.
 */
async function leadOwnsContract(token: Address, lead: Address): Promise<boolean> {
  const client = getStreamClient();
  const listing = await client.readContract({
    address: getStreamInstance().addresses.independentRegistry,
    abi: independentRegistryAbi,
    functionName: "listingOf",
    args: [token],
  });
  if (listing.status !== LISTING_ACTIVE || listing.artistId !== BigInt(lead)) return false;
  const authority = await client.readContract({
    address: getStreamInstance().addresses.accounts,
    abi: accountsAbi,
    functionName: "activeAuthorityOf",
    args: [listing.artistId],
  });
  return !isAddressEqual(authority, zeroAddress);
}

/**
 * Independent works waiting for this wallet's consent: approved, not minted,
 * in a listed contract of the lead's own, naming the wallet as a
 * collaborator, with no consent of its stored yet for the approved rate.
 */
export async function findConsentRequests(viewer: Address): Promise<ConsentRequest[]> {
  const instance = getStreamInstance();
  const client = getStreamClient();
  const manifests = await scanLogs({ address: instance.addresses.contentStore, event: MANIFEST_REGISTERED });
  const files = manifests.filter((log) => log.args.mimeType === START_FILE_MIME && log.args.length <= 8_192n);
  const decoded = await Promise.all(
    files.map(async (log) => {
      const data = await client
        .readContract({ address: instance.addresses.contentStore, abi: contentStoreAbi, functionName: "read", args: [log.args.fileId, 0n, log.args.length] })
        .catch(() => null);
      return data ? decodeStartFile(data) : null;
    })
  );
  const mine = decoded.filter(
    (entry): entry is PendingStart =>
      !!entry && entry.item.parties.slice(1).some((party) => isAddressEqual(party.account, viewer))
  );
  const consentFiles = mine.length > 0 ? await readConsentFiles() : [];
  const open = await Promise.all(
    mine.map(async (entry): Promise<ConsentRequest | null> => {
      // Registry reads answer for any token address, so a failure here is the RPC: it throws.
      const approval = await client.readContract({
        address: instance.addresses.independentRegistry,
        abi: independentRegistryAbi,
        functionName: "itemOf",
        args: [entry.token, entry.itemHash],
      });
      if (!approval.approved || approval.used) return null;
      if (!(await leadOwnsContract(entry.token, entry.item.parties[0]!.account))) return null;
      const { missing } = await gatherConsents(entry.token, entry.item, approval.royaltyRate, consentFiles);
      if (!missing.some((account) => isAddressEqual(account, viewer))) return null;
      const contractName = await client.readContract({ address: entry.token, abi: streamAbi, functionName: "name" }).catch(() => "");
      return { ...entry, royaltyRate: approval.royaltyRate, contractName };
    })
  );
  // The same item may be approved in more than one contract: one request per contract.
  const seen = new Set<string>();
  return open.filter((entry): entry is ConsentRequest => {
    if (!entry) return false;
    const key = `${entry.token.toLowerCase()}:${entry.itemHash}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
