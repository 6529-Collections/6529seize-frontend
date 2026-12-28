import { DEFAULT_LOCALE, type SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/drop-forge";
import { isMissingRequiredLaunchInfo } from "@/components/drop-forge/launch/launchClaimHelpers";
import type { MintingClaim } from "@/generated/models/MintingClaim";
import type { ManifoldClaim } from "@/hooks/useManifoldClaim";

type ClaimPrimaryStatusKey =
  | "draft"
  | "publishing"
  | "checking_onchain"
  | "published"
  | "pending_initialization_missing_info"
  | "pending_initialization"
  | "live"
  | "live_needs_update"
  | "diverged";

type ClaimPrimaryStatusTone =
  | "neutral"
  | "pending"
  | "success"
  | "update"
  | "destructive"
  | "post_mint"
  | "finalized";

export interface ClaimPrimaryStatus {
  key: ClaimPrimaryStatusKey;
  label: string;
  tone: ClaimPrimaryStatusTone;
  reason?: string;
}

interface ClaimArweaveSectionStatus {
  key: "not_published" | "publishing" | "published";
  label: string;
  tone: ClaimPrimaryStatusTone;
  reason?: string;
}

export function getPrimaryStatusPillClassName(
  tone: ClaimPrimaryStatusTone
): string {
  if (tone === "pending") {
    return "tw-bg-amber-500/15 tw-text-amber-300 tw-ring-amber-400/40";
  }
  if (tone === "success") {
    return "tw-bg-emerald-500/15 tw-text-emerald-300 tw-ring-emerald-400/40";
  }
  if (tone === "update") {
    return "tw-bg-orange-500/15 tw-text-orange-300 tw-ring-orange-400/40";
  }
  if (tone === "destructive") {
    return "tw-bg-rose-500/15 tw-text-rose-300 tw-ring-rose-400/40";
  }
  if (tone === "post_mint") {
    return "tw-bg-sky-500/15 tw-text-sky-300 tw-ring-sky-400/40";
  }
  if (tone === "finalized") {
    return "tw-bg-indigo-500/15 tw-text-indigo-300 tw-ring-indigo-400/40";
  }
  return "tw-bg-iron-700/30 tw-text-iron-300 tw-ring-iron-500/40";
}

function getPreInitializationClaimStatus({
  locale,
  hasLocalMetadata,
  initializedOnchain,
  isCraftContext,
  isManifoldClaimFetching,
  manifoldClaim,
  missingLaunchInfo,
}: {
  locale: SupportedLocale;
  hasLocalMetadata: boolean;
  initializedOnchain: boolean;
  isCraftContext: boolean;
  isManifoldClaimFetching: boolean;
  manifoldClaim?: Pick<ManifoldClaim, "instanceId" | "location"> | null;
  missingLaunchInfo: boolean;
}): ClaimPrimaryStatus | null {
  if (!hasLocalMetadata && !initializedOnchain) {
    return {
      key: "draft",
      label: t(locale, "dropForge.automationDraft"),
      tone: "neutral",
      reason: t(locale, "dropForge.feedback.statusDraftHint"),
    };
  }

  if (
    !isCraftContext &&
    isManifoldClaimFetching &&
    manifoldClaim == null &&
    hasLocalMetadata
  ) {
    return {
      key: "checking_onchain",
      label: t(locale, "dropForge.feedback.statusCheckingOnchain"),
      tone: "pending",
      reason: t(locale, "dropForge.feedback.statusCheckingOnchainHint"),
    };
  }

  if (hasLocalMetadata && !initializedOnchain) {
    if (isCraftContext) {
      return {
        key: "published",
        label: t(locale, "dropForge.feedback.statusPublished"),
        tone: "success",
        reason: t(locale, "dropForge.feedback.statusPublishedHint"),
      };
    }

    if (!missingLaunchInfo) {
      return {
        key: "pending_initialization",
        label: t(locale, "dropForge.feedback.statusPendingInitialization"),
        tone: "pending",
        reason: t(locale, "dropForge.feedback.statusPendingInitializationHint"),
      };
    }
  }

  if (!initializedOnchain && missingLaunchInfo && !isCraftContext) {
    return {
      key: "pending_initialization_missing_info",
      label: t(
        locale,
        "dropForge.feedback.statusPendingInitializationMissingInfo"
      ),
      tone: "pending",
      reason: t(
        locale,
        "dropForge.feedback.statusPendingInitializationMissingInfoHint"
      ),
    };
  }

  return null;
}

function getInitializedClaimStatus({
  locale,
  initializedOnchain,
  hasLocalMetadata,
  chainMatchesLocal,
}: {
  locale: SupportedLocale;
  initializedOnchain: boolean;
  hasLocalMetadata: boolean;
  chainMatchesLocal: boolean;
}): ClaimPrimaryStatus | null {
  if (initializedOnchain && hasLocalMetadata && !chainMatchesLocal) {
    return {
      key: "live_needs_update",
      label: t(locale, "dropForge.feedback.statusLiveNeedsUpdate"),
      tone: "update",
      reason: t(locale, "dropForge.feedback.statusLiveNeedsUpdateHint"),
    };
  }

  if (initializedOnchain && hasLocalMetadata && chainMatchesLocal) {
    return {
      key: "live",
      label: t(locale, "dropForge.feedback.statusLive"),
      tone: "success",
      reason: t(locale, "dropForge.feedback.statusLiveHint"),
    };
  }

  return null;
}

export function getClaimPrimaryStatus({
  locale = DEFAULT_LOCALE,
  claim,
  manifoldClaim,
  isCraftContext = false,
  isManifoldClaimFetching = false,
}: {
  locale?: SupportedLocale;
  claim: MintingClaim;
  manifoldClaim?: Pick<ManifoldClaim, "instanceId" | "location"> | null;
  isCraftContext?: boolean;
  isManifoldClaimFetching?: boolean;
}): ClaimPrimaryStatus {
  const resolvedManifoldClaim = manifoldClaim ?? null;
  const initializedOnchain = manifoldClaim?.instanceId != null;
  const localMetadata = claim.metadata_location?.trim() ?? "";
  const hasLocalMetadata = localMetadata.length > 0;
  const onchainLocation = manifoldClaim?.location?.trim() ?? "";
  const chainMatchesLocal =
    onchainLocation.length > 0 && onchainLocation === localMetadata;
  const missingLaunchInfo = isMissingRequiredLaunchInfo(claim);

  if (claim.media_uploading === true) {
    return {
      key: "publishing",
      label: t(locale, "dropForge.feedback.statusPublishing"),
      tone: "pending",
      reason: t(locale, "dropForge.feedback.statusPublishingHint"),
    };
  }

  const preInitializationStatus = getPreInitializationClaimStatus({
    locale,
    hasLocalMetadata,
    initializedOnchain,
    isCraftContext,
    isManifoldClaimFetching,
    manifoldClaim: resolvedManifoldClaim,
    missingLaunchInfo,
  });
  if (preInitializationStatus) {
    return preInitializationStatus;
  }

  const initializedStatus = getInitializedClaimStatus({
    locale,
    initializedOnchain,
    hasLocalMetadata,
    chainMatchesLocal,
  });
  if (initializedStatus) {
    return initializedStatus;
  }

  return {
    key: "diverged",
    label: t(locale, "dropForge.feedback.statusDiverged"),
    tone: "destructive",
    reason: t(locale, "dropForge.feedback.statusDivergedHint"),
  };
}

export function getClaimArweaveSectionStatus(
  claim: MintingClaim,
  locale: SupportedLocale = DEFAULT_LOCALE
): ClaimArweaveSectionStatus {
  if (claim.media_uploading === true) {
    return {
      key: "publishing",
      label: t(locale, "dropForge.feedback.statusPublishing"),
      tone: "pending",
      reason: t(locale, "dropForge.feedback.statusPublishingHint"),
    };
  }

  if ((claim.metadata_location?.trim() ?? "").length > 0) {
    return {
      key: "published",
      label: t(locale, "dropForge.feedback.statusPublished"),
      tone: "success",
      reason: t(locale, "dropForge.feedback.statusPublishedArweaveHint"),
    };
  }

  return {
    key: "not_published",
    label: t(locale, "dropForge.feedback.statusNotPublished"),
    tone: "neutral",
    reason: t(locale, "dropForge.feedback.statusNotPublishedHint"),
  };
}
