import { filterValidDropUploadFiles } from "@/services/uploads/dropUploadValidation";
import { getDropMediaUploadPurpose } from "@/services/uploads/mediaUploadPurpose";
import { DEFAULT_LOCALE, type SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import type {
  CreateDropConfig,
  CreateDropPart,
  MentionedUser,
  MentionedWave,
  ReferencedNft,
} from "@/entities/IDrop";
import type { AppToastInput } from "@/components/utils/toast/AppToast";
import type { ApiCreateDropPollRequest } from "@/generated/models/ApiCreateDropPollRequest";
import type { ApiDropGroupMention } from "@/generated/models/ApiDropGroupMention";
import type { ApiDropMentionedUser } from "@/generated/models/ApiDropMentionedUser";
import { ApiDropType } from "@/generated/models/ApiDropType";
import type { ApiMediaUploadPurpose } from "@/generated/models/ApiMediaUploadPurpose";
import type { ApiMentionedWave } from "@/generated/models/ApiMentionedWave";
import { ApiWaveMetadataType } from "@/generated/models/ApiWaveMetadataType";
import { MAX_DROP_UPLOAD_FILES } from "@/helpers/Helpers";
import {
  MAX_DROP_STORM_UTF16_UNITS,
  isDropPartWithinLimits,
} from "@/helpers/waves/drop-content-limits";
import { getMentionedGroupsFromParts } from "@/helpers/waves/drop-group-mentions";
import {
  ActiveDropAction,
  type ActiveDropState,
} from "@/types/dropInteractionTypes";
import type React from "react";
import {
  hasCurrentDropPartContent,
  shouldUseInitialDropConfig,
} from "../utils/createDropContentSubmission";
import type {
  CreateDropMetadataType,
  MutableCurrentRef,
  ScopedValueState,
} from "./types";

const getFileIdentity = (file: File): string =>
  [file.name, file.size, file.type, file.lastModified].join(":");

let fallbackDropPartClientId = 0;

const createDropPartClientId = (): string => {
  if (
    globalThis.crypto !== undefined &&
    typeof globalThis.crypto.randomUUID === "function"
  ) {
    return globalThis.crypto.randomUUID();
  }

  fallbackDropPartClientId += 1;
  return `wave-drop-part-${Date.now()}-${fallbackDropPartClientId}`;
};

export const normalizeIdentityValue = (identity: string | null | undefined) =>
  identity?.trim().toLowerCase() ?? null;

const isMetadataValuePresent = (value: string | number | null): boolean => {
  if (value === null) {
    return false;
  }

  if (typeof value === "string") {
    return value.trim().length > 0;
  }

  return true;
};

export const hasMetadataContent = (
  metadata: CreateDropMetadataType[]
): boolean => metadata.some((item) => isMetadataValuePresent(item.value));

export const getMetadataNameErrors = (
  metadata: CreateDropMetadataType[],
  locale: SupportedLocale
): Record<string, string> =>
  Object.fromEntries(
    metadata
      .filter((item) => !item.key.trim() && isMetadataValuePresent(item.value))
      .map((item) => [item.id, t(locale, "waves.metadata.missingName")])
  );

const hasSubmissionContent = ({
  markdown,
  files,
  parts,
  hasMetadata,
  hasPoll,
}: {
  readonly markdown: string | null;
  readonly files: File[];
  readonly parts: CreateDropPart[];
  readonly hasMetadata: boolean;
  readonly hasPoll: boolean;
}): boolean => {
  if (markdown && markdown.trim().length > 0) {
    return true;
  }

  if (files.length > 0) {
    return true;
  }

  if (parts.length > 0) {
    return true;
  }

  if (hasMetadata) {
    return true;
  }

  return hasPoll;
};

const getCanSubmitStorm = (markdown: string | null): boolean =>
  (markdown?.length ?? 0) <= 240;

export const canSubmitDrop = ({
  markdown,
  files,
  parts,
  hasMetadata,
  hasValidPoll,
  hasPoll = hasValidPoll,
  hasPendingInlineImageUpload,
  hasMetadataValidationErrors,
  hasPollValidationError,
}: {
  readonly markdown: string | null;
  readonly files: File[];
  readonly parts: CreateDropPart[];
  readonly hasMetadata: boolean;
  readonly hasValidPoll: boolean;
  readonly hasPoll?: boolean;
  readonly hasPendingInlineImageUpload: boolean;
  readonly hasMetadataValidationErrors: boolean;
  readonly hasPollValidationError: boolean;
}): boolean =>
  hasSubmissionContent({
    markdown,
    files,
    parts,
    hasMetadata,
    hasPoll: hasValidPoll,
  }) &&
  (!hasPoll || (markdown?.trim().length ?? 0) > 0) &&
  !hasPendingInlineImageUpload &&
  !hasMetadataValidationErrors &&
  !hasPollValidationError &&
  !!(parts.length ? getCanSubmitStorm(markdown) : true);

const getIsDropLimit = (
  drop: CreateDropConfig | null,
  markdown: string | null
): boolean =>
  (drop?.parts.reduce(
    (acc, part) => acc + (part.content?.length ?? 0),
    markdown?.length ?? 0
  ) ?? 0) > MAX_DROP_STORM_UTF16_UNITS;

export const canAddDropPart = ({
  markdown,
  files,
  drop,
  hasPendingInlineImageUpload,
}: {
  readonly markdown: string | null;
  readonly files: File[];
  readonly drop: CreateDropConfig | null;
  readonly hasPendingInlineImageUpload: boolean;
}): boolean =>
  ((markdown?.trim().length ?? 0) > 0 || files.length > 0) &&
  isDropPartWithinLimits(markdown ?? "") &&
  !hasPendingInlineImageUpload &&
  !getIsDropLimit(drop, markdown);

export const canSubmitComposerAction = ({
  canAddPart,
  canSubmit,
  editingPartIndex,
  hasMissingRequirements,
  isStormMode,
}: {
  readonly canAddPart: boolean;
  readonly canSubmit: boolean;
  readonly editingPartIndex: number | null;
  readonly hasMissingRequirements: boolean;
  readonly isStormMode: boolean;
}): boolean =>
  isStormMode && (editingPartIndex !== null || canAddPart)
    ? canAddPart
    : canSubmit && !hasMissingRequirements;

const ensurePartsWithFallback = (
  parts: CreateDropPart[],
  shouldAddPlaceholder: boolean
): CreateDropPart[] => {
  if (parts.length > 0 || !shouldAddPlaceholder) {
    return parts;
  }

  return [
    {
      content: null,
      quoted_drop: null,
      media: [],
    },
  ];
};

const getPartMentions = (
  markdown: string | null,
  mentionedUsers: Omit<MentionedUser, "current_handle">[]
) => {
  return mentionedUsers.filter((user) =>
    markdown?.includes(`@[${user.handle_in_content}]`)
  );
};

const getUpdatedMentions = (
  partMentions: Omit<MentionedUser, "current_handle">[],
  existingMentions: ApiDropMentionedUser[]
) => {
  const notAddedMentions = partMentions.filter(
    (mention) =>
      !existingMentions.some(
        (existing) =>
          existing.mentioned_profile_id === mention.mentioned_profile_id
      )
  );
  return [...existingMentions, ...notAddedMentions];
};

const referencesNft = (markdown: string | null, nft: ReferencedNft) =>
  markdown?.includes(`$[${nft.name}]`);

const getUpdatedNfts = (
  partNfts: ReferencedNft[],
  existingNfts: ReferencedNft[]
) => {
  const notAddedNfts = partNfts.filter(
    (nft) =>
      !existingNfts.some(
        (existing) =>
          existing.contract === nft.contract && existing.token === nft.token
      )
  );
  return [...existingNfts, ...notAddedNfts];
};

const getPartWaves = (
  markdown: string | null,
  mentionedWaves: MentionedWave[]
) =>
  mentionedWaves.filter((wave) =>
    markdown?.includes(`#[${wave.wave_name_in_content}]`)
  );

const getUpdatedWaves = (
  partWaves: MentionedWave[],
  existingWaves: ApiMentionedWave[]
) => {
  const notAddedWaves = partWaves.filter(
    (wave) =>
      !existingWaves.some((existing) => existing.wave_id === wave.wave_id)
  );
  return [...existingWaves, ...notAddedWaves];
};

type HandleDropPartResult = {
  updatedMentions: ApiDropMentionedUser[];
  updatedNfts: ReferencedNft[];
  updatedWaves: ApiMentionedWave[];
  updatedMarkdown: string;
};

export const handleDropPart = ({
  markdown,
  existingMentions,
  existingNfts,
  existingWaves,
  mentionedUsers,
  referencedNfts,
  mentionedWaves,
}: {
  readonly markdown: string | null;
  readonly existingMentions: ApiDropMentionedUser[];
  readonly existingNfts: ReferencedNft[];
  readonly existingWaves: ApiMentionedWave[];
  readonly mentionedUsers: Omit<MentionedUser, "current_handle">[];
  readonly referencedNfts: ReferencedNft[];
  readonly mentionedWaves: MentionedWave[];
}): HandleDropPartResult => {
  const partMentions = getPartMentions(markdown, mentionedUsers);
  const updatedMentions = getUpdatedMentions(partMentions, existingMentions);

  const partNfts = referencedNfts.filter((nft) => referencesNft(markdown, nft));
  const updatedNfts = getUpdatedNfts(partNfts, existingNfts);

  const partWaves = getPartWaves(markdown, mentionedWaves);
  const updatedWaves = getUpdatedWaves(partWaves, existingWaves);

  const updatedMarkdown = markdown ?? "";

  return {
    updatedMentions,
    updatedNfts,
    updatedWaves,
    updatedMarkdown,
  };
};

export const getReplyTo = (activeDrop: ActiveDropState | null) => {
  if (activeDrop?.action === ActiveDropAction.REPLY) {
    return {
      drop_id: activeDrop.drop.id,
      drop_part_id: activeDrop.partId,
    };
  }
  return undefined;
};

/**
 * The purpose of media added to the composer in its current mode. It is fixed
 * when a file is prepared (drop mode, reply or not), while submission works
 * the purpose out again from the final drop request. If the user switches
 * between drop mode and a reply after adding a file, the prepared upload no
 * longer matches and is deliberately uploaded again with the right purpose.
 */
export const getComposerMediaUploadPurpose = (
  isDropMode: boolean,
  activeDrop: ActiveDropState | null
): ApiMediaUploadPurpose =>
  getDropMediaUploadPurpose({
    drop_type: isDropMode ? ApiDropType.Participatory : ApiDropType.Chat,
    reply_to: getReplyTo(activeDrop),
  });

export const buildInitialDrop = ({
  markdown,
  filesLength,
  drop,
  activeDrop,
  pollRequest,
  hasMetadata,
  hasValidPoll,
  metadata,
  isDropMode,
  isSafeWallet,
  address,
  canMentionAll,
}: {
  readonly markdown: string | null;
  readonly filesLength: number;
  readonly drop: CreateDropConfig | null;
  readonly activeDrop: ActiveDropState | null;
  readonly pollRequest: ApiCreateDropPollRequest | null;
  readonly hasMetadata: boolean;
  readonly hasValidPoll: boolean;
  readonly metadata: CreateDropConfig["metadata"];
  readonly isDropMode: boolean;
  readonly isSafeWallet: boolean;
  readonly address: string | null | undefined;
  readonly canMentionAll: boolean;
}): CreateDropConfig | null => {
  if (shouldUseInitialDropConfig(markdown, filesLength)) {
    const baseParts = drop !== null && drop.parts.length > 0 ? drop.parts : [];
    const replyTo = getReplyTo(activeDrop);
    const replyToObj = replyTo ? { reply_to: replyTo } : {};
    const pollObj = pollRequest ? { poll: pollRequest } : {};
    return {
      title: null,
      ...replyToObj,
      ...pollObj,
      parts: ensurePartsWithFallback(baseParts, hasMetadata || hasValidPoll),
      mentioned_users: drop?.mentioned_users ?? [],
      mentioned_groups: getMentionedGroupsFromParts(baseParts, canMentionAll),
      mentioned_waves: drop?.mentioned_waves ?? [],
      referenced_nfts: drop?.referenced_nfts ?? [],
      metadata,
      signature: null,
      drop_type: isDropMode ? ApiDropType.Participatory : ApiDropType.Chat,
      is_safe_signature: isSafeWallet,
      signer_address: address ?? "",
    };
  }
  return null;
};

export const buildGifDrop = ({
  gif,
  drop,
  activeDrop,
  files,
  replyTo,
  pollRequest,
  isDropMode,
  canMentionAll,
  metadata,
  isSafeWallet,
  address,
}: {
  readonly gif: string;
  readonly drop: CreateDropConfig | null;
  readonly activeDrop: ActiveDropState | null;
  readonly files: File[];
  readonly replyTo: ReturnType<typeof getReplyTo>;
  readonly pollRequest: ApiCreateDropPollRequest | null;
  readonly isDropMode: boolean;
  readonly canMentionAll: boolean;
  readonly metadata: CreateDropConfig["metadata"];
  readonly isSafeWallet: boolean;
  readonly address: string | null | undefined;
}): CreateDropConfig => {
  const pollObj = pollRequest ? { poll: pollRequest } : {};
  const savedParts = drop?.parts ?? [];
  const parts: CreateDropPart[] = [
    ...savedParts,
    {
      clientId: createDropPartClientId(),
      content: gif,
      quoted_drop:
        activeDrop?.action === ActiveDropAction.QUOTE
          ? {
              drop_id: activeDrop.drop.id,
              drop_part_id: activeDrop.partId,
            }
          : null,
      media: files,
      mentioned_groups: [],
    },
  ];

  return {
    title: null,
    drop_type: isDropMode ? ApiDropType.Participatory : ApiDropType.Chat,
    ...(replyTo ? { reply_to: replyTo } : {}),
    ...pollObj,
    parts,
    mentioned_users: drop?.mentioned_users ?? [],
    mentioned_groups: getMentionedGroupsFromParts(parts, canMentionAll),
    mentioned_waves: drop?.mentioned_waves ?? [],
    referenced_nfts: (drop?.referenced_nfts ?? []).filter((nft) =>
      savedParts.some((part) => referencesNft(part.content, nft))
    ),
    metadata,
    signature: null,
    is_safe_signature: isSafeWallet,
    signer_address: address ?? "",
  };
};

export const buildCurrentDrop = ({
  markdown,
  files,
  drop,
  activeDrop,
  allMentions,
  allNfts,
  allWaves,
  currentMentionedGroups,
  pollRequest,
  hasMetadata,
  hasValidPoll,
  isDropMode,
  canMentionAll,
  metadata,
  isSafeWallet,
  address,
}: {
  readonly markdown: string | null;
  readonly files: File[];
  readonly drop: CreateDropConfig | null;
  readonly activeDrop: ActiveDropState | null;
  readonly allMentions: ApiDropMentionedUser[];
  readonly allNfts: ReferencedNft[];
  readonly allWaves: ApiMentionedWave[];
  readonly currentMentionedGroups: ApiDropGroupMention[];
  readonly pollRequest: ApiCreateDropPollRequest | null;
  readonly hasMetadata: boolean;
  readonly hasValidPoll: boolean;
  readonly isDropMode: boolean;
  readonly canMentionAll: boolean;
  readonly metadata: CreateDropConfig["metadata"];
  readonly isSafeWallet: boolean;
  readonly address: string | null | undefined;
}): CreateDropConfig => {
  const availableFiles = files;
  const hasPartsInDrop = (drop?.parts.length ?? 0) > 0;
  const hasCurrentContent = hasCurrentDropPartContent(
    markdown,
    availableFiles.length
  );
  const quotedDrop =
    activeDrop?.action === ActiveDropAction.QUOTE
      ? {
          drop_id: activeDrop.drop.id,
          drop_part_id: activeDrop.partId,
        }
      : null;

  const nonCurationParts =
    hasPartsInDrop && !hasCurrentContent
      ? (drop?.parts ?? [])
      : [
          ...(drop?.parts ?? []),
          {
            clientId: createDropPartClientId(),
            content: (markdown?.length ?? 0) > 0 ? markdown : null,
            quoted_drop: quotedDrop,
            media: availableFiles,
            mentioned_groups: currentMentionedGroups,
          },
        ];

  const parts = ensurePartsWithFallback(
    nonCurationParts,
    hasMetadata || hasValidPoll
  );
  const pollObj = pollRequest ? { poll: pollRequest } : {};
  const replyTo = getReplyTo(activeDrop);
  const replyToObj = replyTo ? { reply_to: replyTo } : {};
  return {
    title: null,
    drop_type: isDropMode ? ApiDropType.Participatory : ApiDropType.Chat,
    ...replyToObj,
    ...pollObj,
    parts,
    mentioned_users: allMentions,
    mentioned_groups: getMentionedGroupsFromParts(parts, canMentionAll),
    mentioned_waves: allWaves,
    referenced_nfts: allNfts,
    metadata,
    signature: null,
    is_safe_signature: isSafeWallet,
    signer_address: address ?? "",
  };
};

export const filterMentionedUsers = ({
  mentionedUsers,
  parts,
}: {
  readonly mentionedUsers: ApiDropMentionedUser[];
  readonly parts: CreateDropPart[];
}): ApiDropMentionedUser[] =>
  mentionedUsers.filter((user) =>
    parts.some((part) => part.content?.includes(`@[${user.handle_in_content}]`))
  );

export const filterMentionedWaves = ({
  mentionedWaves: mentionedWavesList,
  parts,
}: {
  readonly mentionedWaves: ApiMentionedWave[];
  readonly parts: CreateDropPart[];
}): ApiMentionedWave[] =>
  mentionedWavesList.filter((w) =>
    parts.some((part) => part.content?.includes(`#[${w.wave_name_in_content}]`))
  );

export const getMentionedGroupsForParts = ({
  parts,
  canMentionAll,
}: {
  readonly parts: CreateDropPart[];
  readonly canMentionAll: boolean;
}): ApiDropGroupMention[] => getMentionedGroupsFromParts(parts, canMentionAll);

export function selectNewComposerFiles(
  newFiles: readonly File[],
  existingFiles: readonly File[],
  setToast?: (toast: AppToastInput) => void,
  locale: SupportedLocale = DEFAULT_LOCALE
): File[] {
  const identities = new Set(existingFiles.map(getFileIdentity));
  const uniqueFiles = newFiles.filter((file) => {
    const identity = getFileIdentity(file);
    if (identities.has(identity)) return false;
    identities.add(identity);
    return true;
  });
  const budget = Math.max(0, MAX_DROP_UPLOAD_FILES - existingFiles.length);
  if (uniqueFiles.length > budget) {
    setToast?.({
      type: "warning",
      message: t(locale, "drop.upload.fileLimit", {
        count: MAX_DROP_UPLOAD_FILES,
      }),
    });
  }
  if (uniqueFiles.length < newFiles.length) {
    setToast?.({
      type: "warning",
      message: t(locale, "drop.upload.duplicatesSkipped"),
    });
  }
  return uniqueFiles.slice(0, budget);
}

export const handleComposerFileChange = ({
  newFiles,
  locale = DEFAULT_LOCALE,
  drop,
  files,
  keepOptionsVisible,
  waveId,
  setToast,
  setFiles,
  setShowOptionsState,
  closeOnNextInputRef,
}: {
  readonly newFiles: File[];
  readonly locale?: SupportedLocale;
  readonly drop: CreateDropConfig | null;
  readonly files: File[];
  readonly keepOptionsVisible: boolean;
  readonly waveId: string;
  readonly setToast: (toast: AppToastInput) => void;
  readonly setFiles: React.Dispatch<React.SetStateAction<File[]>>;
  readonly setShowOptionsState: React.Dispatch<
    React.SetStateAction<ScopedValueState<boolean> | null>
  >;
  readonly closeOnNextInputRef: MutableCurrentRef<boolean>;
}) => {
  const validNewFiles = filterValidDropUploadFiles(newFiles, setToast, locale);
  if (validNewFiles.length === 0) return;

  const existingPartFiles = drop?.parts.flatMap((part) => part.media) ?? [];
  const acceptedFiles = selectNewComposerFiles(
    validNewFiles,
    [...existingPartFiles, ...files],
    setToast,
    locale
  );
  if (!acceptedFiles.length) return;
  setFiles((currentFiles) => [
    ...currentFiles,
    ...selectNewComposerFiles(acceptedFiles, [
      ...existingPartFiles,
      ...currentFiles,
    ]),
  ]);

  if (!keepOptionsVisible) {
    setShowOptionsState({ scopeKey: waveId, value: false });
    closeOnNextInputRef.current = false;
  }
};

export const createMetadataHandlers = ({
  setMetadata,
  generateMetadataId,
}: {
  readonly setMetadata: React.Dispatch<
    React.SetStateAction<CreateDropMetadataType[]>
  >;
  readonly generateMetadataId: () => string;
}) => {
  const onChangeKey = (params: { index: number; newKey: string }) => {
    setMetadata((prev) =>
      prev.map((item, i) =>
        i === params.index ? { ...item, key: params.newKey } : item
      )
    );
  };

  const onChangeValue = (params: {
    index: number;
    newValue: string | number | null;
  }) => {
    setMetadata((prev) =>
      prev.map((item, i) => {
        if (i !== params.index) return item;
        if (item.type === ApiWaveMetadataType.Number) {
          if (params.newValue === null || params.newValue === "") {
            return { ...item, value: null };
          }
          const parsedValue = Number(params.newValue);
          return {
            ...item,
            value: Number.isNaN(parsedValue) ? null : parsedValue,
          };
        }

        return {
          ...item,
          value: params.newValue === null ? null : String(params.newValue),
        };
      })
    );
  };

  const onAddMetadata = () => {
    const id = generateMetadataId();
    setMetadata((prev) => [
      ...prev,
      {
        id,
        key: "",
        type: ApiWaveMetadataType.String,
        value: null,
        required: false,
      },
    ]);
    return id;
  };

  const onRemoveMetadata = (index: number) => {
    setMetadata((prev) => {
      const newMetadata = [...prev];
      newMetadata.splice(index, 1);
      return newMetadata;
    });
  };

  return {
    onChangeKey,
    onChangeValue,
    onAddMetadata,
    onRemoveMetadata,
  };
};

export const isDuplicateIdentitySubmissionError = (error: unknown): boolean => {
  const message =
    error instanceof Error
      ? error.message.toLowerCase()
      : String(error).toLowerCase();

  return (
    message.includes("identity") &&
    (message.includes("already been voted") ||
      message.includes("already voted") ||
      message.includes("already been nominated") ||
      message.includes("already nominated"))
  );
};
