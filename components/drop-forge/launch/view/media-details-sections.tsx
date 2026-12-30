import "@/i18n/namespaces/drop-forge";
import { getMessageLocale, t } from "@/i18n/messages";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatDate, formatInteger } from "@/i18n/format";
import CircleLoader, {
  CircleLoaderSize,
} from "@/components/distribution-plan-tool/common/CircleLoader";
import {
  getClaimSeason,
  stringifyClaimAttributeValue,
} from "@/components/drop-forge/claimTraitsData";
import DropForgeAccordionSection from "@/components/drop-forge/DropForgeAccordionSection";
import DropForgeFieldBox from "@/components/drop-forge/DropForgeFieldBox";
import DropForgeMediaTypePill from "@/components/drop-forge/DropForgeMediaTypePill";
import DropForgeStatusPill from "@/components/drop-forge/DropForgeStatusPill";
import {
  getClaimArweaveSectionStatus,
  getPrimaryStatusPillClassName,
} from "@/components/drop-forge/drop-forge-status.helpers";
import {
  ARWEAVE_LINK_GRID_CLASS,
  DropForgeArweaveLinkCard,
  DropForgeArweaveLinkValue,
  DropForgeExternalUrlFieldValue,
} from "@/components/drop-forge/launch/view/common";
import { formatLocalDateTime } from "@/components/drop-forge/launch/drop-forge-launch-claim-page-client.helpers";
import MediaDisplay from "@/components/drops/view/item/content/media/MediaDisplay";
import { capitalizeEveryWord } from "@/helpers/Helpers";
import { formatWeiToEth } from "@/helpers/manifold-display-helpers";
import { Time } from "@/helpers/time";
import type {
  LaunchClaimMintTimeline,
  LaunchClaimPrimaryStatus,
  LaunchMediaTab,
} from "@/components/drop-forge/launch/view/types";
import type { MintingClaim } from "@/generated/models/MintingClaim";
import type { ManifoldClaim } from "@/hooks/useManifoldClaim";
import {
  CONNECTED_TAB_INTERACTION_CLASSES,
  CONNECTED_TAB_SURFACE_CLASSES,
  getConnectedTabStateClasses,
} from "@/components/utils/select/tabs/connectedTabStyles";

export function DropForgeLaunchClaimArweaveSection({
  claim,
}: Readonly<{
  claim: MintingClaim;
}>) {
  const uiLocale = useBrowserLocale();

  const arweaveStatus = getClaimArweaveSectionStatus(claim, uiLocale);
  const hasArweaveLinks = Boolean(
    claim.image_location || claim.animation_location || claim.metadata_location
  );

  return (
    <DropForgeAccordionSection
      title="Arweave"
      subtitle=""
      tone="neutral"
      defaultOpen={false}
      headerRight={
        <DropForgeStatusPill
          className={getPrimaryStatusPillClassName(arweaveStatus.tone)}
          label={arweaveStatus.label}
          showLoader={arweaveStatus.key === "publishing"}
          tooltipText={arweaveStatus.reason ?? ""}
        />
      }
      showHeaderRightWhenOpen
      showHeaderRightWhenClosed
      childrenClassName="tw-space-y-5"
    >
      {hasArweaveLinks ? (
        <div className={ARWEAVE_LINK_GRID_CLASS}>
          <DropForgeArweaveLinkCard
            label={t(uiLocale, "dropForge.imageMediaTypeLabel")}
            value={claim.image_location}
          />
          <DropForgeArweaveLinkCard
            label={t(uiLocale, "dropForge.animationMediaTypeLabel")}
            value={claim.animation_location}
          />
          <DropForgeArweaveLinkCard
            label={t(uiLocale, "dropForge.metadataLabel")}
            value={claim.metadata_location}
          />
        </div>
      ) : (
        <p className="tw-mb-0 tw-text-sm tw-text-iron-400">
          {t(uiLocale, "dropForge.noPublishedLinksMessage")}
        </p>
      )}
    </DropForgeAccordionSection>
  );
}

