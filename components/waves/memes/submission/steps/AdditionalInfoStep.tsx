"use client";
import "@/i18n/namespaces/artwork-feedback";

import Button from "@/components/utils/button/Button";
import SecondaryButton from "@/components/utils/button/SecondaryButton";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/memes-submission";
import { t } from "@/i18n/messages";
import { motion } from "framer-motion";
import { useMemo, useState, type FC } from "react";
import AdditionalMediaUpload from "../components/AdditionalMediaUpload";
import { AdditionalActionSummary } from "../components/AdditionalActionSummary";
import AirdropConfig from "../components/AirdropConfig";
import AllowlistBatchManager, {
  type AllowlistBatchRaw,
} from "../components/AllowlistBatchManager";
import PaymentConfig from "../components/PaymentConfig";
import {
  AIRDROP_TOTAL,
  type AirdropEntry,
  type PaymentInfo,
} from "../types/OperationalData";
import type { TraitsData } from "../types/TraitsData";
import { validateStrictAddress } from "../utils/addressValidation";
import {
  getSubmissionMetadataLengthValidation,
  type MetadataValueLengthStatus,
} from "../utils/submissionMetadata";
import { validateTokenIdFormat } from "../utils/tokenParsing";
import type { MemesSubmissionIdentity } from "../hooks/useMemesSubmissionIdentity";
import {
  SubmissionActionButton,
  type SubmissionEditCopy,
} from "../ui/SubmissionActionButton";
import { SubmissionIdentityPanel } from "../ui/SubmissionIdentityPanel";
import { SubmissionSigningNote } from "../ui/SubmissionSigningNote";
import { SubmissionSigningOutcome } from "../ui/SubmissionSigningOutcome";
import type { SubmissionSigningOutcome as SigningOutcome } from "../utils/submissionSigningOutcome";
import type { SubmissionPhase } from "../ui/SubmissionProgress";

interface AdditionalInfoStepProps {
  readonly traits: TraitsData;
  readonly isAdditionalActionPromised?: boolean | undefined;
  readonly additionalActionPlan?: string | undefined;
  readonly airdropEntries: AirdropEntry[];
  readonly onAirdropEntriesChange: (entries: AirdropEntry[]) => void;
  readonly paymentInfo: PaymentInfo;
  readonly onPaymentInfoChange: (paymentInfo: PaymentInfo) => void;
  readonly allowlistBatches: AllowlistBatchRaw[];
  readonly restoreUploads?: boolean | undefined;
  readonly supportingMedia: string[];
  readonly artworkCommentary: string;
  readonly aboutArtist: string;
  readonly previewImage: string;
  readonly promoVideo: string;
  readonly requiresPreviewImage: boolean;
  readonly requiresPromoVideoOption: boolean;
  readonly previewRequiredMediaType: string | null;
  readonly onBatchesChange: (batches: AllowlistBatchRaw[]) => void;
  readonly onSupportingMediaChange: (media: string[]) => void;
  readonly onPreviewImageChange: (url: string) => void;
  readonly onPromoVideoChange: (url: string) => void;
  readonly onArtworkCommentaryChange: (commentary: string) => void;
  readonly onAboutArtistChange: (aboutArtist: string) => void;
  readonly onBack: () => void;
  readonly onPreview: () => void;
  readonly onSubmit: () => void;
  readonly identity: MemesSubmissionIdentity;
  readonly isSubmitting: boolean;
  readonly submissionPhase: SubmissionPhase;
  readonly signingOutcome?: SigningOutcome | undefined;
  readonly uploadProgress: number;
  readonly submitLabel?: string | undefined;
  /** An edit's labels and signing guidance. */
  readonly editCopy?: SubmissionEditCopy | undefined;
}

