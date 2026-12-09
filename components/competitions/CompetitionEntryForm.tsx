"use client";
import { getCompetitionConfigLabel } from "@/helpers/competition-labels.helpers";
import IdentitySearch, {
  IdentitySearchSize,
} from "@/components/utils/input/identity/IdentitySearch";
import {
  getSelectableIdentityOption,
  type SelectableIdentityOption,
} from "@/components/utils/input/profile-search/getSelectableIdentity";
import { ApiWaveParticipationIdentitySubmissionWhoCanBeSubmitted as IdentityMode } from "@/generated/models/ApiWaveParticipationIdentitySubmissionWhoCanBeSubmitted";
import {
  IDENTITY_SUBMISSION_METADATA_KEY,
  isReservedIdentitySubmissionMetadataKey,
} from "@/helpers/waves/identity-submission-metadata";
import { ApiCompetitionLifecycle } from "@/generated/models/ApiCompetitionLifecycle";
import { getMentionedGroupsFromText } from "@/helpers/waves/drop-group-mentions";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/Auth";
import { useCompetition } from "@/contexts/CompetitionContext";
import { useCompetitionViewer } from "@/hooks/competitions/useCompetitionQueries";
import {
  getCompetitionSignatureFailureKey,
  toCompetitionSignatureError,
  useCompetitionSignature,
} from "@/hooks/competitions/useCompetitionSignature";
import DropEditor, {
  type DropEditorHandles,
} from "@/components/drops/create/DropEditor";
import { CreateDropType } from "@/components/drops/create/types";
import { CreateDropScreenType } from "@/components/drops/create/utils/CreateDropWrapper";
import { CreateDropEmojiPickerLayerProvider } from "@/components/waves/CreateDropEmojiPickerLayerContext";
import { MentionSearchScopeProvider } from "@/components/drops/create/lexical/plugins/mentions/MentionSearchScopeContext";
import { profileAndConsolidationsToProfileMin } from "@/helpers/ProfileHelpers";
import { hasPendingInlineImageUploadDrop } from "@/helpers/waves/inline-image-upload.helpers";
import { getCreateWaveDropRequest } from "@/components/waves/create-wave/services/createWaveDropRequest";
import { ApiDropType } from "@/generated/models/ApiDropType";
import { ApiMediaUploadPurpose } from "@/generated/models/ApiMediaUploadPurpose";
import type { ApiCreateCompetitionEntryRequest } from "@/generated/models/ApiCreateCompetitionEntryRequest";
import type { ApiCreateDropRequest } from "@/generated/models/ApiCreateDropRequest";
import { chainWriteFailure } from "@/components/chain-waves/chainWavesErrorMessage";
import { chainIdentityPointer } from "@/components/chain-waves/chainIdentityPointer";
import {
  ChainEntryPendingError,
  type ChainEntryStage,
} from "@/lib/chain-waves/entryWriters";
import { inBlockWords } from "@/lib/chain-waves/inBlockWords";
import type { SupportedLocale } from "@/i18n/locales";
import { whenIndexHasRead } from "@/lib/chain-waves/optimistic";
import { ChainStageDetail } from "@/components/chain-waves/ChainStageDetail";
import { useHeldChainEntry } from "@/components/chain-waves/useHeldChainEntry";
import { isUserRejectedSigningError } from "@/helpers/wallet-error.helpers";
import {
  invalidateChainEntryQueries,
  useChainEntryEdit,
  useChainEntrySubmit,
} from "@/components/chain-waves/useChainEntryWriters";
import { CreateDropDraftContext } from "@/components/drops/create/CreateDropDraftContext";
import {
  EDIT_WORDS,
  editPrompt,
} from "@/components/chain-waves/chainEntryEditWords";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import type { Hex } from "viem";
import type { CreateDropConfig } from "@/entities/IDrop";
import { useIsDesktopBrowserWallet } from "@/hooks/desktop/useIsDesktopBrowserWallet";
import {
  editorStartWordsOf,
  keptEntryParts,
  withKeptEntryLinks,
  withKeptMedia,
  withUntouchedWords,
} from "@/lib/chain-waves/entryEdit";
import type { EntryFields } from "@/lib/chain-waves/entryManifest";
import {
  createCompetitionEntry,
  invalidateCompetition,
} from "@/services/api/competitions-api";
import {
  getCompetitionRoute,
  newCompetitionRequestKey,
  isRejectedCompetitionCommand,
} from "@/helpers/competition.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useWavesWritesPaused } from "@/hooks/useWavesMovePhase";
import { t, type MessageKey } from "@/i18n/messages";
import { COMPETITION_BUTTON, COMPETITION_INPUT } from "./CompetitionState";
import { competitionSubmissionReceiptKey } from "@/helpers/competition-submission.helpers";
import { getStructuredApiErrorCode } from "@/services/api/common-api";