export function DropForgeLaunchClaimTimelineRow({
  claimId,
  mintTimeline,
  headerStatus,
}: Readonly<{
  claimId: number;
  mintTimeline: LaunchClaimMintTimeline | null;
  headerStatus: LaunchClaimPrimaryStatus;
}>) {
  const locale = useBrowserLocale();
  if (!mintTimeline && claimId === 0) {
    return null;
  }

  const messageKey = mintTimeline
    ? "dropForge.feedback.scheduled"
    : "dropForge.feedback.scheduleUnavailable";

  return (
    <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-2">
      <p
        className="tw-mb-0 tw-text-lg tw-font-semibold tw-leading-tight tw-text-iron-100 sm:tw-text-xl"
        lang={getMessageLocale(locale, messageKey)}
      >
        {t(
          locale,
          messageKey,
          mintTimeline
            ? {
                date: formatDate(locale, mintTimeline.instantUtc, {
                  dateStyle: "full",
                }),
              }
            : undefined
        )}
      </p>
      <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2">
        {headerStatus && (
          <DropForgeStatusPill
            className={getPrimaryStatusPillClassName(headerStatus.tone)}
            label={headerStatus.label}
            showLoader={
              headerStatus.key === "publishing" ||
              headerStatus.key === "checking_onchain"
            }
            showCheck={headerStatus.tone === "finalized"}
            tooltipText={headerStatus.reason ?? ""}
          />
        )}
      </div>
    </div>
  );
}

function DropForgeLaunchClaimMediaDisplayContent({
  claim,
  activeMediaTab,
  hasImage,
  hasAnimation,
  animationMimeType,
}: Readonly<{
  claim: MintingClaim;
  activeMediaTab: LaunchMediaTab;
  hasImage: boolean;
  hasAnimation: boolean;
  animationMimeType: string | null;
}>) {
  const uiLocale2 = useBrowserLocale();

  if (activeMediaTab === "animation" && hasAnimation && animationMimeType) {
    return (
      <MediaDisplay
        media_mime_type={animationMimeType}
        media_url={claim.animation_url ?? ""}
        fillVideoContainer
      />
    );
  }

  if (activeMediaTab === "image" && hasImage) {
    const imageMimeType = claim.image_details?.format
      ? `image/${String(claim.image_details.format).toLowerCase()}`
      : "image/jpeg";

    return (
      <MediaDisplay
        media_mime_type={imageMimeType}
        media_url={claim.image_url ?? ""}
      />
    );
  }

  return activeMediaTab === "image" ? (
    <div className="tw-flex tw-h-full tw-items-center tw-justify-center tw-text-sm tw-text-iron-400">
      {t(uiLocale2, "dropForge.imageMissingMessage")}
    </div>
  ) : (
    <div className="tw-flex tw-h-full tw-items-center tw-justify-center tw-text-sm tw-text-iron-400">
      {t(uiLocale2, "dropForge.animationMissingMessage")}
    </div>
  );
}

export function DropForgeLaunchClaimMediaSection({
  claim,
  hasImage,
  hasAnimation,
  activeMediaTab,
  setActiveMediaTab,
  animationMimeType,
  activeMediaTypeLabel,
}: Readonly<{
  claim: MintingClaim;
  hasImage: boolean;
  hasAnimation: boolean;
  activeMediaTab: LaunchMediaTab;
  setActiveMediaTab: (tab: LaunchMediaTab) => void;
  animationMimeType: string | null;
  activeMediaTypeLabel: string;
}>) {
  const uiLocale3 = useBrowserLocale();

  if (!hasImage && !hasAnimation) {
    return null;
  }

  return (
    <DropForgeAccordionSection
      title={t(uiLocale3, "dropForge.mediaPreviewLabel")}
      subtitle=""
      tone="neutral"
      defaultOpen={false}
      headerRight={
        hasAnimation ? (
          <div
            className={`${CONNECTED_TAB_SURFACE_CLASSES} tw-inline-flex tw-overflow-hidden tw-ring-1 tw-ring-inset`}
          >
            <button
              type="button"
              onClick={() => setActiveMediaTab("image")}
              className={`tw-rounded-md tw-border-0 tw-px-3 tw-py-1.5 tw-text-sm ${CONNECTED_TAB_INTERACTION_CLASSES} ${getConnectedTabStateClasses({ isActive: activeMediaTab === "image" })}`}
            >
              {t(uiLocale3, "dropForge.imageMediaTypeLabel")}
            </button>
            <button
              type="button"
              onClick={() => setActiveMediaTab("animation")}
              className={`tw-rounded-md tw-border-0 tw-px-3 tw-py-1.5 tw-text-sm ${CONNECTED_TAB_INTERACTION_CLASSES} ${getConnectedTabStateClasses({ isActive: activeMediaTab === "animation" })}`}
            >
              {t(uiLocale3, "dropForge.animationMediaTypeLabel")}
            </button>
          </div>
        ) : null
      }
      showHeaderRightWhenOpen
      childrenClassName="tw-space-y-5"
    >
      <div className="tw-relative tw-h-64 tw-w-full tw-overflow-hidden tw-rounded-lg tw-bg-iron-900 tw-ring-1 tw-ring-iron-800 sm:tw-h-80 lg:tw-h-[23.5rem]">
        <DropForgeLaunchClaimMediaDisplayContent
          claim={claim}
          activeMediaTab={activeMediaTab}
          hasImage={hasImage}
          hasAnimation={hasAnimation}
          animationMimeType={animationMimeType}
        />
      </div>
      <div className="tw-flex tw-justify-center">
        <DropForgeMediaTypePill label={activeMediaTypeLabel} />
      </div>
    </DropForgeAccordionSection>
  );
}

