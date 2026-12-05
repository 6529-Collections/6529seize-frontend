"use client";

import { presentationCompetition } from "@/helpers/competition-presentation.helpers";
import type { ApiWave } from "@/generated/models/ApiWave";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { EntryEditAgreementNote } from "./edit/EntryEditAgreementNote";
import { MemesSubmissionPreviewScreen } from "./preview/MemesSubmissionPreviewScreen";
import AdditionalInfoStep from "./steps/AdditionalInfoStep";
import AgreementStep from "./steps/AgreementStep";
import ArtworkStep from "./steps/ArtworkStep";
import { SubmissionStep } from "./types/Steps";
import type { SubmissionPhase } from "./ui/SubmissionProgress";
import { getResubmissionMediaTypeInfo } from "./utils/resubmissionMediaType";
import type { ArtworkSubmissionForm } from "./hooks/useArtworkSubmissionForm";
import type { MemesSubmissionIdentity } from "./hooks/useMemesSubmissionIdentity";
import type { SubmissionEditCopy } from "./ui/SubmissionActionButton";
import type { SubmissionSigningOutcome } from "./utils/submissionSigningOutcome";

interface MemesArtSubmissionStepContentProps {
  readonly restoreUploads?: boolean | undefined;
  readonly form: ArtworkSubmissionForm;
  readonly wave: ApiWave;
  readonly isPreviewMode: boolean;
  readonly previewDrop: ExtendedDrop | null;
  readonly isSubmitting: boolean;
  readonly submissionPhase: SubmissionPhase;
  readonly uploadProgress: number;
  readonly submissionError?: string | undefined;
  readonly signingOutcome?: SubmissionSigningOutcome | undefined;
  readonly submitLabel: string;
  /**
   * Editing an entry: collaborators can't change, so no picker, and the
   * artwork step notes the terms agreed to when submitting.
   */
  readonly editing?: boolean | undefined;
  /** An edit's button labels and signing guidance. */
  readonly editCopy?: SubmissionEditCopy | undefined;
  readonly identity: MemesSubmissionIdentity;
  readonly onClose: () => void;
  readonly onContinueFromTerms: () => void;
  readonly onBackToEdit: () => void;
  readonly onBackFromAdditionalInfo: () => void;
  readonly onOpenPreview: () => void;
  readonly onSubmitClick: () => void;
  readonly onArtworkCommentaryMediaChange: (media: string[]) => void;
  readonly onPreviewImageChange: (url: string) => void;
  readonly onPromoVideoChange: (url: string) => void;
}