/** What the form shows while an entry is on its way to the 6529 Network. */
const CHAIN_STAGE_LABEL: Record<
  Exclude<ChainEntryStage, "in_block" | "waiting">,
  string
> = {
  preparing: "Getting your entry ready.",
  wallet: "Waiting for your wallet.",
  sending: "Sending to the 6529 Network.",
};

/** The line under the form for where the entry stands. */
const chainStageLabel = (
  locale: SupportedLocale,
  stage: ChainEntryStage
): string => {
  if (stage === "in_block") {
    return inBlockWords(locale).stageDone;
  }
  if (stage === "waiting") {
    return inBlockWords(locale).stageWaiting;
  }
  return CHAIN_STAGE_LABEL[stage];
};

function getEntryReferences(
  snapshot: NonNullable<ReturnType<DropEditorHandles["getDropSnapshot"]>>,
  isWaveAdmin: boolean
) {
  return {
    mentioned_waves: snapshot.mentioned_waves ?? [],
    mentioned_groups: getMentionedGroupsFromText(
      snapshot.parts.map((part) => part.content ?? "").join("\n"),
      isWaveAdmin
    ),
    ...(snapshot.hide_link_preview !== undefined
      ? { hide_link_preview: snapshot.hide_link_preview }
      : {}),
  };
}

/** Says what to fix: the wallet signature step, a media re-upload, or the request. */
function getEntryFailureKey(error: unknown): MessageKey {
  const signatureKey = getCompetitionSignatureFailureKey(error);
  if (signatureKey) return signatureKey;
  return getStructuredApiErrorCode(error) ===
    "ANONYMOUS_SUBMISSION_MEDIA_REUPLOAD_REQUIRED"
    ? "competitions.anonymousMediaReupload"
    : "competitions.failure";
}

