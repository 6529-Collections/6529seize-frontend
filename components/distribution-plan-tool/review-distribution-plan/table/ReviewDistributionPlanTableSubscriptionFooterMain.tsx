"use client";

import AirdropPolicyPill from "@/components/drop-forge/AirdropPolicyPill";
import { ApiMemesAirdropPolicy } from "@/generated/models/ApiMemesAirdropPolicy";
import type { AllowlistDescription } from "@/components/allowlist-tool/allowlist-tool.types";
import CircleLoader, {
  CircleLoaderSize,
} from "@/components/distribution-plan-tool/common/CircleLoader";
import Button from "@/components/utils/button/Button";
import type { DistributionOverview } from "@/generated/models/DistributionOverview";
import type { DistributionPhoto } from "@/generated/models/DistributionPhoto";
import type { PhaseAirdrop } from "@/generated/models/PhaseAirdrop";
import { formatAddress } from "@/helpers/Helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/drop-forge";
import "@/i18n/namespaces/emma";
import {
  CheckCircleIcon,
  InformationCircleIcon,
  XCircleIcon,
} from "@heroicons/react/24/outline";
import Image from "next/image";
import Link from "next/link";
import { FinalizedDistributionCounts } from "./FinalizedDistributionCounts";
import clsx from "clsx";
import styles from "./ReviewDistributionPlanTable.module.css";
import { type ReactElement, type ReactNode, useId, useState } from "react";
import {
  type DistributionAirdropsPhase,
  DistributionPhaseAirdropsModal,
} from "./ReviewDistributionPlanTableSubscriptionFooterPhaseAirdrops";
import {
  ReviewDistributionPlanTableSubscriptionFooterModal,
  type ReviewDialogSelection,
} from "./ReviewDistributionPlanTableSubscriptionFooterModal";
import { DistributionPhaseAirdropsViewerModal } from "./ReviewDistributionPlanTableSubscriptionFooterPhaseAirdropsViewer";
import {
  GithubUploadModal,
  getDistributionGithubUrl,
  type GithubUploadResult,
} from "./ReviewDistributionPlanTableSubscriptionFooterGithubUploadModal";
import { DistributionPhotosViewerModal } from "./ReviewDistributionPlanTableSubscriptionFooterPhotosViewer";
import {
  AirdropAssetRow,
  NetworkMuseumAirdropAssetRow,
  PhotosAssetRow,
} from "./ReviewDistributionPlanTableSubscriptionAssetRows";

function getPublishBlockReason(
  overview: DistributionOverview | null
): MessageKey | null {
  if (!overview?.is_normalized) return "emma.review.publishNeedsFinalization";
  if (overview.photos_count <= 0) return "emma.review.publishNeedsPhotos";
  if (overview.airdrop_policy === ApiMemesAirdropPolicy.NetworkMuseum)
    return overview.network_museum_airdrops_count === 1
      ? null
      : "emma.review.publishNeedsNetworkMuseum";
  if (overview.artist_airdrops_count + overview.team_airdrops_count <= 0)
    return "emma.review.publishNeedsAirdrops";
  return null;
}

const footerSectionClass =
  "tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-white/10 tw-py-5";
const footerHeadingClass =
  "tw-m-0 tw-text-sm tw-font-semibold tw-text-iron-100";
const footerActionRowClass =
  "tw-flex tw-flex-col tw-gap-x-4 tw-gap-y-2 @[36rem]:tw-flex-row @[36rem]:tw-flex-wrap @[36rem]:tw-items-center";
const footerActionsClass =
  "tw-flex tw-min-w-0 tw-flex-col tw-gap-2 @[36rem]:tw-ml-auto @[36rem]:tw-flex-row @[36rem]:tw-flex-wrap @[36rem]:tw-items-start @[36rem]:tw-justify-end";

