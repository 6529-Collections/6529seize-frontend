"use client";

import type { AllowlistDescription } from "@/components/allowlist-tool/allowlist-tool.types";
import CircleLoader, {
  CircleLoaderSize,
} from "@/components/distribution-plan-tool/common/CircleLoader";
import Button from "@/components/utils/button/Button";
import DropActionTooltip from "@/components/waves/drops/DropActionTooltip";
import type { DistributionOverview } from "@/generated/models/DistributionOverview";
import type { DistributionPhoto } from "@/generated/models/DistributionPhoto";
import type { PhaseAirdrop } from "@/generated/models/PhaseAirdrop";
import { formatAddress } from "@/helpers/Helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/drop-forge";
import "@/i18n/namespaces/emma";
import { faDownload, faUpload } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  CheckCircleIcon,
  EyeIcon,
  InformationCircleIcon,
  XCircleIcon,
} from "@heroicons/react/24/outline";
import {
  Dialog,
  DialogBackdrop,
  DialogPanel,
  DialogTitle,
} from "@headlessui/react";
import Image from "next/image";
import Link from "next/link";
import { FinalizedDistributionCounts } from "./FinalizedDistributionCounts";
import clsx from "clsx";
import styles from "./ReviewDistributionPlanTable.module.css";
import {
  type ComponentProps,
  type ReactElement,
  type ReactNode,
  useId,
  useState,
} from "react";
import {
  type DistributionAirdropsPhase,
  DistributionPhaseAirdropsModal,
} from "./ReviewDistributionPlanTableSubscriptionFooterPhaseAirdrops";
import { ConfirmTokenIdModal } from "./ReviewDistributionPlanTableSubscriptionFooterConfirmTokenId";
import { DistributionPhaseAirdropsViewerModal } from "./ReviewDistributionPlanTableSubscriptionFooterPhaseAirdropsViewer";
import {
  GithubUploadModal,
  getDistributionGithubUrl,
  type GithubUploadResult,
} from "./ReviewDistributionPlanTableSubscriptionFooterGithubUploadModal";
import { DistributionPhotosViewerModal } from "./ReviewDistributionPlanTableSubscriptionFooterPhotosViewer";
import {
  formatAirdropCounts,
  formatAssetCount,
} from "./ReviewDistributionPlanTableSubscription.utils";