function isSameIdentity(
  selected: SelectableIdentityOption | null,
  own: SelectableIdentityOption | null
) {
  if (!selected || !own) return false;
  return (
    (selected.profileId !== null && selected.profileId === own.profileId) ||
    selected.value.toLowerCase() === own.value.toLowerCase()
  );
}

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
function editorStartOf(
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

/** The nominee an entry names in its metadata, as the identity search shows one. */
function nomineeOf(drop: ApiDrop): SelectableIdentityOption | null {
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

export default function CompetitionEntryForm({
  onClose,
  edit,
}: {
  readonly onClose: () => void;
  /** Edit this entry instead of submitting a new one. */
  readonly edit?: CompetitionEntryEdit | undefined;
}) {
  const { wave, competition } = useCompetition();
  const { connectedProfile, activeProfileProxy, requestAuth, setToast } =
    useAuth();
  const viewer = useCompetitionViewer();
  const locale = useBrowserLocale();
  // Entries move to the 6529 Network: the form stays, sending waits until
  // they open there at the switch-on.
  const entriesPaused = useWavesWritesPaused("entries");
  const submitChainEntry = useChainEntrySubmit(competition);
  const editChainEntry = useChainEntryEdit(competition);
  const inDesktop = useIsDesktopBrowserWallet();
  // The form follows 6529.io's permissions, a decision made on the 6529
  // Network too. The chain's writer checks the chain's own rules (submit
  // group, entries per author) before any prompt. An edit counts no entry
  // limit, so it needs only entries to be open.
  const canSubmitEntry =
    (edit !== undefined || competition.permissions.submit) && !entriesPaused;
  const router = useRouter();
  const client = useQueryClient();
  const sign = useCompetitionSignature();
  const formId = useId();
  const errorId = `${formId}-error`;
  const termsId = `${formId}-terms`;
  const editor = useRef<DropEditorHandles | null>(null);
  const [title, setTitle] = useState(edit?.drop.title ?? "");
  const [nominee, setNominee] = useState<SelectableIdentityOption | null>(() =>
    edit ? nomineeOf(edit.drop) : null
  );
  const [metadata, setMetadata] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      (edit?.drop.metadata ?? []).map((item) => [
        item.data_key,
        item.data_value,
      ])
    )
  );
  // An edit keeps the entry's attached files, and its media unless the
  // author picks Replace or adds a new file. The files come from the
  // latest version's stored content, since the drop lists none.
  const kept = edit ? keptEntryParts(edit.drop, edit.latest) : [];
  const hasKept = kept.some(
    (part) => part.media.length > 0 || part.attachments.length > 0
  );
  const [replaceMedia, setReplaceMedia] = useState(false);
  const keepsMedia = hasKept && !replaceMedia;
  const [acceptedTermsVersion, setAcceptedTermsVersion] = useState<
    number | null
  >(null);
  const terms = acceptedTermsVersion === competition.config_version;
  const [canSubmit, setCanSubmit] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<MessageKey | null>(null);
  // What the 6529 Network said when it didn't take the entry.
  const [chainFailure, setChainFailure] = useState<ReactNode>(null);
  // An entry sent to the 6529 Network that wasn't final when the wait
  // ended: it may still land, so the form offers no second send.
  const [chainPending, setChainPending] = useState<string | null>(null);
  const [chainStage, setChainStage] = useState<ChainEntryStage | null>(null);
  // An entry in this wave a block took, sent from here or from another
  // form, composer or tab of this browser, until its block is final: this
  // form says so and sends nothing more.
  const heldEntry = useHeldChainEntry(submitChainEntry ? wave.id : null);
  let shownStage = chainStage;
  if (shownStage === null && heldEntry !== null) {
    shownStage = heldEntry.phase === "waiting" ? "waiting" : "in_block";
  }
  // Whether the form is still open when an entry's hold ends.
  const mounted = useRef(true);
  // The entry the form's stage belongs to: a later one takes it over.
  const chainSendSeq = useRef(0);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  // An edit's words as the editor first shows them, before the author
  // types: a part still reading so at Save keeps the entry's own words.
  const editorStartWords = useRef<readonly string[] | null>(null);
  const captureEditorStart = () => {
    if (!edit || editorStartWords.current !== null) return;
    const shown = editor.current?.getDropSnapshot();
    if (shown) {
      editorStartWords.current = editorStartWordsOf(shown.parts, edit.drop);
    }
  };
  const failureDescription = failed ? errorId : undefined;
  const pending = useRef<{
    fingerprint: string;
    request: ApiCreateCompetitionEntryRequest;
  } | null>(null);
  const profile =
    activeProfileProxy?.created_by ??
    (connectedProfile
      ? profileAndConsolidationsToProfileMin({ profile: connectedProfile })
      : null);
  const identitySubmission =
    competition.participation.submission_type === "IDENTITY";
  const identityMode = competition.participation.identity_submission_strategy;
  const selfIdentity = getSelectableIdentityOption(
    profile ? { ...profile, primary_wallet: profile.primary_address } : null
  );
  const selectedIdentity =
    identityMode === IdentityMode.OnlyMyself ? selfIdentity : nominee;
  const nominatesSelf = isSameIdentity(selectedIdentity, selfIdentity);
  const identityValid =
    !identitySubmission ||
    Boolean(
      selectedIdentity &&
      (identityMode === IdentityMode.OnlyMyself ||
        identityMode === IdentityMode.Everyone ||
        (identityMode === IdentityMode.OnlyOthers && !nominatesSelf))
    );
  const requirements = competition.participation.required_metadata
    .map((item) => ({
      name: String(item["name"] ?? ""),
      type: String(item["type"] ?? "STRING"),
    }))
    .filter(
      (item) =>
        !identitySubmission ||
        !isReservedIdentitySubmissionMetadataKey(item.name)
    );
  const metadataValid = requirements.every((item) =>
    metadata[item.name]?.trim()
  );
  // The editor starts from the entry: its words, quotes, references, and
  // the metadata that no field of this form shows.
  const editorStart = edit
    ? editorStartOf(
        edit.drop,
        edit.drop.metadata
          .filter(
            (item) =>
              (!identitySubmission ||
                !isReservedIdentitySubmissionMetadataKey(item.data_key)) &&
              !requirements.some(
                (requirement) => requirement.name === item.data_key
              )
          )
          .map((item) => ({
            data_key: item.data_key,
            data_value: item.data_value,
          }))
      )
    : null;
  const ready =
    (canSubmit || keepsMedia) &&
    (edit === undefined || edit.minutesLeft > 0) &&
    metadataValid &&
    identityValid &&
    (!competition.participation.terms || terms) &&
    canSubmitEntry &&
    chainPending === null &&
    shownStage !== "in_block" &&
    shownStage !== "waiting" &&
    competition.lifecycle === ApiCompetitionLifecycle.Published;
  const submit = async () => {
    if (busy || !ready) return;
    const snapshot = editor.current?.getDropSnapshot();
    if (!snapshot || hasPendingInlineImageUploadDrop(snapshot)) return;
    setBusy(true);
    setFailed(null);
    setChainFailure(null);
    const identity = { waveId: wave.id, competitionId: competition.id };
    const buildDrop = async (): Promise<ApiCreateDropRequest> => {
      const content = await getCreateWaveDropRequest(
        snapshot,
        ApiMediaUploadPurpose.DecisionEntry
      );
      return {
        ...content,
        ...getEntryReferences(
          snapshot,
          wave.wave.authenticated_user_eligible_for_admin
        ),
        title: title.trim() || (content.title ?? null),
        metadata: [
          ...content.metadata.filter(
            (item) =>
              (!identitySubmission ||
                !isReservedIdentitySubmissionMetadataKey(item.data_key)) &&
              !requirements.some(
                (requirement) => requirement.name === item.data_key
              )
          ),
          ...(identitySubmission && selectedIdentity
            ? [
                {
                  data_key: IDENTITY_SUBMISSION_METADATA_KEY,
                  data_value: selectedIdentity.value,
                },
              ]
            : []),
          ...requirements.map((item) => ({
            data_key: item.name,
            data_value: metadata[item.name] ?? "",
          })),
        ],
        wave_id: wave.id,
        drop_type: ApiDropType.Participatory,
        signature: null,
      };
    };
    try {
      // While entries don't go to the 6529 Network no edit can go out:
      // Save says so rather than doing nothing.
      if (edit && !editChainEntry) {
        throw new ChainOperationError("rejected", EDIT_WORDS.unavailable);
      }
      // 6529.io keeps hosting the media, so its upload needs the sign-in.
      if (!(await requestAuth()).success) return;
      if (edit && editChainEntry) {
        // The new content takes a new entry's steps. The entry's attached
        // files always stay. Its media stay too, unless the author picks
        // Replace or adds a new file, which takes the media's place.
        // Words the author left as they were go out as the entry has them.
        const built = withUntouchedWords(
          withKeptEntryLinks(await buildDrop(), edit.drop),
          edit.drop,
          editorStartWords.current,
          snapshot.parts.map((part) => part.content ?? "")
        );
        const hasNewMedia = built.parts.some((part) => part.media.length > 0);
        const keepsMediaNow = !replaceMedia && !hasNewMedia;
        const keptNow = kept.map((part) => ({
          media: keepsMediaNow ? part.media : [],
          attachments: part.attachments,
        }));
        chainSendSeq.current += 1;
        const seq = chainSendSeq.current;
        const current = () => mounted.current && chainSendSeq.current === seq;
        const receipt = await editChainEntry({
          dropId: edit.drop.id,
          openedOn: edit.openedOn,
          request: withKeptMedia(built, keptNow),
          terms: null,
          inDesktop,
          onStage: setChainStage,
        });
        // A block holds it. The new version shows on this same drop once
        // the backend writes the edit into the first drop, some time after
        // that block is final. Until then the entry shows as it was.
        setToast({
          title: inBlockWords(locale).done,
          description: inBlockWords(locale).entryNote,
          type: "success",
        });
        setChainStage("in_block");
        const followEdit = async (): Promise<void> => {
          const outcome = await whenIndexHasRead(
            receipt.txId,
            (phase, refused) => {
              if (!current()) return;
              if (refused) setChainStage(null);
              else if (phase === "in_block" || phase === "waiting")
                setChainStage(phase);
            }
          );
          try {
            await invalidateChainEntryQueries(client, wave.id);
          } catch {
            // Left to the next refetch.
          }
          if (!current()) return;
          setChainStage(null);
          // Refused, or its block not kept: the notice says so, and the
          // form stays.
          if (outcome !== "final" && outcome !== null) return;
          edit.onEdited();
        };
        void followEdit();
        return;
      }
      if (submitChainEntry) {
        // On the 6529 Network the consent and the entry carry the wallet's
        // own signatures; the entry shows once 6529.io's index lists it.
        chainSendSeq.current += 1;
        const seq = chainSendSeq.current;
        // Open, and no later entry sent from this form since.
        const current = () => mounted.current && chainSendSeq.current === seq;
        const receipt = await submitChainEntry({
          request: await buildDrop(),
          terms: null,
          onStage: setChainStage,
        });
        // A block holds it; 6529.io lists it once its block is final. The
        // form says so, sends nothing more, and opens the competition once
        // its list likely has the entry; it can be closed meanwhile.
        setToast({
          title: inBlockWords(locale).done,
          description: inBlockWords(locale).entryNote,
          type: "success",
        });
        setChainStage("in_block");
        const followEntry = async (): Promise<void> => {
          const outcome = await whenIndexHasRead(
            receipt.txId,
            (phase, refused) => {
              if (!current()) {
                return;
              }
              if (refused) {
                // A block not final refused it: not done, and not held.
                setChainStage(null);
              } else if (phase === "in_block" || phase === "waiting") {
                setChainStage(phase);
              }
            }
          );
          // The lists refresh even when the form was closed meanwhile, so
          // a form opened again sees the entry.
          try {
            await invalidateChainEntryQueries(client, wave.id);
          } catch {
            // Left to the next refetch.
          }
          if (!current()) return;
          setChainStage(null);
          // Refused, or its time passed with its block not kept: the notice
          // says so, and the form stays.
          if (outcome !== "final" && outcome !== null) return;
          onClose();
          router.push(getCompetitionRoute(wave.id, competition.id));
        };
        void followEntry();
        return;
      }
      const fingerprint = JSON.stringify(
        [
          snapshot,
          metadata,
          title,
          competition.config_version,
          viewer,
          identitySubmission ? selectedIdentity?.value : null,
        ],
        (_key, value: unknown) =>
          value instanceof File
            ? {
                name: value.name,
                size: value.size,
                modified: value.lastModified,
              }
            : value
      );
      let request =
        pending.current?.fingerprint === fingerprint
          ? pending.current.request
          : null;
      if (!request) {
        const drop = await buildDrop();
        request = {
          idempotency_key: newCompetitionRequestKey(),
          config_version: competition.config_version,
          drop,
        };
        if (competition.participation.signature_required)
          request.signature = await sign(
            "ENTRY_CREATE",
            { drop, drop_id: null },
            null,
            null
          ).catch((error: unknown) => {
            throw toCompetitionSignatureError(error);
          });
        pending.current = { fingerprint, request };
      }
      const entry = await createCompetitionEntry(identity, request);
      client.setQueryData(
        competitionSubmissionReceiptKey(identity, viewer, entry.id),
        entry
      );
      pending.current = null;
      await invalidateCompetition(client, identity);
      await client.invalidateQueries({
        queryKey: ["DROPS", { waveId: wave.id }],
      });
      onClose();
      router.push(
        `${getCompetitionRoute(wave.id, competition.id)}?entry=${encodeURIComponent(entry.id)}`
      );
    } catch (error) {
      if (error instanceof ChainEntryPendingError) {
        setChainPending(error.message);
        return;
      }
      // The wallet's prompt was declined: nothing was sent, nothing failed.
      if ((submitChainEntry || edit) && isUserRejectedSigningError(error))
        return;
      if (isRejectedCompetitionCommand(error)) pending.current = null;
      // The 6529 Network's reason in plain words, and that a refusal from a
      // block still paid its fee.
      if (submitChainEntry !== null || edit) {
        const reason =
          chainIdentityPointer(locale, error) ??
          chainWriteFailure(locale, error, "", edit ? "edit" : "entry");
        setChainFailure(reason === "" ? null : reason);
      }
      setFailed(getEntryFailureKey(error));
      await invalidateCompetition(client, identity);
    } finally {
      setBusy(false);
      // An entry a block took keeps its stage until 6529.io lists it.
      setChainStage((stage) =>
        stage === "in_block" || stage === "waiting" ? stage : null
      );
    }
  };
  if (!profile)
    return (
      <output className="tw-block tw-text-iron-400">
        {t(locale, "competitions.signIn")}
      </output>
    );
  return (
    <section
      data-competition-command
      className="tw-space-y-4 tw-rounded-xl tw-border tw-border-solid tw-border-iron-700 tw-p-4"
      aria-labelledby="native-entry-heading"
      aria-describedby={failureDescription}
    >
      <h2 id="native-entry-heading" className="tw-text-lg tw-text-iron-100">
        {edit ? EDIT_WORDS.title : t(locale, "competitions.submit")}
      </h2>
      {edit && (
        <p className="tw-m-0 tw-text-sm tw-leading-5 tw-text-iron-300">
          {edit.minutesLeft > 0
            ? editPrompt(locale, edit.minutesLeft)
            : EDIT_WORDS.closed}
        </p>
      )}
      {competition.participation.anonymous_submissions && (
        <p className="tw-m-0 tw-text-sm tw-leading-5 tw-text-iron-300">
          {t(locale, "competitions.anonymousSubmissionNotice")}
        </p>
      )}
      <label
        htmlFor="native-entry-title"
        className="tw-block tw-text-sm tw-text-iron-300"
      >
        {t(locale, "competitions.entryTitle")}
      </label>
      <input
        id="native-entry-title"
        className={COMPETITION_INPUT}
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        disabled={busy}
      />
      {edit && hasKept && (
        <KeptMediaChoice
          kept={kept}
          replacing={replaceMedia}
          disabled={busy}
          onReplace={() => setReplaceMedia(true)}
          onKeep={() => setReplaceMedia(false)}
        />
      )}
      <CreateDropDraftContext.Provider
        value={
          editorStart
            ? {
                initialDrop: editorStart,
                onChange: captureEditorStart,
                label: EDIT_WORDS.textField,
                errorId,
                invalid: false,
                autoFocus: false,
              }
            : null
        }
      >
        <CreateDropEmojiPickerLayerProvider
          desktopZIndex={10000}
          mobileZIndexClassName="tw-z-[10000]"
        >
          <MentionSearchScopeProvider
            visibilityGroupId={wave.visibility.scope.group?.id ?? null}
          >
            <DropEditor
              ref={editor}
              profile={profile}
              quotedDrop={null}
              type={CreateDropType.DROP}
              loading={busy}
              dropEditorRefreshKey={1}
              showSubmit={false}
              submitOnEnter={false}
              wave={{
                name: competition.title,
                image: wave.picture,
                id: wave.id,
              }}
              waveId={wave.id}
              forceScreenType={CreateDropScreenType.DESKTOP}
              mediaUploadPurpose={ApiMediaUploadPurpose.DecisionEntry}
              onSubmitDrop={() => undefined}
              onCanSubmitChange={setCanSubmit}
            />
          </MentionSearchScopeProvider>
        </CreateDropEmojiPickerLayerProvider>
      </CreateDropDraftContext.Provider>
      {identitySubmission && (
        <div className="tw-space-y-2">
          {identityMode === IdentityMode.OnlyMyself ? (
            <p className="tw-text-sm tw-text-iron-300">
              {t(locale, "competitions.selfNomination", {
                identity: selfIdentity?.label ?? "",
              })}
            </p>
          ) : (
            <IdentitySearch
              identity={nominee?.value ?? null}
              selectedDisplayValue={nominee?.label ?? null}
              setIdentity={() => undefined}
              onSelectionChange={setNominee}
              label={t(locale, "competitions.nomination")}
              size={IdentitySearchSize.MD}
              disabled={busy}
              autoFocus={false}
              error={Boolean(nominee && !identityValid)}
              errorMessage={
                identityMode === IdentityMode.OnlyOthers && nominatesSelf
                  ? t(locale, "competitions.nominateOther")
                  : null
              }
            />
          )}
        </div>
      )}
      {requirements.map((item, index) => (
        <label
          key={item.name}
          className="tw-block tw-space-y-2 tw-text-sm tw-text-iron-300"
        >
          <span>
            {item.name.trim() ||
              t(locale, "competitions.metadataFallback", { number: index + 1 })}
          </span>
          <input
            type={item.type === "NUMBER" ? "number" : "text"}
            required
            className={COMPETITION_INPUT}
            value={metadata[item.name] ?? ""}
            aria-invalid={
              metadata[item.name] !== undefined && !metadata[item.name]?.trim()
            }
            aria-describedby={failureDescription}
            onChange={(event) =>
              setMetadata((current) => ({
                ...current,
                [item.name]: event.target.value,
              }))
            }
            disabled={busy}
          />
        </label>
      ))}
      {competition.participation.required_media.length > 0 && (
        <p className="tw-text-sm tw-text-iron-400">
          {t(locale, "competitions.requirements")}:{" "}
          {competition.participation.required_media
            .map((media) => getCompetitionConfigLabel(locale, media))
            .join(", ")}
        </p>
      )}
      {competition.participation.terms && (
        <div className="tw-space-y-3">
          <p
            id={termsId}
            className="tw-max-h-48 tw-overflow-y-auto tw-whitespace-pre-wrap tw-text-sm tw-text-iron-400"
          >
            {competition.participation.terms}
          </p>
          <label className="tw-flex tw-min-h-11 tw-items-center tw-gap-3 tw-text-sm tw-text-iron-200">
            <input
              type="checkbox"
              aria-describedby={termsId}
              checked={terms}
              onChange={(event) =>
                setAcceptedTermsVersion(
                  event.target.checked ? competition.config_version : null
                )
              }
              disabled={busy}
            />
            {t(locale, "competitions.terms")}
          </label>
        </div>
      )}
      {failed && (
        <p id={errorId} role="alert" className="tw-text-sm tw-text-red">
          {t(locale, failed)}
          {chainFailure !== null && <> {chainFailure}</>}
        </p>
      )}
      {shownStage !== null && (
        <p role="status" className="tw-m-0 tw-text-sm tw-text-iron-400">
          <ChainStageDetail
            detail={
              shownStage === "in_block"
                ? inBlockWords(locale).detailInBlock
                : null
            }
          >
            {chainStageLabel(locale, shownStage)}
          </ChainStageDetail>
        </p>
      )}
      {chainPending !== null && (
        <p role="status" className="tw-m-0 tw-text-sm tw-text-iron-300">
          {chainPending}
        </p>
      )}
      {!canSubmitEntry && (
        <output className="tw-block tw-text-sm tw-text-iron-400">
          {t(
            locale,
            competition.permissions.submit
              ? "wavesMove.paused"
              : "competitions.submitClosed"
          )}
        </output>
      )}
      <div className="tw-flex tw-flex-wrap tw-gap-2">
        <button
          type="button"
          className={COMPETITION_BUTTON}
          disabled={!ready || busy}
          onClick={() => {
            void submit();
          }}
        >
          {busy && t(locale, "competitions.saving")}
          {!busy && (edit ? EDIT_WORDS.save : t(locale, "competitions.submit"))}
        </button>
        <button
          type="button"
          className={COMPETITION_BUTTON}
          disabled={busy}
          onClick={onClose}
        >
          {t(locale, "competitions.cancelEdit")}
        </button>
      </div>
    </section>
  );
}

/**
 * What an edit keeps: the entry's current media, with a plain choice to
 * replace them (a new file added below replaces them too), and its
 * attached files, which stay either way.
 */
function KeptMediaChoice({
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
