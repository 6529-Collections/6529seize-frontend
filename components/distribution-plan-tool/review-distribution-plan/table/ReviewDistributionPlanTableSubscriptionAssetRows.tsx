"use client";

import Button from "@/components/utils/button/Button";
import DropActionTooltip from "@/components/waves/drops/DropActionTooltip";
import type { DistributionOverview } from "@/generated/models/DistributionOverview";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import useCapacitor from "@/hooks/useCapacitor";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/emma";
import "@/i18n/namespaces/drop-forge";
import {
  faDownload,
  faShareNodes,
  faUpload,
} from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { EyeIcon } from "@heroicons/react/24/outline";
import type { ComponentProps, ReactNode } from "react";
import styles from "./ReviewDistributionPlanTable.module.css";
import type { DistributionAirdropsPhase } from "./ReviewDistributionPlanTableSubscriptionFooterPhaseAirdrops";
import {
  formatAirdropCounts,
  formatAssetCount,
} from "./ReviewDistributionPlanTableSubscription.utils";

const assetRowClass =
  "tw-grid tw-grid-cols-[minmax(0,1fr)_auto] tw-items-center tw-gap-x-4 tw-gap-y-2 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-white/10 tw-py-3 @[36rem]:tw-grid-cols-[minmax(0,1fr)_minmax(9rem,24%)_auto]";

const assetIconClass = "tw-size-9 [@media(pointer:coarse)]:tw-size-11";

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
    <div className={assetRowClass}>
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

export function NetworkMuseumAirdropAssetRow({
  count,
  loading,
}: Readonly<{ count: number; loading: boolean }>) {
  const locale = useBrowserLocale();
  const addresses = count > 0 ? 1 : 0;
  return (
    <div className={assetRowClass}>
      <span className="tw-text-sm tw-font-medium tw-text-iron-100">
        {t(locale, "dropForge.networkMuseum")}
      </span>
      <span className="tw-justify-self-end tw-text-right tw-text-sm tw-tabular-nums tw-text-iron-400 @[36rem]:tw-justify-self-start @[36rem]:tw-text-left">
        {loading ? "…" : formatAirdropCounts(locale, addresses, count)}
      </span>
    </div>
  );
}

export function AirdropAssetRow({
  phase,
  overview,
  loadingCount,
  downloading,
  onDownload,
  onShare,
  ...assetActions
}: Readonly<{
  phase: DistributionAirdropsPhase;
  overview: DistributionOverview | null;
  downloading: boolean;
  onDownload: () => void;
  /** Phone apps whose download saves the CSV to the device also share. */
  onShare?: (() => void) | undefined;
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
  const { isCapacitor } = useCapacitor();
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
  // The phone apps hand the file to the system share panel, unless they
  // save it to the device and offer Share separately.
  const sharePanelOnly = isCapacitor && !onShare;
  const downloadLabel = sharePanelOnly
    ? t(locale, "emma.review.saveOrShareAsset", { asset: label })
    : t(locale, "emma.review.downloadAsset", { asset: label });
  const unavailable = loadingCount || count === 0;

  return (
    <AssetRow
      {...assetActions}
      label={label}
      count={formatAirdropCounts(locale, addresses, count)}
      loadingCount={loadingCount}
      download={
        <>
          <DropActionTooltip
            content={t(
              locale,
              sharePanelOnly
                ? "emma.review.saveOrShare"
                : "emma.review.downloadCsv"
            )}
            disabled={unavailable}
          >
            <Button
              variant="secondary"
              size={null}
              className={assetIconClass}
              onClick={onDownload}
              disabled={unavailable}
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
          {onShare && (
            <DropActionTooltip
              content={t(locale, "emma.review.share")}
              disabled={unavailable || downloading}
            >
              <Button
                variant="secondary"
                size={null}
                className={assetIconClass}
                onClick={onShare}
                disabled={unavailable || downloading}
                aria-label={t(locale, "emma.review.shareAsset", {
                  asset: label,
                })}
              >
                <FontAwesomeIcon
                  icon={faShareNodes}
                  className="tw-size-3.5"
                  aria-hidden="true"
                />
              </Button>
            </DropActionTooltip>
          )}
        </>
      }
    />
  );
}

export function PhotosAssetRow({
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