function StableLabel({
  busy,
  busyLabel,
  children,
}: Readonly<{ busy: boolean; busyLabel: string; children: ReactNode }>) {
  return (
    <span className="tw-relative tw-inline-flex tw-items-center tw-justify-center">
      <span
        className={`tw-inline-flex tw-items-center tw-justify-center tw-gap-2 ${busy ? "tw-invisible" : ""}`}
      >
        {children}
      </span>
      {busy && (
        <span className="tw-absolute tw-inset-0 tw-flex tw-items-center tw-justify-center tw-gap-1.5">
          <CircleLoader />
          {busyLabel}
        </span>
      )}
    </span>
  );
}

function ManualFinalizeButton({
  normalized,
  loadingOverview,
  finalizing,
  resetting,
  onFinalize,
}: Readonly<{
  normalized: boolean | undefined;
  loadingOverview: boolean;
  finalizing: boolean;
  resetting: boolean;
  onFinalize: () => void;
}>) {
  const locale = useBrowserLocale();
  const statusId = useId();
  const hasStatus = !loadingOverview && normalized !== undefined;
  const StatusIcon = normalized ? CheckCircleIcon : XCircleIcon;

  return (
    <>
      <Button
        variant="secondary"
        onClick={onFinalize}
        disabled={finalizing || resetting}
        aria-busy={finalizing}
        aria-describedby={hasStatus ? statusId : undefined}
      >
        <StableLabel
          busy={finalizing}
          busyLabel={t(locale, "emma.review.finalizing")}
        >
          {t(locale, "emma.review.finalize")}
          <span
            className="tw-inline-flex tw-size-6 tw-shrink-0 tw-items-center tw-justify-center"
            aria-hidden="true"
          >
            {loadingOverview && <CircleLoader size={CircleLoaderSize.SMALL} />}
            {hasStatus && (
              <StatusIcon
                className={`tw-size-6 ${normalized ? "tw-text-emerald-400" : "tw-text-error"}`}
              />
            )}
          </span>
        </StableLabel>
      </Button>
      {hasStatus && (
        <span id={statusId} className="tw-sr-only">
          {t(
            locale,
            normalized ? "emma.review.finalized" : "emma.review.notFinalized"
          )}
        </span>
      )}
    </>
  );
}

function PreparationSection({
  processingControl,
  finalizeControl,
  status,
  children,
}: Readonly<{
  processingControl: ReactElement | undefined;
  finalizeControl: ReactElement | undefined;
  status: string | undefined;
  children?: ReactNode;
}>) {
  const locale = useBrowserLocale();
  const [showPreparationHelp, setShowPreparationHelp] = useState(false);

  return (
    <>
      <section
        aria-label={t(locale, "emma.review.prepare")}
        className={clsx(footerSectionClass, styles["preparationSection"])}
      >
        <div className={footerActionRowClass}>
          <div className="tw-flex tw-min-h-10 tw-items-center tw-gap-2">
            <h3 className={footerHeadingClass}>
              {t(locale, "emma.review.prepare")}
            </h3>
            <Button
              variant="ghost"
              size="xs"
              className="tw-w-8 !tw-px-0"
              aria-label={t(locale, "emma.review.preparationHelp")}
              aria-haspopup="dialog"
              title={t(locale, "emma.review.preparationHelp")}
              onClick={() => setShowPreparationHelp(true)}
            >
              <InformationCircleIcon
                className="tw-size-[18px]"
                aria-hidden="true"
              />
            </Button>
          </div>
          {(processingControl !== undefined ||
            finalizeControl !== undefined) && (
            <div className={footerActionsClass}>
              {processingControl}
              {finalizeControl}
            </div>
          )}
        </div>
        {status && (
          <output className="tw-mt-2 tw-block tw-text-sm tw-text-iron-300">
            {status}
          </output>
        )}
        {children}
      </section>
      <ReviewDistributionPlanTableSubscriptionFooterModal
        show={showPreparationHelp}
        onClose={() => setShowPreparationHelp(false)}
        title={t(locale, "emma.review.prepare")}
        size="lg"
        closeButton={false}
        footer={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setShowPreparationHelp(false)}
            data-autofocus
          >
            {t(locale, "common.close")}
          </Button>
        }
      >
        <dl className="tw-m-0 tw-flex tw-flex-col tw-gap-3 tw-text-sm tw-leading-6 tw-text-iron-300">
          <div>
            <dt className="tw-font-semibold">
              {t(locale, "dropForge.prepareManually")}
            </dt>
            <dd className="tw-m-0">{t(locale, "emma.review.manualHelp")}</dd>
          </div>
          <div>
            <dt className="tw-font-semibold">
              {t(locale, "dropForge.process")}
            </dt>
            <dd className="tw-m-0">
              {t(locale, "emma.review.backgroundHelp")}
            </dd>
          </div>
          <div>
            <dt className="tw-font-semibold">
              {t(locale, "emma.review.reset")}
            </dt>
            <dd className="tw-m-0">{t(locale, "emma.review.resetHelp")}</dd>
          </div>
        </dl>
      </ReviewDistributionPlanTableSubscriptionFooterModal>
    </>
  );
}