/** Wire the active submission step to its draft, including the optional public plan. */
export function MemesArtSubmissionStepContent({
  restoreUploads,
  form,
  wave,
  isPreviewMode,
  previewDrop,
  isSubmitting,
  submissionPhase,
  uploadProgress,
  submissionError,
  signingOutcome = null,
  submitLabel,
  editing = false,
  editCopy,
  identity,
  onClose,
  onContinueFromTerms,
  onBackToEdit,
  onBackFromAdditionalInfo,
  onOpenPreview,
  onSubmitClick,
  onArtworkCommentaryMediaChange,
  onPreviewImageChange,
  onPromoVideoChange,
}: MemesArtSubmissionStepContentProps) {
  const fileInfo = form.selectedFile
    ? {
        name: form.selectedFile.name,
        size: form.selectedFile.size,
      }
    : null;

  const mediaTypeInfo = (() => {
    if (form.mediaSource === "upload" && form.selectedFile) {
      return getResubmissionMediaTypeInfo({
        mimeType: form.selectedFile.type,
        fileName: form.selectedFile.name,
      });
    }
    if (form.mediaSource === "upload" && form.existingMedia) {
      return getResubmissionMediaTypeInfo({
        mimeType: form.existingMedia.mimeType,
        url: form.existingMedia.url,
      });
    }
    if (form.mediaSource === "url" && form.isExternalMediaValid) {
      return getResubmissionMediaTypeInfo({
        mimeType: form.externalMediaMimeType,
        url: form.externalMediaUrl,
      });
    }
    return { label: null, isInteractive: false };
  })();

  const terms = wave.participation.terms;
  const previewRequiredMediaType = mediaTypeInfo.label;
  const requiresPreviewImage = previewRequiredMediaType !== null;
  const requiresPromoVideoOption = mediaTypeInfo.isInteractive;

  switch (form.currentStep) {
    case SubmissionStep.AGREEMENT:
      return (
        <AgreementStep
          wave={wave}
          agreements={form.agreements}
          reviewRequired={form.agreementReviewRequired}
          setAgreements={form.setAgreements}
          onContinue={onContinueFromTerms}
        />
      );

    case SubmissionStep.ARTWORK:
      return (
        <ArtworkStep
          agreementNote={
            editing && form.agreedWhenSubmitted && terms ? (
              <EntryEditAgreementNote terms={terms} />
            ) : undefined
          }
          competition={presentationCompetition(wave)}
          proposalFrame={form.proposalFrame}
          onProposalFrameChange={form.setProposalFrame}
          collaborators={form.collaborators}
          {...(editing ? {} : { onCollaboratorsChange: form.setCollaborators })}
          traits={form.traits}
          artworkUploaded={form.artworkUploaded}
          artworkUrl={form.artworkUrl}
          uploadError={form.uploadError}
          artworkMimeType={
            form.selectedFile?.type ?? form.existingMedia?.mimeType ?? null
          }
          setArtworkUploaded={form.setArtworkUploaded}
          handleFileSelect={form.handleFileSelect}
          mediaSource={form.mediaSource}
          setMediaSource={form.setMediaSource}
          externalHash={form.externalMediaHashInput}
          externalProvider={form.externalMediaProvider}
          externalConstructedUrl={form.externalMediaUrl}
          externalPreviewUrl={form.externalMediaPreviewUrl}
          externalMimeType={form.externalMediaMimeType}
          externalError={form.externalMediaError}
          externalValidationStatus={form.externalMediaValidationStatus}
          isExternalMediaValid={form.isExternalMediaValid}
          onExternalHashChange={form.setExternalMediaHash}
          onExternalProviderChange={form.setExternalMediaProvider}
          onExternalMimeTypeChange={form.setExternalMediaMimeType}
          onClearExternalMedia={form.clearExternalMedia}
          onSubmit={form.handleContinueFromArtwork}
          onCancel={onClose}
          updateTraitField={form.updateTraitField}
          setTraits={form.setTraits}
          isAdditionalActionPromised={form.isAdditionalActionPromised}
          onAdditionalActionPromisedChange={form.setAdditionalActionPromised}
          additionalActionPlan={
            form.operationalData.additional_action_plan ?? ""
          }
          onAdditionalActionPlanChange={form.setAdditionalActionPlan}
          isSubmitting={isSubmitting}
          submissionPhase={submissionPhase}
          uploadProgress={uploadProgress}
          fileInfo={fileInfo}
          submissionError={submissionError}
        />
      );

    case SubmissionStep.ADDITIONAL_INFO:
      if (isPreviewMode && previewDrop) {
        return (
          <MemesSubmissionPreviewScreen
            collaborators={form.collaborators}
            proposalCard={
              form.proposalFrame
                ? {
                    layout: form.proposalFrame,
                    title: form.traits.title,
                    mediaUrl: form.artworkUrl,
                    mimeType:
                      form.mediaSource === "url"
                        ? form.externalMediaMimeType
                        : (form.selectedFile?.type ??
                          form.existingMedia?.mimeType ??
                          "image/png"),
                  }
                : undefined
            }
            previewDrop={previewDrop}
            onBackToEdit={onBackToEdit}
            onSubmit={onSubmitClick}
            identity={identity}
            isSubmitting={isSubmitting}
            signingOutcome={signingOutcome}
            submissionPhase={submissionPhase}
            uploadProgress={uploadProgress}
            submitLabel={submitLabel}
            editCopy={editCopy}
          />
        );
      }

      return (
        <AdditionalInfoStep
          restoreUploads={restoreUploads}
          traits={form.traits}
          isAdditionalActionPromised={form.isAdditionalActionPromised}
          additionalActionPlan={
            form.operationalData.additional_action_plan ?? ""
          }
          airdropEntries={form.operationalData.airdrop_config}
          onAirdropEntriesChange={form.setAirdropConfig}
          paymentInfo={form.operationalData.payment_info}
          onPaymentInfoChange={form.setPaymentInfo}
          allowlistBatches={form.operationalData.allowlist_batches}
          supportingMedia={
            form.operationalData.additional_media.artwork_commentary_media
          }
          artworkCommentary={form.operationalData.commentary}
          aboutArtist={form.operationalData.about_artist}
          previewImage={form.operationalData.additional_media.preview_image}
          promoVideo={form.operationalData.additional_media.promo_video}
          requiresPreviewImage={requiresPreviewImage}
          requiresPromoVideoOption={requiresPromoVideoOption}
          previewRequiredMediaType={previewRequiredMediaType}
          onBatchesChange={form.setAllowlistBatches}
          onSupportingMediaChange={onArtworkCommentaryMediaChange}
          onPreviewImageChange={onPreviewImageChange}
          onPromoVideoChange={onPromoVideoChange}
          onArtworkCommentaryChange={form.setCommentary}
          onAboutArtistChange={form.setAboutArtist}
          onBack={onBackFromAdditionalInfo}
          onPreview={onOpenPreview}
          onSubmit={onSubmitClick}
          identity={identity}
          isSubmitting={isSubmitting}
          signingOutcome={signingOutcome}
          submissionPhase={submissionPhase}
          uploadProgress={uploadProgress}
          submitLabel={submitLabel}
          editCopy={editCopy}
        />
      );
  }

  return null;
}
