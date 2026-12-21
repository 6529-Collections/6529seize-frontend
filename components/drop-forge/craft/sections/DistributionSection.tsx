import {
  ArrowTopRightOnSquareIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/drop-forge";
import DropForgeFieldBox from "@/components/drop-forge/DropForgeFieldBox";
import {
  getErrorMessage,
  getPhotoFileName,
  matchesTeamArtistAirdropPhase,
  normalizeDistributionPhase,
  normalizeRootPhase,
  type DistributionSectionKey,
} from "@/components/drop-forge/craft/craft-claim-helpers";
import { apiUrl } from "@/services/api/api-endpoints";
import { MEMES_CONTRACT } from "@/constants/constants";
import type { DistributionPhoto } from "@/entities/IDistribution";
import { fetchAllPages } from "@/services/6529api";
import { formatInteger } from "@/i18n/format";
import {
  type MemesMintingAirdropSummaryItem as ClaimPhaseSummaryItem,
  getMemesMintingAirdrops as getClaimAirdropSummaries,
  getMemesMintingAllowlists as getClaimAllowlistSummaries,
} from "@/services/api/memes-minting-claims-api";

export default function DistributionSection({
  claimId,
  summariesRefreshNonce,
  networkMuseum = false,
}: Readonly<{
  claimId: number;
  summariesRefreshNonce: number;
  networkMuseum?: boolean;
}>) {
  const locale = useBrowserLocale();
  const totalLabel = t(locale, "dropForge.distribution.totalLabel");
  const airdropLabel = t(locale, "dropForge.distribution.airdropLabel");
  const allowlistLabel = t(locale, "dropForge.distribution.allowlistLabel");
  const [photos, setPhotos] = useState<DistributionPhoto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [airdropSummaries, setAirdropSummaries] = useState<
    ClaimPhaseSummaryItem[]
  >([]);
  const [airdropSummariesLoading, setAirdropSummariesLoading] = useState(true);
  const [airdropSummariesError, setAirdropSummariesError] = useState<
    string | null
  >(null);
  const [allowlistSummaries, setAllowlistSummaries] = useState<
    ClaimPhaseSummaryItem[] | null
  >(null);
  const [allowlistSummariesLoading, setAllowlistSummariesLoading] =
    useState(true);
  const [allowlistSummariesError, setAllowlistSummariesError] = useState<
    string | null
  >(null);
  const [expandedPhoto, setExpandedPhoto] = useState<DistributionPhoto | null>(
    null
  );
  const closeExpandedPhoto = useCallback(() => {
    setExpandedPhoto(null);
  }, []);

  useEffect(() => {
    let isActive = true;
    setLoading(true);
    setError(null);

    const distributionPhotosUrl = apiUrl(
      `/api/distribution_photos/${MEMES_CONTRACT}/${claimId}`
    );

    const loadDistributionPhotos = async () => {
      try {
        const distributionPhotos = await fetchAllPages<DistributionPhoto>(
          distributionPhotosUrl
        );
        if (!isActive) return;
        setPhotos(distributionPhotos);
      } catch (e) {
        if (!isActive) return;
        setPhotos([]);
        setError(getErrorMessage(e, "Failed to load distribution photos"));
      } finally {
        if (isActive) {
          setLoading(false);
        }
      }
    };

    loadDistributionPhotos().catch(() => undefined);

    return () => {
      isActive = false;
    };
  }, [claimId]);

  useEffect(() => {
    let isActive = true;
    setAirdropSummariesLoading(true);
    setAirdropSummariesError(null);
    const loadAirdropSummaries = async () => {
      try {
        const summaries = await getClaimAirdropSummaries(claimId);
        if (!isActive) return;
        setAirdropSummaries(summaries);
      } catch (e) {
        if (!isActive) return;
        setAirdropSummaries([]);
        setAirdropSummariesError(
          getErrorMessage(e, "Failed to load airdrop summaries")
        );
      } finally {
        if (isActive) {
          setAirdropSummariesLoading(false);
        }
      }
    };

    loadAirdropSummaries().catch(() => undefined);

    return () => {
      isActive = false;
    };
  }, [claimId, summariesRefreshNonce]);

  useEffect(() => {
    let isActive = true;
    setAllowlistSummariesLoading(true);
    setAllowlistSummariesError(null);

    const loadAllowlists = async () => {
      try {
        const summaries = await getClaimAllowlistSummaries(claimId);
        if (!isActive) return;
        setAllowlistSummaries(summaries);
      } catch (e) {
        if (!isActive) return;
        setAllowlistSummaries([]);
        setAllowlistSummariesError(
          getErrorMessage(e, "Failed to load allowlist summaries")
        );
      } finally {
        if (isActive) {
          setAllowlistSummariesLoading(false);
        }
      }
    };

    loadAllowlists().catch(() => undefined);

    return () => {
      isActive = false;
    };
  }, [claimId, summariesRefreshNonce]);

  const phaseAliases: Record<DistributionSectionKey, string[]> = {
    automatic: ["automatic", "airdrop", "teamandartistairdrops"],
    phase0: ["phase0", "0"],
    phase1: ["phase1", "1"],
    phase2: ["phase2", "2"],
    public: ["public", "publicphase"],
  };

  function getPhaseSummary(
    section: DistributionSectionKey
  ): ClaimPhaseSummaryItem | undefined {
    const aliases = phaseAliases[section];
    return airdropSummaries.find((item) =>
      aliases.includes(normalizeDistributionPhase(item.phase))
    );
  }

  function getAllowlistSummaryForPhase(
    phase: "phase0" | "phase1" | "phase2" | "publicphase"
  ): ClaimPhaseSummaryItem | null {
    if (!allowlistSummaries) return null;
    const targets: Record<typeof phase, string[]> = {
      phase0: ["phase0"],
      phase1: ["phase1"],
      phase2: ["phase2"],
      publicphase: ["publicphase", "public"],
    };
    return (
      allowlistSummaries.find((item) =>
        targets[phase].includes(normalizeRootPhase(item.phase ?? ""))
      ) ?? null
    );
  }

  function getAllowlistAddresses(
    summary: ClaimPhaseSummaryItem | null | undefined
  ): number | null {
    return normalizeClaimPhaseSummary(summary)?.addresses ?? null;
  }

  function getAllowlistTotal(
    summary: ClaimPhaseSummaryItem | null | undefined
  ): number | null {
    return normalizeClaimPhaseSummary(summary)?.total ?? null;
  }

  function renderPhaseSummaryBox(section: DistributionSectionKey) {
    const summary = getPhaseSummary(section);
    const normalized = normalizeClaimPhaseSummary(summary);
    const addresses = Number(normalized?.addresses ?? 0);
    const total = Number(normalized?.total_airdrops ?? 0);
    return (
      <DropForgeFieldBox
        label={t(locale, "dropForge.addressCountTotalAirdropsLabel")}
        contentClassName={`tw-text-base ${
          airdropSummariesLoading ? "tw-text-iron-400" : "tw-text-white"
        }`}
      >
        {airdropSummariesLoading
          ? t(locale, "dropForge.loadingPlaceholder")
          : `${formatInteger(locale, addresses)} / ${formatInteger(locale, total)}`}
      </DropForgeFieldBox>
    );
  }

  function normalizeClaimPhaseSummary(
    summary: ClaimPhaseSummaryItem | null | undefined
  ): {
    addresses: number | null;
    total: number | null;
    total_airdrops: number | null;
  } | null {
    if (!summary) return null;
    const addressesValue = summary.addresses ?? summary.addresses_count;
    const totalValue = summary.total ?? summary.total_spots;
    const totalAirdropsValue =
      summary.total_airdrops ?? summary.total ?? summary.total_spots;

    return {
      addresses: typeof addressesValue === "number" ? addressesValue : null,
      total: typeof totalValue === "number" ? totalValue : null,
      total_airdrops:
        typeof totalAirdropsValue === "number" ? totalAirdropsValue : null,
    };
  }

  function getAggregatedAirdropSummary(
    keyword: "team" | "artist" | "museum"
  ): { addresses: number; total: number } | null {
    const matching = airdropSummaries.filter((item) =>
      keyword === "museum"
        ? normalizeDistributionPhase(item.phase) === "airdropnetworkmuseum"
        : matchesTeamArtistAirdropPhase(item.phase, keyword)
    );

    if (matching.length === 0) {
      return null;
    }

    return matching.reduce(
      (acc, item) => ({
        addresses:
          acc.addresses + Number(item.addresses ?? item.addresses_count ?? 0),
        total: acc.total + Number(item.total_airdrops ?? item.total ?? 0),
      }),
      { addresses: 0, total: 0 }
    );
  }

  function renderAggregatedAirdropSummaryBox(
    keyword: "team" | "artist" | "museum"
  ) {
    const summary = getAggregatedAirdropSummary(keyword);
    const addresses = summary?.addresses ?? 0;
    const total = summary?.total ?? 0;

    return (
      <DropForgeFieldBox
        label={t(locale, "dropForge.addressCountTotalAirdropsLabel")}
        contentClassName={`tw-text-base ${
          airdropSummariesLoading ? "tw-text-iron-400" : "tw-text-white"
        }`}
      >
        {airdropSummariesLoading
          ? t(locale, "dropForge.loadingPlaceholder")
          : `${formatInteger(locale, addresses)} / ${formatInteger(locale, total)}`}
      </DropForgeFieldBox>
    );
  }

  function renderAllowlistSummaryBox(phase: "phase0" | "phase1" | "phase2") {
    const allowlist = getAllowlistSummaryForPhase(phase);
    const addresses = getAllowlistAddresses(allowlist) ?? 0;
    const total = getAllowlistTotal(allowlist) ?? 0;

    return (
      <DropForgeFieldBox
        label="Address Count / Total Spots"
        contentClassName={`tw-text-base ${
          allowlistSummariesLoading ? "tw-text-iron-400" : "tw-text-white"
        }`}
      >
        {allowlistSummariesLoading
          ? t(locale, "dropForge.loadingPlaceholder")
          : `${formatInteger(locale, addresses)} / ${formatInteger(locale, total)}`}
      </DropForgeFieldBox>
    );
  }

  function renderFixedAirdropTotalSummaryBox() {
    const secondarySummary = getAggregatedAirdropSummary(
      networkMuseum ? "museum" : "team"
    );
    const artistSummary = getAggregatedAirdropSummary("artist");
    const summary = {
      addresses:
        (secondarySummary?.addresses ?? 0) + (artistSummary?.addresses ?? 0),
      total: (secondarySummary?.total ?? 0) + (artistSummary?.total ?? 0),
    };

    return (
      <DropForgeFieldBox
        label={t(locale, "dropForge.addressCountTotalAirdropsLabel")}
        contentClassName={`tw-text-base ${
          airdropSummariesLoading ? "tw-text-iron-400" : "tw-text-white"
        }`}
      >
        {airdropSummariesLoading
          ? t(locale, "dropForge.loadingPlaceholder")
          : `${formatInteger(locale, summary.addresses)} / ${formatInteger(locale, summary.total)}`}
      </DropForgeFieldBox>
    );
  }

  function renderPhaseTotalSummaryBox(phase: "phase0" | "phase1" | "phase2") {
    const airdrop = getPhaseSummary(phase);
    const allowlist = getAllowlistSummaryForPhase(phase);
    const summary = {
      addresses:
        Number(airdrop?.addresses ?? airdrop?.addresses_count ?? 0) +
        Number(getAllowlistAddresses(allowlist) ?? 0),
      total:
        Number(airdrop?.total_airdrops ?? airdrop?.total ?? 0) +
        Number(getAllowlistTotal(allowlist) ?? 0),
    };

    return (
      <DropForgeFieldBox
        label="Address Count / Total"
        contentClassName={`tw-text-base ${
          airdropSummariesLoading || allowlistSummariesLoading
            ? "tw-text-iron-400"
            : "tw-text-white"
        }`}
      >
        {airdropSummariesLoading || allowlistSummariesLoading
          ? t(locale, "dropForge.loadingPlaceholder")
          : `${formatInteger(locale, summary.addresses)} / ${formatInteger(locale, summary.total)}`}
      </DropForgeFieldBox>
    );
  }

  return (
    <div>
      <h3 className="tw-mb-3 tw-text-base tw-font-medium tw-text-iron-100">
        {t(locale, "dropForge.distribution.photosHeading")}
      </h3>

      {loading && (
        <p className="tw-mb-0 tw-text-sm tw-text-iron-400">
          {t(locale, "dropForge.distribution.loadingDistributionPhotos")}
        </p>
      )}

      {!loading && error && (
        <p className="tw-mb-0 tw-text-sm tw-text-rose-300" role="alert">
          {error}
        </p>
      )}

      {!loading && !error && photos.length === 0 && (
        <p className="tw-mb-0 tw-text-sm tw-text-iron-300">
          {t(locale, "dropForge.distribution.noDistributionPhotosFound")}
        </p>
      )}

      {!loading && !error && photos.length > 0 && (
        <div className="tw-grid tw-grid-cols-2 tw-gap-2 md:tw-grid-cols-3 lg:tw-grid-cols-4">
          {photos.map((photo) => (
            <div
              key={photo.id}
              className="tw-relative tw-rounded-md tw-border tw-border-iron-700 tw-bg-iron-900/60 tw-p-1.5"
            >
              <button
                type="button"
                onClick={() => setExpandedPhoto(photo)}
                className="tw-block tw-w-full tw-cursor-zoom-in tw-rounded-md tw-border-0 tw-bg-transparent tw-p-0"
              >
                <div className="tw-aspect-[4/3] tw-overflow-hidden tw-rounded-md tw-bg-iron-950">
                  <img
                    src={photo.link}
                    alt={getPhotoFileName(photo.link)}
                    loading="lazy"
                    className="tw-h-full tw-w-full tw-object-contain"
                  />
                </div>
              </button>
              <a
                href={photo.link}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(event) => event.stopPropagation()}
                aria-label={`Open distribution photo ${getPhotoFileName(photo.link)} in new tab`}
                title={photo.link}
                className="tw-absolute tw-right-2 tw-top-2 tw-inline-flex tw-h-7 tw-w-7 tw-items-center tw-justify-center tw-rounded-md tw-bg-iron-900/90 tw-text-iron-100 tw-no-underline tw-transition-colors hover:tw-bg-iron-800 hover:tw-text-iron-50 focus-visible:tw-outline-none focus-visible:tw-ring-1 focus-visible:tw-ring-iron-500"
              >
                <ArrowTopRightOnSquareIcon className="tw-h-4 tw-w-4" />
              </a>
            </div>
          ))}
        </div>
      )}

      <DistributionPhotoLightbox
        photo={expandedPhoto}
        photoFileName={
          expandedPhoto ? getPhotoFileName(expandedPhoto.link) : ""
        }
        onClose={closeExpandedPhoto}
      />

      <div className="tw-mt-8 tw-space-y-7">
        {airdropSummariesError && (
          <p className="tw-mb-0 tw-text-sm tw-text-rose-300" role="alert">
            {airdropSummariesError}
          </p>
        )}
        {allowlistSummariesError && (
          <p className="tw-mb-0 tw-text-sm tw-text-rose-300" role="alert">
            {allowlistSummariesError}
          </p>
        )}

        <div className="tw-space-y-2">
          <h3 className="tw-mb-0 tw-text-base tw-font-medium tw-text-iron-100">
            {networkMuseum
              ? t(locale, "dropForge.artistAndNetworkMuseum")
              : t(locale, "dropForge.distribution.artistAndTeamHeading")}
          </h3>
          <div className="tw-grid tw-grid-cols-1 tw-gap-4 md:tw-grid-cols-3 md:tw-gap-3">
            <div className="tw-space-y-3">
              <p className="tw-mb-1 tw-text-sm tw-font-medium tw-text-iron-300">
                {t(locale, "dropForge.manualCategory.artist")}
              </p>
              {renderAggregatedAirdropSummaryBox("artist")}
            </div>
            <div className="tw-space-y-3">
              <p className="tw-mb-1 tw-text-sm tw-font-medium tw-text-iron-300">
                {networkMuseum
                  ? t(locale, "dropForge.networkMuseum")
                  : t(locale, "dropForge.manualCategory.team")}
              </p>
              {renderAggregatedAirdropSummaryBox(
                networkMuseum ? "museum" : "team"
              )}
            </div>
            <div className="tw-space-y-3">
              <p className="tw-mb-1 tw-text-sm tw-font-medium tw-text-iron-300">
                {totalLabel}
              </p>
              {renderFixedAirdropTotalSummaryBox()}
            </div>
          </div>
        </div>

        <div className="tw-space-y-2">
          <h3 className="tw-mb-0 tw-text-base tw-font-medium tw-text-iron-100">
            {t(locale, "dropForge.settings.helpPhase0")}
          </h3>
          <div className="tw-grid tw-grid-cols-1 tw-gap-4 md:tw-grid-cols-3 md:tw-gap-3">
            <div className="tw-space-y-3">
              <p className="tw-mb-1 tw-text-sm tw-font-medium tw-text-iron-300">
                {airdropLabel}
              </p>
              {renderPhaseSummaryBox("phase0")}
            </div>
            <div className="tw-space-y-3">
              <p className="tw-mb-1 tw-text-sm tw-font-medium tw-text-iron-300">
                {allowlistLabel}
              </p>
              {renderAllowlistSummaryBox("phase0")}
            </div>
            <div className="tw-space-y-3">
              <p className="tw-mb-1 tw-text-sm tw-font-medium tw-text-iron-300">
                {totalLabel}
              </p>
              {renderPhaseTotalSummaryBox("phase0")}
            </div>
          </div>
        </div>

        <div className="tw-space-y-2">
          <h3 className="tw-mb-0 tw-text-base tw-font-medium tw-text-iron-100">
            {t(locale, "dropForge.settings.helpPhase1")}
          </h3>
          <div className="tw-grid tw-grid-cols-1 tw-gap-4 md:tw-grid-cols-3 md:tw-gap-3">
            <div className="tw-space-y-3">
              <p className="tw-mb-1 tw-text-sm tw-font-medium tw-text-iron-300">
                {airdropLabel}
              </p>
              {renderPhaseSummaryBox("phase1")}
            </div>
            <div className="tw-space-y-3">
              <p className="tw-mb-1 tw-text-sm tw-font-medium tw-text-iron-300">
                {allowlistLabel}
              </p>
              {renderAllowlistSummaryBox("phase1")}
            </div>
            <div className="tw-space-y-3">
              <p className="tw-mb-1 tw-text-sm tw-font-medium tw-text-iron-300">
                {totalLabel}
              </p>
              {renderPhaseTotalSummaryBox("phase1")}
            </div>
          </div>
        </div>

        <div className="tw-space-y-2">
          <h3 className="tw-mb-0 tw-text-base tw-font-medium tw-text-iron-100">
            {t(locale, "dropForge.settings.helpPhase2")}
          </h3>
          <div className="tw-grid tw-grid-cols-1 tw-gap-4 md:tw-grid-cols-3 md:tw-gap-3">
            <div className="tw-space-y-3">
              <p className="tw-mb-1 tw-text-sm tw-font-medium tw-text-iron-300">
                {airdropLabel}
              </p>
              {renderPhaseSummaryBox("phase2")}
            </div>
            <div className="tw-space-y-3">
              <p className="tw-mb-1 tw-text-sm tw-font-medium tw-text-iron-300">
                {allowlistLabel}
              </p>
              {renderAllowlistSummaryBox("phase2")}
            </div>
            <div className="tw-space-y-3">
              <p className="tw-mb-1 tw-text-sm tw-font-medium tw-text-iron-300">
                {totalLabel}
              </p>
              {renderPhaseTotalSummaryBox("phase2")}
            </div>
          </div>
        </div>

        <div className="tw-space-y-2">
          <h3 className="tw-mb-0 tw-text-base tw-font-medium tw-text-iron-100">
            {t(locale, "dropForge.distribution.publicPhaseHeading")}
          </h3>
          <div className="tw-grid tw-grid-cols-1 tw-gap-4 md:tw-grid-cols-3 md:tw-gap-3">
            <div className="tw-space-y-3">
              <p className="tw-mb-1 tw-text-sm tw-font-medium tw-text-iron-300">
                {airdropLabel}
              </p>
              {renderPhaseSummaryBox("public")}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function DistributionPhotoLightbox({
  photo,
  photoFileName,
  onClose,
}: Readonly<{
  photo: DistributionPhoto | null;
  photoFileName: string;
  onClose: () => void;
}>) {
  const uiLocale = useBrowserLocale();

  useEffect(() => {
    if (!photo) return;
    const previousOverflow = document.body.style.overflow;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.body.style.overflow = "hidden";
    globalThis.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      globalThis.removeEventListener("keydown", handleKeyDown);
    };
  }, [photo, onClose]);

  if (!photo || typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <div className="tailwind-scope tw-fixed tw-inset-0 tw-z-[1000] tw-flex tw-items-center tw-justify-center">
      <button
        type="button"
        aria-label={t(uiLocale, "dropForge.closePhotoLightboxAction")}
        tabIndex={-1}
        onClick={onClose}
        className="tw-absolute tw-inset-0 tw-border-0 tw-bg-black/85 tw-p-0"
      />

      <div className="tw-relative tw-z-[1001] tw-w-[min(90vw,980px)] tw-overflow-hidden tw-rounded-xl tw-border tw-border-iron-700 tw-bg-iron-950 tw-p-2.5">
        <img
          src={photo.link}
          alt={photoFileName}
          className="tw-h-[min(76vh,760px)] tw-w-full tw-object-contain"
        />

        <div className="tw-pointer-events-none tw-absolute tw-right-3 tw-top-3 tw-flex tw-gap-2">
          <a
            href={photo.link}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t(uiLocale, "dropForge.openDistributionPhotoNewTab", {
              name: `${photoFileName}`,
            })}
            className="tw-pointer-events-auto tw-inline-flex tw-h-9 tw-w-9 tw-items-center tw-justify-center tw-rounded-md tw-bg-iron-900/90 tw-text-iron-100 tw-no-underline tw-transition-colors hover:tw-bg-iron-800 hover:tw-text-iron-50 focus-visible:tw-outline-none focus-visible:tw-ring-1 focus-visible:tw-ring-iron-500"
          >
            <ArrowTopRightOnSquareIcon className="tw-h-5 tw-w-5" />
          </a>
          <button
            type="button"
            onClick={onClose}
            aria-label={t(uiLocale, "dropForge.closeImagePreviewAction")}
            className="tw-pointer-events-auto tw-inline-flex tw-h-9 tw-w-9 tw-items-center tw-justify-center tw-rounded-md tw-border-0 tw-bg-iron-900/90 tw-text-iron-100 tw-transition-colors hover:tw-bg-iron-800 hover:tw-text-iron-50 focus-visible:tw-outline-none focus-visible:tw-ring-1 focus-visible:tw-ring-iron-500"
          >
            <XMarkIcon className="tw-h-5 tw-w-5" />
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