export function SubscriptionFooterMain({
  contract,
  confirmedTokenId,
  distributionPlan,
  overview,
  isLoadingOverview,
  onRetryOverview,
  isResetting,
  isUploading,
  uploadingAirdropsPhase,
  downloadingAirdropsPhases,
  isFinalizing,
  isUploadingToGithub,
  showGithubModal,
  githubUploadResult,
  githubUploadError,
  photosDialog,
  airdropUploadDialog,
  airdropViewerDialog,
  viewedPhotos,
  viewedPhotosError,
  viewedAirdrops,
  viewedAirdropsError,
  viewingPhotos,
  viewingAirdropsPhase,
  onChangeTokenId,
  onResetSubscriptions,
  onShowUploadAirdrops,
  onShowViewAirdrops,
  onShowPhotos,
  onDownloadAirdrops,
  canShareAirdrops = false,
  onShareAirdrops,
  processingControl,
  preparationStatus,
  showManualFinalize,
  onFinalize,
  onUploadToGithub,
  onCloseGithubModal,
  onSavePhotos,
  onUploadAirdrops,
  onClosePhotos,
  onCloseUploadAirdrops,
  onCloseViewAirdrops,
  onPhotosAfterLeave,
  onAirdropUploadAfterLeave,
  onAirdropViewerAfterLeave,
}: Readonly<{
  contract: string;
  confirmedTokenId: string;
  distributionPlan: AllowlistDescription | null;
  overview: DistributionOverview | null;
  isLoadingOverview: boolean;
  onRetryOverview?: (() => void) | undefined;
  isResetting: boolean;
  isUploading: boolean;
  uploadingAirdropsPhase: DistributionAirdropsPhase | null;
  downloadingAirdropsPhases: Record<DistributionAirdropsPhase, boolean>;
  isFinalizing: boolean;
  isUploadingToGithub: boolean;
  showGithubModal: boolean;
  githubUploadResult: GithubUploadResult | null;
  githubUploadError: string | null;
  photosDialog: ReviewDialogSelection<{ mode: "upload" | "view" }> | null;
  airdropUploadDialog: ReviewDialogSelection<DistributionAirdropsPhase> | null;
  airdropViewerDialog: ReviewDialogSelection<DistributionAirdropsPhase> | null;
  viewedPhotos: DistributionPhoto[];
  viewedPhotosError: string | null;
  viewedAirdrops: PhaseAirdrop[];
  viewedAirdropsError: string | null;
  viewingPhotos: boolean;
  viewingAirdropsPhase: DistributionAirdropsPhase | null;
  onChangeTokenId: () => void;
  onResetSubscriptions: () => void;
  onShowUploadAirdrops: (phase: DistributionAirdropsPhase) => void;
  onShowViewAirdrops: (phase: DistributionAirdropsPhase) => void;
  onShowPhotos: (mode: "upload" | "view") => void;
  onDownloadAirdrops: (phase: DistributionAirdropsPhase) => void;
  /** Phone apps that save the CSV to the device also offer Share. */
  canShareAirdrops?: boolean | undefined;
  onShareAirdrops?: ((phase: DistributionAirdropsPhase) => void) | undefined;
  processingControl?: ReactElement | undefined;
  preparationStatus?: string | undefined;
  showManualFinalize: boolean;
  onFinalize: () => void;
  onUploadToGithub: () => void;
  onCloseGithubModal: () => void;
  onSavePhotos: (photos: readonly (string | File)[]) => Promise<string | null>;
  onUploadAirdrops: (
    contract: string,
    tokenId: string,
    phase: DistributionAirdropsPhase,
    csvContent: string
  ) => Promise<boolean>;
  onClosePhotos: () => void;
  onCloseUploadAirdrops: () => void;
  onCloseViewAirdrops: () => void;
  onPhotosAfterLeave: () => void;
  onAirdropUploadAfterLeave: () => void;
  onAirdropViewerAfterLeave: () => void;
}>) {
  const locale = useBrowserLocale();
  const publishStatusId = useId();
  const conflictingMuseumAllocation =
    overview?.airdrop_policy === ApiMemesAirdropPolicy.Epoch1 &&
    (overview.network_museum_airdrops_count ?? 0) > 0;
  const publishBlockReason = conflictingMuseumAllocation
    ? "emma.review.epochOneMuseumConflict"
    : getPublishBlockReason(overview);
  const publishStatusKey = isLoadingOverview
    ? "emma.review.checkingDistribution"
    : publishBlockReason;
  const published = overview?.github_publication;
  const claim = Number(confirmedTokenId);
  const networkMuseum =
    overview?.airdrop_policy === ApiMemesAirdropPolicy.NetworkMuseum;

  return (
    <div className="tw-min-w-0 tw-pb-3 tw-@container">
      <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-3 tw-py-4">
        <span className="tw-text-sm tw-text-iron-400">
          {t(locale, "emma.review.contractAndToken", {
            contract: formatAddress(contract),
            tokenId: confirmedTokenId,
          })}
        </span>
        <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2">
          <AirdropPolicyPill policy={overview?.airdrop_policy} />
          <Button variant="secondary" size="sm" onClick={onChangeTokenId}>
            {t(locale, "emma.review.changeToken")}
          </Button>
          <Button
            variant="destructiveOutline"
            size="sm"
            onClick={onResetSubscriptions}
            aria-busy={isResetting}
            disabled={isResetting}
          >
            <StableLabel
              busy={isResetting}
              busyLabel={t(locale, "emma.review.resetting")}
            >
              {t(locale, "emma.review.reset")}
            </StableLabel>
          </Button>
        </div>
      </div>
      {(["artist", "team"] as const)
        .filter((phase) => !networkMuseum || phase === "artist")
        .map((phase) => (
          <AirdropAssetRow
            key={phase}
            phase={phase}
            overview={overview}
            loadingCount={isLoadingOverview}
            viewing={viewingAirdropsPhase === phase}
            uploading={uploadingAirdropsPhase === phase}
            uploadDisabled={
              uploadingAirdropsPhase !== null ||
              (phase === "team" && conflictingMuseumAllocation)
            }
            downloading={downloadingAirdropsPhases[phase]}
            onView={() => onShowViewAirdrops(phase)}
            onUpload={() => onShowUploadAirdrops(phase)}
            onDownload={() => onDownloadAirdrops(phase)}
            onShare={
              canShareAirdrops ? () => onShareAirdrops?.(phase) : undefined
            }
          />
        ))}
      {networkMuseum && (
        <NetworkMuseumAirdropAssetRow
          count={overview.network_museum_airdrops_count ?? 0}
          loading={isLoadingOverview}
        />
      )}
      <PreparationSection
        processingControl={processingControl}
        finalizeControl={
          showManualFinalize ? (
            <ManualFinalizeButton
              normalized={overview?.is_normalized}
              loadingOverview={isLoadingOverview}
              finalizing={isFinalizing}
              resetting={isResetting}
              onFinalize={onFinalize}
            />
          ) : undefined
        }
        status={preparationStatus}
      >
        {overview?.is_normalized &&
          Number.isSafeInteger(claim) &&
          claim > 0 && <FinalizedDistributionCounts claim={claim} />}
      </PreparationSection>
      <PhotosAssetRow
        photoCount={overview?.photos_count}
        loading={isLoadingOverview}
        saving={isUploading}
        onRetry={onRetryOverview}
        onShowPhotos={onShowPhotos}
      />
      <section
        aria-label={t(locale, "emma.review.publish")}
        className={footerSectionClass}
      >
        <div className={footerActionRowClass}>
          <div className="tw-flex tw-min-h-11 tw-flex-col tw-justify-center tw-gap-1">
            <h3 className={footerHeadingClass}>
              {t(locale, "emma.review.publish")}
            </h3>
            {publishStatusKey && (
              <p
                id={publishStatusId}
                className="tw-m-0 tw-text-sm tw-text-iron-400"
              >
                {t(locale, publishStatusKey)}
              </p>
            )}
            {published && (
              <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-x-2 tw-gap-y-1 tw-text-sm">
                <span
                  className={
                    published.photos_changed
                      ? "tw-text-iron-200"
                      : "tw-text-emerald-400"
                  }
                >
                  {t(
                    locale,
                    published.photos_changed
                      ? "emma.review.photosChanged"
                      : "emma.review.published"
                  )}
                </span>
                <span aria-hidden="true" className="tw-text-iron-400">
                  ·
                </span>
                <Link
                  href={getDistributionGithubUrl(published.folder)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="tw-text-primary-300"
                >
                  {t(locale, "emma.review.viewOnGitHub")}
                </Link>
              </div>
            )}
          </div>
          <div className={footerActionsClass}>
            <Button
              variant="secondary"
              onClick={onUploadToGithub}
              disabled={
                isUploadingToGithub ||
                isResetting ||
                isLoadingOverview ||
                publishBlockReason !== null
              }
              aria-busy={isUploadingToGithub}
              aria-describedby={publishStatusKey ? publishStatusId : undefined}
            >
              <StableLabel
                busy={isUploadingToGithub}
                busyLabel={t(locale, "emma.review.publishing")}
              >
                <Image
                  src="/github.png"
                  alt=""
                  width={18}
                  height={18}
                  unoptimized
                  className="tw-shrink-0 tw-invert"
                />
                {t(
                  locale,
                  published
                    ? "emma.review.republish"
                    : "emma.review.publishToGithub"
                )}
              </StableLabel>
            </Button>
          </div>
        </div>
      </section>
      <GithubUploadModal
        show={showGithubModal}
        onClose={onCloseGithubModal}
        onRetry={onUploadToGithub}
        isLoading={isUploadingToGithub}
        result={githubUploadResult}
        apiError={githubUploadError}
      />
      {distributionPlan && (
        <>
          {photosDialog && (
            <DistributionPhotosViewerModal
              key={confirmedTokenId}
              show={photosDialog.isOpen}
              onAfterLeave={onPhotosAfterLeave}
              initialUpload={photosDialog.value.mode === "upload"}
              confirmedTokenId={confirmedTokenId}
              photos={viewedPhotos}
              isLoading={viewingPhotos}
              error={viewedPhotosError}
              isSaving={isUploading}
              onSave={onSavePhotos}
              handleClose={onClosePhotos}
            />
          )}
          {airdropUploadDialog &&
            (!networkMuseum || airdropUploadDialog.value !== "team") && (
              <DistributionPhaseAirdropsModal
                show={airdropUploadDialog.isOpen}
                onAfterLeave={onAirdropUploadAfterLeave}
                plan={distributionPlan}
                phase={airdropUploadDialog.value}
                isUploading={
                  uploadingAirdropsPhase === airdropUploadDialog.value
                }
                handleClose={onCloseUploadAirdrops}
                confirmedTokenId={confirmedTokenId}
                onUpload={onUploadAirdrops}
              />
            )}
          {airdropViewerDialog &&
            (!networkMuseum || airdropViewerDialog.value !== "team") && (
              <DistributionPhaseAirdropsViewerModal
                show={airdropViewerDialog.isOpen}
                onAfterLeave={onAirdropViewerAfterLeave}
                phase={airdropViewerDialog.value}
                confirmedTokenId={confirmedTokenId}
                rows={viewedAirdrops}
                isLoading={viewingAirdropsPhase === airdropViewerDialog.value}
                error={viewedAirdropsError}
                handleClose={onCloseViewAirdrops}
              />
            )}
        </>
      )}
    </div>
  );
}
