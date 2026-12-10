import { EDIT_WORDS } from "@/components/chain-waves/chainEntryEditWords";
import type { SelectableIdentityOption } from "@/components/utils/input/profile-search/getSelectableIdentity";
import type { CreateDropConfig } from "@/entities/IDrop";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import {
  isDropPartWithinLimits,
  MAX_DROP_STORM_UTF16_UNITS,
} from "@/helpers/waves/drop-content-limits";
import { IDENTITY_SUBMISSION_METADATA_KEY } from "@/helpers/waves/identity-submission-metadata";
import { type keptEntryParts, wordsSent } from "@/lib/chain-waves/entryEdit";
import { resolveLatestEntry } from "@/lib/chain-waves/entryGateway";
import type { EntryFields } from "@/lib/chain-waves/entryManifest";
import { assertOpenedOn } from "@/lib/chain-waves/entryWriters";
import type { Hex } from "viem";
import { COMPETITION_BUTTON } from "./CompetitionState";

/**
 * An edit of the author's own entry on the 6529 Network (rule version 16),
 * in this form: the entry as it stands fills it in, and its media stay
 * unless the author replaces them.
 */
export interface CompetitionEntryEdit {
  /** The drop the entry is, showing its latest version. */
  readonly drop: ApiDrop;
  /**
   * The entry version the drop showed when the form opened: the edit
   * signs nothing once a later version replaced it.
   */
  readonly openedOn: Hex;
  /**
   * The content of the version the form opened on, as the 6529 Network
   * keeps it: the edit keeps its attached files, which the drop doesn't
   * list.
   */
  readonly latest: EntryFields;
  /** Whole minutes of the edit window left. */
  readonly minutesLeft: number;
  /**
   * Once a block holds the edit and 6529.io's index has likely read it.
   * The drop shows it once the backend writes the edit into the first drop.
   */
  readonly onEdited: () => void;
}

/** The editor's starting content: the entry's words, quotes and references. */
export function editorStartOf(
  drop: ApiDrop,
  keptMetadata: CreateDropConfig["metadata"]
): CreateDropConfig {
  return {
    title: drop.title,
    parts: drop.parts.map((part) => ({
      content: part.content,
      quoted_drop: part.quoted_drop
        ? {
            drop_id: part.quoted_drop.drop_id,
            drop_part_id: part.quoted_drop.drop_part_id,
          }
        : null,
      media: [],
    })),
    referenced_nfts: drop.referenced_nfts.map((nft) => ({
      contract: nft.contract,
      token: nft.token,
      name: nft.name,
    })),
    mentioned_users: drop.mentioned_users.map((user) => ({
      mentioned_profile_id: user.mentioned_profile_id,
      handle_in_content: user.handle_in_content,
    })),
    mentioned_waves: drop.mentioned_waves.map((mention) => ({
      wave_name_in_content: mention.wave_name_in_content,
      wave_id: mention.wave_id,
    })),
    metadata: keptMetadata,
    signature: null,
  };
}

/**
 * Whether the words an edit sends keep a drop's size limits, as the editor
 * checks a new entry's: each part's, and the drop's in all. `now` holds
 * each part's words as the editor has them; a part the author left as it
 * was sends the entry's own words instead (wordsSent). The entry's kept
 * media stand in only for the words or file a new entry needs, never for
 * these limits.
 */
export function editWithinDropLimits(
  now: readonly string[],
  drop: ApiDrop,
  start: readonly string[] | null | undefined
): boolean {
  const words = wordsSent(drop, start ?? null, now);
  const total = words.reduce((sum, content) => sum + content.length, 0);
  return (
    words.every(isDropPartWithinLimits) && total <= MAX_DROP_STORM_UTF16_UNITS
  );
}

/**
 * Throws the chain's STALE_VERSION once a version other than the one the
 * form opened on is the latest: an edit made elsewhere since. The form
 * checks it before anything is uploaded or signed.
 */
export async function assertNoEditSince(
  edit: CompetitionEntryEdit
): Promise<void> {
  assertOpenedOn(await resolveLatestEntry(edit.drop.id), edit.openedOn);
}

/** The nominee an entry names in its metadata, as the identity search shows one. */
export function nomineeOf(drop: ApiDrop): SelectableIdentityOption | null {
  const row = drop.metadata.find(
    (item) => item.data_key === IDENTITY_SUBMISSION_METADATA_KEY
  );
  if (!row?.data_value) return null;
  const resolved = row.resolved_profile ?? null;
  return {
    value: row.data_value,
    label: resolved?.handle ?? row.data_value,
    secondaryLabel: null,
    avatarUrl: resolved?.pfp ?? null,
    profileId: resolved?.id ?? null,
  };
}

/**
 * What an edit keeps: the entry's current media, with a plain choice to
 * replace them (a new file added below replaces them too), and its
 * attached files, which stay either way.
 */
export function KeptMediaChoice({
  kept,
  replacing,
  disabled,
  onReplace,
  onKeep,
}: {
  readonly kept: ReturnType<typeof keptEntryParts>;
  readonly replacing: boolean;
  readonly disabled: boolean;
  readonly onReplace: () => void;
  readonly onKeep: () => void;
}) {
  const media = kept.flatMap((part) => part.media);
  const files = kept.reduce((sum, part) => sum + part.attachments.length, 0);
  const shownMedia = replacing ? [] : media;
  return (
    <div className="tw-space-y-2 tw-rounded-lg tw-border tw-border-solid tw-border-iron-800 tw-p-3">
      {media.length > 0 && (
        <p className="tw-m-0 tw-text-sm tw-text-iron-300">
          {replacing ? EDIT_WORDS.mediaReplacing : EDIT_WORDS.mediaKept}
        </p>
      )}
      {(shownMedia.length > 0 || files > 0) && (
        <ul className="tw-m-0 tw-flex tw-list-none tw-flex-wrap tw-gap-2 tw-p-0">
          {shownMedia.map((item) => (
            <li key={item.url}>
              <a
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="tw-text-sm tw-text-primary-400"
              >
                {EDIT_WORDS.mediaLink(item.mime_type)}
              </a>
            </li>
          ))}
          {files > 0 && (
            <li className="tw-text-sm tw-text-iron-400">
              {EDIT_WORDS.filesKept(files)}
            </li>
          )}
        </ul>
      )}
      {media.length > 0 && (
        <button
          type="button"
          className={COMPETITION_BUTTON}
          disabled={disabled}
          onClick={replacing ? onKeep : onReplace}
        >
          {replacing ? EDIT_WORDS.keepMedia : EDIT_WORDS.replaceMedia}
        </button>
      )}
    </div>
  );
}