function getPublishBlockReason(
  overview: DistributionOverview | null
): MessageKey | null {
  if (!overview?.is_normalized) return "emma.review.publishNeedsFinalization";
  if (overview.photos_count <= 0) return "emma.review.publishNeedsPhotos";
  const airdrops =
    overview.artist_airdrops_count + overview.team_airdrops_count;
  if (airdrops <= 0) return "emma.review.publishNeedsAirdrops";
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
const assetIconClass = "tw-size-9 [@media(pointer:coarse)]:tw-size-11";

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

type AssetActionProps = {
  label: string;
  viewing: boolean;
  uploading: boolean;
  uploadDisabled?: boolean;
  onView: () => void;
  onUpload: () => void;
};

function AssetActions({
  label,
  viewing,
  uploading,
  uploadDisabled = false,
  onView,
  onUpload,
}: Readonly<AssetActionProps>) {
  const locale = useBrowserLocale();
  return (
    <>
      <DropActionTooltip
        content={t(locale, "emma.review.view")}
        disabled={viewing}
      >
        <Button
          variant="secondary"
          size={null}
          className={assetIconClass}
          loading={viewing}
          hideChildrenWhenLoading
          aria-label={t(locale, "emma.review.viewAsset", { asset: label })}
          aria-haspopup="dialog"
          onClick={onView}
        >
          <EyeIcon className="tw-size-4" aria-hidden="true" />
        </Button>
      </DropActionTooltip>
      <DropActionTooltip
        content={t(locale, "emma.review.upload")}
        disabled={uploadDisabled || uploading}
      >
        <Button
          variant="secondary"
          size={null}
          className={assetIconClass}
          disabled={uploadDisabled}
          loading={uploading}
          hideChildrenWhenLoading
          aria-label={t(locale, "emma.review.uploadAsset", { asset: label })}
          aria-haspopup="dialog"
          onClick={onUpload}
        >
          <FontAwesomeIcon
            icon={faUpload}
            className="tw-size-3.5"
            aria-hidden="true"
          />
        </Button>
      </DropActionTooltip>
    </>
  );
}

function AssetRow({
  label,
  count,
  loadingCount,
  download,
  ...actions
}: Readonly<
  AssetActionProps & {
    count: string;
    loadingCount: boolean;
    download?: ReactNode;
  }
>) {
  return (
    <div className="tw-grid tw-grid-cols-[minmax(0,1fr)_auto] tw-items-center tw-gap-x-4 tw-gap-y-2 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-white/10 tw-py-3 @[36rem]:tw-grid-cols-[minmax(0,1fr)_minmax(9rem,24%)_auto]">
      <span className="tw-text-sm tw-font-medium tw-text-iron-100">
        {label}
      </span>
      <span className="tw-justify-self-end tw-text-right tw-text-sm tw-tabular-nums tw-text-iron-400 @[36rem]:tw-justify-self-start @[36rem]:tw-text-left">
        {loadingCount ? "…" : count}
      </span>
      <div className="tw-col-span-2 tw-flex tw-justify-end tw-gap-2 @[36rem]:tw-col-span-1">
        <AssetActions label={label} {...actions} />
        {download}
      </div>
    </div>
  );
}

function AirdropAssetRow({
  phase,
  overview,
  loadingCount,
  downloading,
  onDownload,
  ...assetActions
}: Readonly<{
  phase: DistributionAirdropsPhase;
  overview: DistributionOverview | null;
  downloading: boolean;
  onDownload: () => void;
}> &
  Pick<
    ComponentProps<typeof AssetRow>,
    | "loadingCount"
    | "viewing"
    | "uploading"
    | "uploadDisabled"
    | "onView"
    | "onUpload"
  >) {
  const locale = useBrowserLocale();
  const isArtist = phase === "artist";
  const label = t(
    locale,
    isArtist ? "emma.review.assetArtist" : "emma.review.assetTeam"
  );
  const addresses =
    (isArtist
      ? overview?.artist_airdrops_addresses
      : overview?.team_airdrops_addresses) ?? 0;
  const count =
    (isArtist
      ? overview?.artist_airdrops_count
      : overview?.team_airdrops_count) ?? 0;
  const downloadLabel = t(locale, "emma.review.downloadAsset", {
    asset: label,
  });

  return (
    <AssetRow
      {...assetActions}
      label={label}
      count={formatAirdropCounts(locale, addresses, count)}
      loadingCount={loadingCount}
      download={
        <DropActionTooltip
          content={t(locale, "emma.review.downloadCsv")}
          disabled={loadingCount || count === 0}
        >
          <Button
            variant="secondary"
            size={null}
            className={assetIconClass}
            onClick={onDownload}
            disabled={loadingCount || count === 0}
            loading={downloading}
            hideChildrenWhenLoading
            aria-label={downloadLabel}
          >
            <FontAwesomeIcon
              icon={faDownload}
              className="tw-size-3.5"
              aria-hidden="true"
            />
          </Button>
        </DropActionTooltip>
      }
    />
  );
}

function PhotosAssetRow({
  photoCount,
  loading,
  saving,
  onRetry,
  onShowPhotos,
}: Readonly<{
  photoCount: number | undefined;
  loading: boolean;
  saving: boolean;
  onRetry: (() => void) | undefined;
  onShowPhotos: (mode: "upload" | "view") => void;
}>) {
  const locale = useBrowserLocale();
  const photosLabel = t(locale, "emma.review.assetPhotos");
  const photoAction = (photoCount ?? 0) > 0 ? "view" : "upload";
  return (
    <section aria-label={photosLabel} className={styles["photosSection"]}>
      <div className="tw-grid tw-grid-cols-[minmax(0,1fr)_auto_auto] tw-items-center tw-gap-x-4 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-white/10 tw-py-3 @[36rem]:tw-grid-cols-[minmax(0,1fr)_minmax(9rem,24%)_7.75rem] [@media(pointer:coarse)]:@[36rem]:tw-grid-cols-[minmax(0,1fr)_minmax(9rem,24%)_9.25rem]">
        <span className="tw-text-sm tw-font-medium tw-text-iron-100">
          {photosLabel}
        </span>
        <span className="tw-text-sm tw-tabular-nums tw-text-iron-400">
          {photoCount === undefined
            ? "—"
            : formatAssetCount(
                locale,
                "emma.review.photosOne",
                "emma.review.photosOther",
                photoCount
              )}
        </span>
        {onRetry && (
          <Button
            variant="secondary"
            size="sm"
            className="tw-min-w-24 tw-justify-self-end"
            disabled={loading}
            aria-label={t(locale, "emma.review.retryPhotosOverview")}
            onClick={onRetry}
          >
            {t(locale, "emma.review.retryDialog")}
          </Button>
        )}
        {photoCount !== undefined && (
          <div className="tw-justify-self-end">
            <DropActionTooltip
              content={t(
                locale,
                photoAction === "view"
                  ? "emma.review.view"
                  : "emma.review.upload"
              )}
              disabled={loading || saving}
            >
              <Button
                variant="secondary"
                size={null}
                className={assetIconClass}
                disabled={loading || saving}
                aria-haspopup="dialog"
                aria-label={t(
                  locale,
                  photoAction === "view"
                    ? "emma.review.viewAsset"
                    : "emma.review.uploadAsset",
                  { asset: photosLabel }
                )}
                onClick={() => onShowPhotos(photoAction)}
              >
                {photoAction === "view" ? (
                  <EyeIcon className="tw-size-4" aria-hidden="true" />
                ) : (
                  <FontAwesomeIcon
                    icon={faUpload}
                    className="tw-size-3.5"
                    aria-hidden="true"
                  />
                )}
              </Button>
            </DropActionTooltip>
          </div>
        )}
      </div>
    </section>
  );
}

function PreparationSection({
  choice,
  processingControl,
  finalizeControl,
  status,
  children,
}: Readonly<{
  choice: ReactElement | undefined;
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
          {(choice !== undefined ||
            processingControl !== undefined ||
            finalizeControl !== undefined) && (
            <div className={footerActionsClass}>
              {choice}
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
      <Dialog
        open={showPreparationHelp}
        onClose={setShowPreparationHelp}
        className="tailwind-scope tw-relative tw-z-[1100]"
      >
        <DialogBackdrop className="tw-fixed tw-inset-0 tw-bg-black/70" />
        <div className="tw-fixed tw-inset-0 tw-flex tw-items-center tw-justify-center tw-p-4">
          <DialogPanel className="tw-max-h-full tw-w-full tw-max-w-lg tw-overflow-y-auto tw-rounded-xl tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-950 tw-p-5 tw-shadow-2xl">
            <div className="tw-mb-4 tw-flex tw-items-center tw-justify-between tw-gap-4">
              <DialogTitle className="tw-m-0 tw-text-lg tw-font-semibold tw-text-iron-100">
                {t(locale, "emma.review.prepare")}
              </DialogTitle>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setShowPreparationHelp(false)}
                data-autofocus
              >
                {t(locale, "common.close")}
              </Button>
            </div>
            <dl className="tw-m-0 tw-flex tw-flex-col tw-gap-3 tw-text-sm tw-leading-6 tw-text-iron-300">
              <div>
                <dt className="tw-font-semibold">
                  {t(locale, "dropForge.prepareManually")}
                </dt>
                <dd className="tw-m-0">
                  {t(locale, "emma.review.manualHelp")}
                </dd>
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
          </DialogPanel>
        </div>
      </Dialog>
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
  showConfirmTokenId,
  showPhotos,
  showUploadAirdropsPhase,
  showViewAirdropsPhase,
  viewedPhotos,
  viewedPhotosError,
  viewedAirdrops,
  viewedAirdropsError,
  viewingPhotos,
  viewingAirdropsPhase,
  onConfirmTokenId,
  onCloseConfirmTokenId,
  onChangeTokenId,
  onResetSubscriptions,
  onShowUploadAirdrops,
  onShowViewAirdrops,
  onShowPhotos,
  onDownloadAirdrops,
  preparationChoice,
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
  showConfirmTokenId: boolean;
  showPhotos: "upload" | "view" | null;
  showUploadAirdropsPhase: DistributionAirdropsPhase | null;
  showViewAirdropsPhase: DistributionAirdropsPhase | null;
  viewedPhotos: DistributionPhoto[];
  viewedPhotosError: string | null;
  viewedAirdrops: PhaseAirdrop[];
  viewedAirdropsError: string | null;
  viewingPhotos: boolean;
  viewingAirdropsPhase: DistributionAirdropsPhase | null;
  onConfirmTokenId: (tokenId: string) => void;
  onCloseConfirmTokenId: () => void;
  onChangeTokenId: () => void;
  onResetSubscriptions: () => void;
  onShowUploadAirdrops: (phase: DistributionAirdropsPhase) => void;
  onShowViewAirdrops: (phase: DistributionAirdropsPhase) => void;
  onShowPhotos: (mode: "upload" | "view") => void;
  onDownloadAirdrops: (phase: DistributionAirdropsPhase) => void;
  preparationChoice?: ReactElement | undefined;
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
}>) {
  const locale = useBrowserLocale();
  const publishStatusId = useId();
  const publishBlockReason = getPublishBlockReason(overview);
  const publishStatusKey = isLoadingOverview
    ? "emma.review.checkingDistribution"
    : publishBlockReason;
  const published = overview?.github_publication;
  const claim = Number(confirmedTokenId);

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
      {(["artist", "team"] as const).map((phase) => (
        <AirdropAssetRow
          key={phase}
          phase={phase}
          overview={overview}
          loadingCount={isLoadingOverview}
          viewing={viewingAirdropsPhase === phase}
          uploading={uploadingAirdropsPhase === phase}
          uploadDisabled={uploadingAirdropsPhase !== null}
          downloading={downloadingAirdropsPhases[phase]}
          onView={() => onShowViewAirdrops(phase)}
          onUpload={() => onShowUploadAirdrops(phase)}
          onDownload={() => onDownloadAirdrops(phase)}
        />
      ))}
      <PreparationSection
        choice={preparationChoice}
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
          {showConfirmTokenId && (
            <ConfirmTokenIdModal
              plan={distributionPlan}
              initialTokenId={confirmedTokenId}
              onConfirm={onConfirmTokenId}
              onClose={onCloseConfirmTokenId}
            />
          )}
          {showPhotos && (
            <DistributionPhotosViewerModal
              key={confirmedTokenId}
              initialUpload={showPhotos === "upload"}
              confirmedTokenId={confirmedTokenId}
              photos={viewedPhotos}
              isLoading={viewingPhotos}
              error={viewedPhotosError}
              isSaving={isUploading}
              onSave={onSavePhotos}
              handleClose={onClosePhotos}
            />
          )}
          {showUploadAirdropsPhase !== null && (
            <DistributionPhaseAirdropsModal
              plan={distributionPlan}
              phase={showUploadAirdropsPhase}
              isUploading={uploadingAirdropsPhase === showUploadAirdropsPhase}
              handleClose={onCloseUploadAirdrops}
              confirmedTokenId={confirmedTokenId}
              onUpload={onUploadAirdrops}
            />
          )}
          {showViewAirdropsPhase !== null && (
            <DistributionPhaseAirdropsViewerModal
              phase={showViewAirdropsPhase}
              confirmedTokenId={confirmedTokenId}
              rows={viewedAirdrops}
              isLoading={viewingAirdropsPhase === showViewAirdropsPhase}
              error={viewedAirdropsError}
              handleClose={onCloseViewAirdrops}
            />
          )}
        </>
      )}
    </div>
  );
}
