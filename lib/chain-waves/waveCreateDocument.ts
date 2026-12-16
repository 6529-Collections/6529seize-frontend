import type { Hex } from "viem";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import { docBytes, docCid } from "./docs";

/**
 * A new wave's document (docClass 3), as the 6529 Network keeps it by its
 * CID and 6529.io's mirror reads it (`parseWaveDocument`): canonical JSON
 * and a newline. A key the form doesn't set is left out, never null; the
 * mirror reads a missing key as 6529.io's default. `replies`,
 * `slow_mode_cooldown_ms`, `legacy_id` and `serial_no` are never written.
 */

/** A wave's name, in UTF-16 code units, as 6529.io's create schema takes it. */
const MAX_WAVE_NAME_LENGTH = 250;
/** The mirror reads a wave document of at most 1 MiB. */
const MAX_WAVE_DOCUMENT_BYTES = 1_048_576;

const WAVE_NAME_WORDS = "A wave's name has 1 to 250 characters.";
const DESCRIPTION_PLAIN_WORDS =
  "A new wave's description can hold text and media only. Remove the title, mentions, quoted posts, NFT links and attachments, then try again.";
const TOO_LARGE =
  "This description is too long for the 6529 Network. Shorten it and try again.";

const refuse = (sentence: string): never => {
  throw new ChainOperationError("rejected", sentence);
};

/** One part of the description: its text, and its uploaded media. */
export interface WaveDocumentPart {
  readonly content: string | null;
  readonly media: readonly {
    readonly url: string;
    readonly mime_type: string;
  }[];
}

/**
 * The description as the form has it, before or after its media are
 * uploaded: only what a new wave's document can hold is allowed.
 */
interface DescriptionDraft {
  readonly title?: string | null | undefined;
  readonly parts: readonly {
    readonly content?: string | null | undefined;
    readonly quoted_drop?: unknown;
    readonly attachments?: readonly unknown[] | undefined;
    readonly uploaded_attachments?: readonly unknown[] | undefined;
    readonly mentioned_groups?: readonly unknown[] | undefined;
  }[];
  readonly referenced_nfts?: readonly unknown[] | undefined;
  readonly mentioned_users?: readonly unknown[] | undefined;
  readonly mentioned_waves?: readonly unknown[] | undefined;
  readonly mentioned_groups?: readonly unknown[] | undefined;
  readonly metadata?: readonly unknown[] | undefined;
}

const some = (list: readonly unknown[] | undefined): boolean =>
  (list?.length ?? 0) > 0;

/**
 * Refuses a description with more than text and media. The mirror writes
 * the description drop with no mention, quote, NFT link, attachment or
 * metadata list, so a mention would show as its raw markup; a title has no
 * place in a wave's description.
 */
export function assertPlainDescription(drop: DescriptionDraft): void {
  if (
    (drop.title?.trim() ?? "") !== "" ||
    some(drop.referenced_nfts) ||
    some(drop.mentioned_users) ||
    some(drop.mentioned_waves) ||
    some(drop.mentioned_groups) ||
    some(drop.metadata) ||
    drop.parts.some(
      (part) =>
        (part.quoted_drop !== null && part.quoted_drop !== undefined) ||
        some(part.attachments) ||
        some(part.uploaded_attachments) ||
        some(part.mentioned_groups)
    )
  ) {
    refuse(DESCRIPTION_PLAIN_WORDS);
  }
}

/** The name as the document keeps it: trimmed, 1 to 250 characters. */
export function checkedWaveName(name: string): string {
  const trimmed = name.trim();
  if (trimmed === "" || trimmed.length > MAX_WAVE_NAME_LENGTH) {
    return refuse(WAVE_NAME_WORDS);
  }
  return trimmed;
}

/**
 * The document of a new chat wave. Always: `v`, `kind`, `name`,
 * `description` (each part's `content` left out when empty, `media` always
 * a list), `chat` (`enabled`, `links_disabled`),
 * `admin_drop_deletion_enabled` and `created_at` (ms). Only when set:
 * `picture`, `parent_wave` (the parent's 6529.io id) and `metadata` (the
 * display settings, `{data_key: data_value}`).
 */
export function newWaveDocument(input: {
  readonly name: string;
  readonly picture: string | null;
  readonly description: readonly WaveDocumentPart[];
  readonly chatEnabled: boolean;
  readonly linksDisabled: boolean;
  readonly adminDropDeletionEnabled: boolean;
  readonly parentWave: string | null;
  readonly metadata: Readonly<Record<string, string>> | null;
  readonly createdAt: number;
}): { readonly bytes: Uint8Array; readonly cid: Hex } {
  const description = input.description.map((part) => ({
    ...(part.content !== null && part.content.trim() !== ""
      ? { content: part.content }
      : {}),
    media: part.media.map((media) => ({
      mime_type: media.mime_type,
      url: media.url,
    })),
  }));
  const metadata =
    input.metadata !== null && Object.keys(input.metadata).length > 0
      ? input.metadata
      : null;
  const bytes = docBytes({
    v: 1,
    kind: "wave",
    name: checkedWaveName(input.name),
    description,
    chat: {
      enabled: input.chatEnabled,
      links_disabled: input.linksDisabled,
    },
    admin_drop_deletion_enabled: input.adminDropDeletionEnabled,
    created_at: input.createdAt,
    ...(input.picture !== null && input.picture !== ""
      ? { picture: input.picture }
      : {}),
    ...(input.parentWave !== null && input.parentWave !== ""
      ? { parent_wave: input.parentWave }
      : {}),
    ...(metadata !== null ? { metadata } : {}),
  });
  if (bytes.length > MAX_WAVE_DOCUMENT_BYTES) {
    refuse(TOO_LARGE);
  }
  return { bytes, cid: docCid(bytes) };
}
