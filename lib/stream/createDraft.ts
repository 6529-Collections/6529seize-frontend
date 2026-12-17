import { getAddress, isAddress } from "viem";

import type { ArtStorage } from "./artStorage";
import { parseShare, type Collaborator, type CollaboratorDraft } from "./collaborators";

/**
 * The create form's draft and its checks, kept free of React so they can be
 * tested on their own.
 */

/** Keep IPFS eligibility independent of the compressed on-chain copy. */
export function draftMedia(
  prepared: Pick<DraftMedia, "bytes" | "mimeType"> | null,
  original: DraftMedia["original"]
): DraftMedia | null {
  if (prepared) return { ...prepared, original };
  return original ? { bytes: original.bytes, mimeType: original.mimeType, original, ipfsOnly: true } : null;
}

/** Does any image require the IPFS path? Never substitute its original for an on-chain copy. */
export function requiresIpfs(draft: Pick<Draft, "media" | "moreWorks">): boolean {
  return !!draft.media?.ipfsOnly || draft.moreWorks.some((work) => work.media?.ipfsOnly);
}

/** A picked image. */
export interface DraftMedia {
  /** The image as it is stored on chain: the file itself, or a copy shrunk to fit. */
  readonly bytes: Uint8Array;
  readonly mimeType: string;
  /** The original can be uploaded but no copy fit the on-chain size bound. */
  readonly ipfsOnly?: boolean;
  /** The file as it was picked, kept when IPFS can take it as it is (`ipfsCanTake`). */
  readonly original?: { readonly bytes: Uint8Array; readonly mimeType: string; readonly name: string } | undefined;
}

export interface Draft {
  readonly media: DraftMedia | null;
  /** Where the art is stored. A file IPFS cannot take is stored on chain whatever this says. */
  readonly storage: ArtStorage;
  readonly title: string;
  readonly description: string;
  readonly artistName: string;
  readonly royalty: string;
  readonly editions: boolean;
  readonly cap: string;
  /** "cc0" (the default) or "other": another license, named by its SPDX ID, with its text. */
  readonly license: "cc0" | "other";
  readonly spdxId: string;
  readonly licenseText: string;
  /** Also store a small preview image made from the art, for the on-chain renderer. */
  readonly preview: boolean;
  /** Credited collaborators on a 6529 Stream work, each with a share of the artist portion. */
  readonly collaborators: readonly CollaboratorDraft[];
  /** 6529 Stream: sign the start now and let anyone start the sale later. */
  readonly shelve: boolean;
  /** 6529 Stream: more works in the same package, each with its own art, title and description. */
  readonly moreWorks: readonly { readonly media: Draft["media"]; readonly title: string; readonly description: string }[];
}

/**
 * Whether the collaborators typed are usable: each a wallet address and a share
 * above 0 (up to three decimals), no address twice, together under 100%. The
 * lead's own address is refused when the run starts (it is not known here).
 */
export function collaboratorsReady(collaborators: readonly CollaboratorDraft[]): boolean {
  let total = 0;
  const seen = new Set<string>();
  for (const entry of collaborators) {
    const share = parseShare(entry.percent);
    const address = entry.address.trim().toLowerCase();
    if (share === null || !isAddress(address) || seen.has(address)) return false;
    seen.add(address);
    total += share;
  }
  return total < 100_000;
}

/** A license text is stored as one file; at this size it fills at most two content-store chunks of 24,575 bytes. */
export const MAX_LICENSE_TEXT_BYTES = 24_576;

/**
 * An SPDX ID the contracts accept for another license: 1 to 64 characters of
 * letters, digits, ".", "+" and "-" (SpdxId.sol). CC0 is chosen with the CC0
 * option instead (the contracts tie it to their own CC0 text).
 */