export function DropForgeLaunchClaimDetailsSection({
  claim,
  safeClaimExternalUrl,
}: Readonly<{ claim: MintingClaim; safeClaimExternalUrl: string | null }>) {
  const locale = useBrowserLocale();
  return (
    <DropForgeAccordionSection
      title={t(locale, "dropForge.craft.detailsTitle")}
      subtitle=""
      tone="neutral"
      defaultOpen={false}
      headerRight={
        <div className="tw-inline-flex tw-flex-wrap tw-items-center tw-gap-2">
          <span className="tw-inline-flex tw-items-center tw-rounded-full tw-bg-iron-700/30 tw-px-3 tw-py-1 tw-text-xs tw-font-medium tw-text-iron-300 tw-ring-1 tw-ring-inset tw-ring-iron-500/40 sm:tw-text-sm">
            {t(locale, "memeCalendar.grid.zoom.szn", {
              value: getClaimSeason(claim) || "—",
            })}
          </span>
          <span className="tw-inline-flex tw-items-center tw-rounded-full tw-bg-iron-700/30 tw-px-3 tw-py-1 tw-text-xs tw-font-medium tw-text-iron-300 tw-ring-1 tw-ring-inset tw-ring-iron-500/40 sm:tw-text-sm">
            {t(locale, "dropForge.feedback.editionSize")}{" "}
            {typeof claim.edition_size === "number"
              ? formatInteger(locale, claim.edition_size)
              : "—"}
          </span>
        </div>
      }
      childrenClassName="tw-space-y-5"
    >
      <div className="tw-grid tw-grid-cols-1 tw-gap-x-4 tw-gap-y-6 sm:tw-grid-cols-2">
        <DropForgeFieldBox
          label={t(locale, "dropForge.craft.artworkTitleLabel")}
          className="sm:tw-col-span-2"
        >
          <span className="tw-break-words">{claim.name || "—"}</span>
        </DropForgeFieldBox>
        <DropForgeFieldBox
          label={t(locale, "common.description")}
          className="sm:tw-col-span-2"
        >
          <span className="tw-whitespace-pre-wrap tw-break-words">
            {claim.description || "—"}
          </span>
        </DropForgeFieldBox>
        <DropForgeFieldBox
          label={t(locale, "dropForge.craft.externalUrlLabel")}
          className="sm:tw-col-span-2"
        >
          <DropForgeExternalUrlFieldValue
            externalUrl={claim.external_url}
            safeExternalUrl={safeClaimExternalUrl}
          />
        </DropForgeFieldBox>
      </div>
    </DropForgeAccordionSection>
  );
}