/** Validate operational fields and review the public plan before preview or submission. */
const AdditionalInfoStep: FC<AdditionalInfoStepProps> = ({
  traits,
  isAdditionalActionPromised = false,
  additionalActionPlan = "",
  airdropEntries,
  onAirdropEntriesChange,
  paymentInfo,
  onPaymentInfoChange,
  allowlistBatches,
  restoreUploads,
  supportingMedia,
  artworkCommentary,
  aboutArtist,
  previewImage,
  promoVideo,
  requiresPreviewImage,
  requiresPromoVideoOption,
  previewRequiredMediaType,
  onBatchesChange,
  onSupportingMediaChange,
  onPreviewImageChange,
  onPromoVideoChange,
  onArtworkCommentaryChange,
  onAboutArtistChange,
  onBack,
  onPreview,
  onSubmit,
  identity,
  isSubmitting,
  submissionPhase,
  signingOutcome = null,
  uploadProgress,
  submitLabel,
  editCopy,
}) => {
  const locale = useBrowserLocale();
  // Supporting, preview and promo media upload one file at a time. The
  // request is built from completed uploads only, so previewing or submitting
  // while a file is still uploading would silently leave that file out.
  const [mediaUploadsInProgress, setMediaUploadsInProgress] = useState(false);
  const resolvedSubmitLabel =
    submitLabel ?? t(locale, "memes.submission.action.submitArtwork");
  const metadataLengthValidation = useMemo(
    () =>
      getSubmissionMetadataLengthValidation({
        traits,
        isAdditionalActionPromised,
        operationalData: {
          airdrop_config: airdropEntries,
          payment_info: paymentInfo,
          allowlist_batches: allowlistBatches,
          additional_media: {
            artist_profile_media: [],
            artwork_commentary_media: supportingMedia,
            preview_image: previewImage,
            promo_video: promoVideo,
          },
          commentary: artworkCommentary,
          about_artist: aboutArtist,
          additional_action_plan: additionalActionPlan,
        },
      }),
    [
      traits,
      isAdditionalActionPromised,
      additionalActionPlan,
      airdropEntries,
      paymentInfo,
      allowlistBatches,
      supportingMedia,
      previewImage,
      promoVideo,
      artworkCommentary,
      aboutArtist,
    ]
  );

  const metadataStatuses = metadataLengthValidation.statusesByKey;
  const aboutArtistStatus = metadataStatuses["about_artist"];
  const commentaryStatus = metadataStatuses["commentary"];

  const metadataLengthError = (
    status: MetadataValueLengthStatus | undefined
  ): string | undefined => {
    if (!status?.isError) {
      return undefined;
    }

    return `${status.length}/${status.maxLength} characters exceed the limit`;
  };

  const aboutArtistError = metadataLengthError(aboutArtistStatus);
  const artworkCommentaryError = metadataLengthError(commentaryStatus);

  const getContractError = (address: string) => {
    // Only show error if user has typed something invalid
    // Empty fields are handled by submit button being disabled
    if (!address) return undefined;
    if (!validateStrictAddress(address))
      return t(locale, "artworkFeedback.contract");
    return undefined;
  };

  const getTokenIdsError = (tokenIds: string) => {
    return validateTokenIdFormat(tokenIds, locale) ?? undefined;
  };

  const isFormValid = () => {
    // Validate airdrop entries
    const hasInvalidCount = airdropEntries.some(
      (e) =>
        !Number.isFinite(e.count) || e.count < 0 || !Number.isInteger(e.count)
    );
    if (hasInvalidCount) return false;

    const totalAllocated = airdropEntries.reduce((sum, e) => sum + e.count, 0);
    if (totalAllocated !== AIRDROP_TOTAL) return false;

    // Every entry with count > 0 must have a valid address
    const hasEntryWithCountButNoValidAddress = airdropEntries.some(
      (e) => e.count > 0 && (!e.address || !validateStrictAddress(e.address))
    );
    if (hasEntryWithCountButNoValidAddress) return false;

    // Every entry with a valid address must have count > 0
    const hasEntryWithAddressButNoCount = airdropEntries.some(
      (e) =>
        e.address.length > 0 && validateStrictAddress(e.address) && e.count <= 0
    );
    if (hasEntryWithAddressButNoCount) return false;

    // All provided addresses must be valid (even if count is 0)
    const hasInvalidAddress = airdropEntries.some(
      (e) => e.address.length > 0 && !validateStrictAddress(e.address)
    );
    if (hasInvalidAddress) return false;

    // Payment address is required
    if (
      !paymentInfo.payment_address ||
      !validateStrictAddress(paymentInfo.payment_address)
    ) {
      return false;
    }

    // Check allowlist batches - contract is required if batch exists
    const hasInvalidBatch = allowlistBatches.some(
      (batch) => !batch.contract || !validateStrictAddress(batch.contract)
    );
    if (hasInvalidBatch) return false;

    // Check token ID format
    const hasInvalidTokenIds = allowlistBatches.some(
      (batch) => validateTokenIdFormat(batch.token_ids_raw) !== null
    );
    if (hasInvalidTokenIds) return false;

    // Commentary is required
    if (!artworkCommentary.trim()) return false;

    // About Artist is required
    if (!aboutArtist.trim()) return false;

    // If video/HTML submission, require a preview image
    if (requiresPreviewImage && !previewImage) return false;

    if (metadataLengthValidation.hasErrors) return false;

    return true;
  };

  const formValid = isFormValid();
  const canContinue = formValid && !mediaUploadsInProgress;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      className="tw-flex tw-h-full tw-w-full tw-flex-col"
    >
      <div className="tw-mx-auto tw-w-full tw-max-w-4xl tw-flex-1 tw-overflow-y-auto tw-px-4 tw-pb-8 tw-pt-8 tw-scrollbar-thin tw-scrollbar-track-iron-900 tw-scrollbar-thumb-iron-700 md:tw-px-8">
        <p className="tw-mb-8 tw-text-sm tw-text-iron-400">
          {t(locale, "memes.submission.additionalInfo.description")}
        </p>

        <div className="tw-flex tw-flex-col tw-gap-y-10">
          <AdditionalActionSummary
            isAdditionalActionPromised={isAdditionalActionPromised}
            plan={additionalActionPlan}
          />
          <AirdropConfig
            entries={airdropEntries}
            onEntriesChange={onAirdropEntriesChange}
            airdropLengthStatus={metadataStatuses["airdrop_config"]}
          />

          <PaymentConfig
            paymentInfo={paymentInfo}
            onPaymentInfoChange={onPaymentInfoChange}
            paymentInfoLengthStatus={metadataStatuses["payment_info"]}
          />

          <AllowlistBatchManager
            batches={allowlistBatches}
            onBatchesChange={onBatchesChange}
            allowlistLengthStatus={metadataStatuses["allowlist_batches"]}
            errors={allowlistBatches.map((batch) => {
              const contractError = getContractError(batch.contract);
              const tokenIdsError = getTokenIdsError(batch.token_ids_raw);
              return {
                ...(contractError ? { contract: contractError } : {}),
                ...(tokenIdsError ? { token_ids: tokenIdsError } : {}),
              };
            })}
          />

          <AdditionalMediaUpload
            restoreUploads={restoreUploads}
            supportingMedia={supportingMedia}
            artworkCommentary={artworkCommentary}
            aboutArtist={aboutArtist}
            previewImage={previewImage}
            promoVideo={promoVideo}
            requiresPreviewImage={requiresPreviewImage}
            requiresPromoVideoOption={requiresPromoVideoOption}
            previewRequiredMediaType={previewRequiredMediaType}
            onSupportingMediaChange={onSupportingMediaChange}
            onPreviewImageChange={onPreviewImageChange}
            onPromoVideoChange={onPromoVideoChange}
            onArtworkCommentaryChange={onArtworkCommentaryChange}
            onAboutArtistChange={onAboutArtistChange}
            onUploadsInProgressChange={setMediaUploadsInProgress}
            aboutArtistLengthStatus={
              aboutArtistStatus?.isWarning && !aboutArtistStatus.isError
                ? aboutArtistStatus
                : undefined
            }
            artworkCommentaryLengthStatus={
              commentaryStatus?.isWarning && !commentaryStatus.isError
                ? commentaryStatus
                : undefined
            }
            additionalMediaLengthStatus={metadataStatuses["additional_media"]}
            errors={{
              ...(aboutArtistError ? { aboutArtist: aboutArtistError } : {}),
              ...(artworkCommentaryError
                ? { artworkCommentary: artworkCommentaryError }
                : {}),
            }}
          />
        </div>
      </div>

      <div className="tw-mt-auto tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-bg-iron-950 tw-py-3">
        {identity.canSubmit && submissionPhase !== "success" && (
          <div className="tw-mx-auto tw-mb-2 tw-w-full tw-max-w-4xl tw-px-4 md:tw-px-8">
            <SubmissionSigningNote copy={editCopy?.signingNote} />
          </div>
        )}
        <output
          aria-live="polite"
          className="tw-mx-auto tw-block tw-w-full tw-max-w-4xl tw-px-4 md:tw-px-8"
        >
          {mediaUploadsInProgress && identity.status === "eligible" && (
            <span className="tw-mb-2 tw-block tw-text-sm tw-text-iron-300">
              {editCopy?.uploadsInProgress ??
                t(locale, "memes.submission.additionalInfo.uploadsInProgress")}
            </span>
          )}
        </output>
        <div className="tw-mx-auto tw-w-full tw-max-w-4xl tw-px-4 md:tw-px-8">
          <SubmissionSigningOutcome outcome={signingOutcome} />
        </div>
        <div className="tw-mx-auto tw-flex tw-w-full tw-max-w-4xl tw-flex-col tw-gap-2 tw-px-4 md:tw-flex-row md:tw-items-center md:tw-justify-between md:tw-gap-3 md:tw-px-8">
          <SubmissionIdentityPanel identity={identity} />
          <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2 md:tw-shrink-0">
            <Button
              variant="secondary"
              onClick={onBack}
              disabled={isSubmitting}
              className="tw-flex-1 !tw-border-transparent !tw-bg-transparent !tw-shadow-none md:tw-flex-none"
            >
              {t(locale, "memes.submission.action.back")}
            </Button>
            <SecondaryButton
              onClicked={onPreview}
              disabled={!canContinue || isSubmitting}
              className="tw-flex-1 md:tw-flex-none"
            >
              {t(locale, "memes.submission.action.preview")}
            </SecondaryButton>
            <SubmissionActionButton
              identity={identity}
              isFormValid={canContinue}
              isSubmitting={isSubmitting}
              submissionPhase={submissionPhase}
              uploadProgress={uploadProgress}
              submitLabel={resolvedSubmitLabel}
              onSubmit={onSubmit}
              labels={editCopy?.actionLabels}
              className="tw-flex-1 md:tw-flex-none"
            />
          </div>
        </div>
      </div>
    </motion.div>
  );
};

export default AdditionalInfoStep;