export function parseSpdxId(value: string): string | null {
  const id = value.trim();
  if (id.length === 0 || id.length > 64) return null;
  const allowed = (character: string) =>
    (character >= "a" && character <= "z") ||
    (character >= "A" && character <= "Z") ||
    (character >= "0" && character <= "9") ||
    character === "." ||
    character === "+" ||
    character === "-";
  if (![...id].every(allowed)) return null;
  if (id.toLowerCase().startsWith("cc0")) return null;
  return id;
}

/** Whether the license part of the form is complete: CC0, or a valid SPDX ID with its text. */
export function licenseReady(draft: Pick<Draft, "license" | "spdxId" | "licenseText">): boolean {
  if (draft.license === "cc0") return true;
  const bytes = new TextEncoder().encode(draft.licenseText.trim()).length;
  return parseSpdxId(draft.spdxId) !== null && bytes > 0 && bytes <= MAX_LICENSE_TEXT_BYTES;
}

/** The largest edition cap the contracts take (uint32). */
const MAX_CAP = 4_294_967_295;

/** The edition cap typed: empty is 0 (no cap); otherwise a whole number from 1 below the uint32 limit. */
export function parseCap(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed === "") return 0;
  if (!/^\d+$/.test(trimmed)) return null;
  const number = Number(trimmed);
  return number > 0 && number < MAX_CAP ? number : null;
}

/** Royalty on resales typed in percent (0 to 25), as a rate out of 100,000. */
export function parseRoyalty(value: string): number | null {
  const trimmed = value.trim().replace(",", ".");
  // Digits and at most one decimal point; Number() alone would also take "1e1" or "0x5".
  const [whole = "", fraction = "", ...rest] = trimmed.split(".");
  const digits = (part: string) => [...part].every((character) => character >= "0" && character <= "9");
  if (rest.length > 0 || whole === "" || !digits(whole) || !digits(fraction)) return null;
  if (trimmed.includes(".") && fraction === "") return null;
  const number = Number(trimmed);
  if (number < 0 || number > 25) return null;
  return Math.round(number * 1000);
}

/** Whether the form can go to review: art, a title, a valid cap, and (Independent) a valid royalty. */
export function draftReady(draft: Draft, curated: boolean): boolean {
  if (draft.storage === "onchain" && requiresIpfs(draft)) return false;
  const capValid = !draft.editions || parseCap(draft.cap) !== null;
  const base =
    !!draft.media &&
    draft.title.trim().length > 0 &&
    capValid &&
    licenseReady(draft) &&
    collaboratorsReady(draft.collaborators) &&
    draft.moreWorks.every((work) => !!work.media && work.title.trim().length > 0);
  return curated ? base : base && parseRoyalty(draft.royalty) !== null;
}

/**
 * The file each work sends to IPFS, in package order (the main work first):
 * the file as picked when the draft stores art on IPFS and IPFS can take it,
 * else null (that work's art goes on chain).
 */
export function worksForIpfs(draft: Pick<Draft, "storage" | "media" | "moreWorks">): (NonNullable<DraftMedia["original"]> | null)[] {
  return [draft.media, ...draft.moreWorks.map((work) => work.media)].map((media) =>
    draft.storage === "ipfs" ? (media?.original ?? null) : null
  );
}

/**
 * True once art is picked and IPFS can take none of it (an SVG, or a file
 * above the limit): whatever the draft's choice, all of it goes on chain.
 */
export function artOnChainOnly(draft: Pick<Draft, "media" | "moreWorks">): boolean {
  const picked = [draft.media, ...draft.moreWorks.map((work) => work.media)].flatMap((media) => (media ? [media] : []));
  return picked.length > 0 && picked.every((media) => !media.original);
}

/** The draft's collaborators as a run takes them (the form only lets valid ones through). */
export function collaboratorsOf(draft: Pick<Draft, "collaborators">): Collaborator[] {
  return draft.collaborators.flatMap((entry) => {
    const share = parseShare(entry.percent);
    const address = entry.address.trim();
    return share !== null && isAddress(address) ? [{ account: getAddress(address), share }] : [];
  });
}