export function DropForgeLaunchClaimTraitsSection({
  claim,
}: Readonly<{ claim: MintingClaim }>) {
  const uiLocale4 = useBrowserLocale();

  return (
    <DropForgeAccordionSection
      title={t(uiLocale4, "dropForge.traitsLabel")}
      subtitle=""
      tone="neutral"
      defaultOpen={false}
      childrenClassName="tw-space-y-5"
    >
      {claim.attributes?.length ? (
        <div className="tw-grid tw-grid-cols-1 tw-gap-x-4 tw-gap-y-6 sm:tw-grid-cols-2 lg:tw-grid-cols-3 xl:tw-grid-cols-4">
          {claim.attributes.map((attribute, index) => {
            const attributeValue = stringifyClaimAttributeValue(
              attribute.value
            ).trim();
            return (
              <DropForgeFieldBox
                key={`${attribute.trait_type ?? "trait"}-${index}`}
                label={
                  attribute.trait_type || t(uiLocale4, "dropForge.traitLabel")
                }
              >
                {attributeValue || "—"}
              </DropForgeFieldBox>
            );
          })}
        </div>
      ) : (
        <p className="tw-mb-0 tw-text-sm tw-text-iron-400">
          {t(uiLocale4, "dropForge.noTraitsFoundMessage")}
        </p>
      )}
    </DropForgeAccordionSection>
  );
}

export function DropForgeOnChainClaimSection({
  isInitialized,
  onChainClaimSpinnerVisible,
  manifoldClaim,
}: Readonly<{
  isInitialized: boolean;
  onChainClaimSpinnerVisible: boolean;
  manifoldClaim: ManifoldClaim | null;
}>) {
  const locale = useBrowserLocale();
  return (
    <DropForgeAccordionSection
      title={
        isInitialized
          ? t(locale, "dropForge.craft.onChainClaim")
          : t(locale, "dropForge.craft.uninitializedClaim")
      }
      subtitle=""
      tone={isInitialized ? "neutral" : "warning"}
      defaultOpen={false}
      disabled={!isInitialized}
      headerRight={
        onChainClaimSpinnerVisible ? (
          <span aria-label={t(locale, "dropForge.craft.refreshingClaim")}>
            <CircleLoader size={CircleLoaderSize.MEDIUM} />
          </span>
        ) : null
      }
      childrenClassName="tw-space-y-5"
    >
      {manifoldClaim ? (
        <div className="tw-grid tw-grid-cols-1 tw-gap-x-4 tw-gap-y-6 sm:tw-grid-cols-2">
          <DropForgeFieldBox
            label={t(locale, "dropForge.craft.instanceIdLabel")}
          >
            {formatInteger(locale, manifoldClaim.instanceId)}
          </DropForgeFieldBox>
          <DropForgeFieldBox label={t(locale, "dropForge.craft.claimCost")}>
            {formatWeiToEth(manifoldClaim.costWei ?? 0n, 5, locale)}
          </DropForgeFieldBox>
          <DropForgeFieldBox label={t(locale, "dropForge.craft.claimPhase")}>
            {manifoldClaim.memePhase?.name ?? "—"}
          </DropForgeFieldBox>
          <DropForgeFieldBox label={t(locale, "dropForge.craft.statusLabel")}>
            {capitalizeEveryWord(manifoldClaim.status)}
          </DropForgeFieldBox>
          <DropForgeFieldBox label={t(locale, "dropForge.craft.totalMinted")}>
            {formatInteger(locale, manifoldClaim.total)}
          </DropForgeFieldBox>
          <DropForgeFieldBox label={t(locale, "dropForge.craft.totalMaxLabel")}>
            {formatInteger(locale, manifoldClaim.totalMax)}
          </DropForgeFieldBox>
          <DropForgeFieldBox
            label={t(locale, "dropForge.craft.remainingEditionsLabel")}
          >
            {formatInteger(locale, manifoldClaim.remaining)}
          </DropForgeFieldBox>
          <DropForgeFieldBox
            label={t(locale, "dropForge.craft.metadataLocationLabel")}
            contentClassName="tw-text-sm"
          >
            <span className="tw-break-all">
              <DropForgeArweaveLinkValue value={manifoldClaim.location} />
            </span>
          </DropForgeFieldBox>
          <DropForgeFieldBox
            label={t(locale, "dropForge.craft.startDateLabel")}
          >
            {formatLocalDateTime(
              Time.seconds(manifoldClaim.startDate).toDate()
            )}
          </DropForgeFieldBox>
          <DropForgeFieldBox label={t(locale, "dropForge.craft.endDateLabel")}>
            {formatLocalDateTime(Time.seconds(manifoldClaim.endDate).toDate())}
          </DropForgeFieldBox>
        </div>
      ) : (
        <p className="tw-mb-0 tw-text-sm tw-text-iron-400">
          {t(locale, "dropForge.craft.unavailableClaim")}
        </p>
      )}
    </DropForgeAccordionSection>
  );
}
