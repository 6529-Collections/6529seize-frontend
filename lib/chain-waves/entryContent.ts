import type { ApiDrop } from "@/generated/models/ApiDrop";
import { chainGateway } from "@/lib/chain-identity/gateway";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import { docCid } from "./docs";
import { entryFieldsOfStoredManifest, type EntryFields } from "./entryManifest";
import type { ChainEntry } from "./gateway";

/**
 * An entry version's content as the 6529 Network keeps it, and whether a
 * drop on 6529.io shows it. An edit shows on the entry's first drop once
 * the backend writes the edit into the first drop, some time after its
 * block is final. Until then the drop still shows an older version: an
 * edit filled in from it would undo the last one.
 */

const UNREAD =
  "This entry's latest version couldn't be read from the 6529 Network.";

const lower = (value: string): string => value.toLowerCase();

/**
 * The entry fields of an entry version: its manifest, read from the
 * gateway's document store under the version's contentCid. The bytes must
 * hash to that CID, so a gateway can't stand other content in.
 */
export async function readEntryFields(
  entry: ChainEntry,
  signal?: AbortSignal
): Promise<EntryFields> {
  const cid = entry.contentCid;
  if (typeof cid !== "string" || !/^0x[0-9a-fA-F]+$/.test(cid)) {
    throw new ChainOperationError("rejected", UNREAD);
  }
  const bytes = await chainGateway.getDoc(cid, signal);
  if (lower(docCid(bytes)) !== lower(cid)) {
    // Other content than the version's: read as unreadable.
    throw new ChainOperationError("draft_mismatch", UNREAD);
  }
  const fields = entryFieldsOfStoredManifest(bytes);
  if (fields === null) {
    throw new ChainOperationError("rejected", UNREAD);
  }
  return fields;
}

type Loose = Readonly<Record<string, unknown>>;

const asRecord = (value: unknown): Loose =>
  typeof value === "object" && value !== null ? (value as Loose) : {};

const asList = (value: unknown): readonly unknown[] =>
  Array.isArray(value) ? value : [];

/** Text as both sides write it: an empty string is no text. */
const asText = (value: unknown): string | null =>
  typeof value === "string" && value !== "" ? value : null;

/**
 * A title or a metadata key or value as 6529.io stores an entry's: its
 * create-drop validation trims it, and a title left empty is no title.
 */
const asStored = (value: unknown): string | null =>
  asText(typeof value === "string" ? value.trim() : value);

/**
 * A part as 6529.io lists an entry's: its words, its media and the drop it
 * quotes. Attached files are left out, since 6529.io lists none for an
 * entry on the 6529 Network.
 */
const partKey = (value: unknown): string => {
  const part = asRecord(value);
  const quoted =
    part["quoted_drop"] === null || part["quoted_drop"] === undefined
      ? null
      : asRecord(part["quoted_drop"]);
  return JSON.stringify([
    asText(part["content"]),
    asList(part["media"]).map((media) => [
      asText(asRecord(media)["url"]),
      asText(asRecord(media)["mime_type"]),
    ]),
    quoted === null
      ? null
      : [asText(quoted["drop_id"]), quoted["drop_part_id"] ?? null],
  ]);
};

/** The metadata rows as 6529.io stores them, in any order. */
const metadataKeys = (value: unknown): string[] =>
  asList(value)
    .map((row) =>
      JSON.stringify([
        asStored(asRecord(row)["data_key"]),
        asStored(asRecord(row)["data_value"]),
      ])
    )
    .sort((a, b) => (a < b ? -1 : Number(a > b)));

/**
 * The NFTs referred to, as 6529.io stores an entry's, in any order: the
 * contract in lowercase, the token and the name exactly as given, and a
 * repeat of all three dropped. No list is an empty one. An item it would
 * refuse to store keeps its own form, so no drop matches it.
 */
const nftKeys = (value: unknown): string[] =>
  [
    ...new Set(
      asList(value).map((item) => {
        const nft = asRecord(item);
        const contract = nft["contract"];
        return JSON.stringify([
          typeof contract === "string" ? lower(contract) : contract,
          nft["token"],
          nft["name"],
        ]);
      })
    ),
  ].sort((a, b) => (a < b ? -1 : Number(a > b)));

const sameList = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((item, index) => item === b[index]);

/**
 * Whether the drop shows this content, compared as 6529.io stores it: the
 * same title, the same parts (words, media, quoted drop) in order, the
 * same metadata rows and the same referenced NFTs. These are what an edit
 * form fills in from the drop; a drop that differs in any of them shows
 * another version.
 */
export function dropShowsEntry(drop: ApiDrop, fields: EntryFields): boolean {
  return (
    asStored(fields["title"]) === asStored(drop.title) &&
    sameList(asList(fields["parts"]).map(partKey), drop.parts.map(partKey)) &&
    sameList(metadataKeys(fields["metadata"]), metadataKeys(drop.metadata)) &&
    sameList(nftKeys(fields["referenced_nfts"]), nftKeys(drop.referenced_nfts))
  );
}
