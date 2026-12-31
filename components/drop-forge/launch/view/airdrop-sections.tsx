import clsx from "clsx";
import { useAirdropRow } from "../useAirdropReservations";
import { getDropForgeManualAction } from "@/services/api/drop-forge-api";
import { NETWORK_MUSEUM_AIRDROP_ACTION } from "@/constants/network-museum-airdrop";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger } from "@/i18n/format";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/drop-forge";
import AirdropPolicyPill from "@/components/drop-forge/AirdropPolicyPill";
import { ApiMemesAirdropPolicy } from "@/generated/models/ApiMemesAirdropPolicy";
import type { MintingClaim } from "@/generated/models/MintingClaim";
import DropForgeFieldBox from "@/components/drop-forge/DropForgeFieldBox";
import {
  DropForgeInlineStatus,
  getLaunchResearchStatus,
  type getLaunchInlineStatuses,
} from "@/components/drop-forge/launch/DropForgeInlineStatus";
import { useId, type ComponentProps, type ReactNode } from "react";
import {
  BTN_METADATA_UPDATE_ACTION,
  BTN_SUBSCRIPTIONS_AIRDROP,
  DropForgeArweaveLinkValue,
  DropForgeSectionTitleWithToggle,
} from "@/components/drop-forge/launch/view/common";
import { findBestMatchingLaunchActionName } from "@/components/drop-forge/launch/drop-forge-launch-claim-page-client.helpers";
import type {
  DropForgeLaunchClaimPageViewProps,
  LaunchAirdropSummaryView,
  LaunchMuseumReceipt,
  LaunchSubscriptionAirdropSectionView,
} from "@/components/drop-forge/launch/view/types";
import type { ApiMintingClaimAction } from "@/generated/models/ApiMintingClaimAction";
import type { PhaseAirdrop } from "@/generated/models/PhaseAirdrop";
import type { ManifoldClaim } from "@/hooks/useManifoldClaim";

function DropForgeAirdropSummaryActionRow({
  title,
  category,
  entries,
  loading,
  summary,
  isInitialized,
  disabled,
  buttonLabel,
  buttonClassName,
  onClick,
  action,
  claimWritePending,
  actionPending,
  onActionToggle,
  inlineStatus,
  showCompletionToggle = true,
  completionControl,
  recipient,
}: Readonly<{
  title: string;
  category: string;
  entries?: PhaseAirdrop[] | null;
  loading: boolean;
  summary: LaunchAirdropSummaryView;
  isInitialized: boolean;
  disabled: boolean;
  buttonLabel: string;
  buttonClassName?: string;
  onClick: () => void;
  action?: ApiMintingClaimAction | null;
  claimWritePending: boolean;
  actionPending: string | null;
  onActionToggle: (action: string, completed: boolean) => Promise<void>;
  showCompletionToggle?: boolean;
  completionControl?: ReactNode;
  recipient?: string | undefined;
  inlineStatus?: ComponentProps<typeof DropForgeInlineStatus>["status"];
}>) {
  const locale = useBrowserLocale();
  const reservation = useAirdropRow(
    category,
    entries?.map((entry) => entry.wallet)
  );
  const isCompleted = action?.completed ?? false;
  const isActionToggleDisabled =
    !isInitialized || claimWritePending || actionPending !== null;

  return (
    <div className="tw-space-y-5">
      <DropForgeSectionTitleWithToggle
        title={title}
        status={
          <DropForgeInlineStatus
            status={airdropStatus(reservation, inlineStatus)}
          />
        }
        action={showCompletionToggle && !reservation ? action : undefined}
        toggleDisabled={isActionToggleDisabled}
        toggleAriaLabel={t(locale, "dropForge.titleCompletedStatus", {
          title: `${title}`,
        })}
        onActionToggle={onActionToggle}
      />
      <div className="tw-grid tw-grid-cols-1 tw-gap-4 lg:tw-grid-cols-[minmax(0,1fr)_auto] lg:tw-items-start lg:tw-gap-x-5">
        <DropForgeFieldBox
          label={t(locale, "dropForge.addressCountTotalAirdropsLabel")}
        >
          <div className="tw-flex tw-min-w-0 tw-flex-col tw-gap-1">
            <span>
              {loading
                ? t(locale, "dropForge.loadingPlaceholder")
                : `${formatInteger(locale, summary.addresses)} / ${formatInteger(locale, summary.totalAirdrops)}`}
            </span>
            {recipient && (
              <span className="tw-break-all tw-font-mono tw-text-sm tw-text-iron-300">
                {recipient}
              </span>
            )}
          </div>
        </DropForgeFieldBox>
        <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-4 lg:tw-self-end">
          <button
            type="button"
            disabled={
              !!reservation || disabled || isCompleted || actionPending !== null
            }
            onClick={onClick}
            className={clsx(BTN_SUBSCRIPTIONS_AIRDROP, buttonClassName)}
          >
            {buttonLabel}
          </button>
          {!reservation?.pending && completionControl}
          {reservation?.recovery}
        </div>
      </div>
    </div>
  );
}

type InlineStatus = ComponentProps<typeof DropForgeInlineStatus>["status"];

function airdropStatus(
  reservation: ReturnType<typeof useAirdropRow>,
  inline: InlineStatus
): InlineStatus {
  const saved = reservation?.status;
  if (!saved) return inline;
  if (
    (saved.key === "submitted" || saved.key === "mined") &&
    inline?.hash &&
    inline.hash.toLowerCase() === saved.hash?.toLowerCase() &&
    (inline.key === "mined" ||
      inline.key === "needsReview" ||
      inline.key === "reverted")
  ) {
    return inline;
  }
  return saved;
}

function getMuseumAirdropStatus(
  status: ComponentProps<typeof DropForgeInlineStatus>["status"],
  receipt: LaunchMuseumReceipt | undefined
): ComponentProps<typeof DropForgeInlineStatus>["status"] {
  if (!receipt) return status;
  const sameHash = status?.hash?.toLowerCase() === receipt.hash.toLowerCase();
  if (status?.key === "needsReview" || (status?.key === "reverted" && sameHash))
    return status;
  if (
    status?.key === "completedManually" ||
    status?.key === "transactionVerified"
  )
    return status.hash ? status : { ...status, ...receipt };
  return { key: "transactionVerified", ...receipt };
}

export function DropForgePhase0AirdropsSection({
  visible,
  airdropPolicy,
  museumAirdrop,
  museumLoading,
  museumReceipt,
  phase0AirdropsError,
  phase0AirdropsLoading,
  isInitialized,
  claimWritePending,
  artistAirdropSummary,
  teamAirdropSummary,
  artistAirdrops,
  teamAirdrops,
  runAirdropWrite,
  mintingClaimActionsByName,
  mintingClaimActionPending,
  onMintingClaimActionToggle,
  inlineStatuses,
}: Readonly<{
  visible: boolean;
  airdropPolicy: MintingClaim["airdrop_policy"];
  museumAirdrop?: PhaseAirdrop | undefined;
  museumLoading?: boolean | undefined;
  museumReceipt?: LaunchMuseumReceipt | undefined;
  inlineStatuses?: ReturnType<typeof getLaunchInlineStatuses>;
  phase0AirdropsError: string | null;
  phase0AirdropsLoading: boolean;
  isInitialized: boolean;
  claimWritePending: boolean;
  artistAirdropSummary: LaunchAirdropSummaryView;
  teamAirdropSummary: LaunchAirdropSummaryView;
  artistAirdrops: PhaseAirdrop[] | null;
  teamAirdrops: PhaseAirdrop[] | null;
  runAirdropWrite: DropForgeLaunchClaimPageViewProps["runAirdropWrite"];
  mintingClaimActionsByName: Record<string, ApiMintingClaimAction>;
  mintingClaimActionPending: string | null;
  onMintingClaimActionToggle: (
    action: string,
    completed: boolean
  ) => Promise<void>;
}>) {
  const locale = useBrowserLocale();
  const museumReservation = useAirdropRow(NETWORK_MUSEUM_AIRDROP_ACTION);
  if (!visible) {
    return null;
  }

  const networkMuseum = airdropPolicy === ApiMemesAirdropPolicy.NetworkMuseum;
  const museumAction =
    mintingClaimActionsByName[NETWORK_MUSEUM_AIRDROP_ACTION] ?? null;
  const unsavedReceipt = museumAction?.completed ? undefined : museumReceipt;
  const museumStatus = airdropStatus(
    museumReservation,
    getMuseumAirdropStatus(inlineStatuses?.museum, unsavedReceipt)
  );
  const museumSettled =
    museumStatus?.key === "completedManually" ||
    museumStatus?.key === "transactionVerified";
  const museumInFlightOrComplete =
    museumSettled ||
    museumStatus?.key === "submitted" ||
    museumStatus?.key === "mined" ||
    museumStatus?.key === "needsReview";
  const museumCompletionControl =
    museumSettled && museumAction?.completed !== true ? (
      <button
        type="button"
        disabled={mintingClaimActionPending !== null}
        className="tw-rounded-md tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-900 tw-px-4 tw-py-2 tw-text-sm tw-font-semibold tw-text-iron-100 hover:tw-bg-iron-800 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400 disabled:tw-opacity-50"
        onClick={() =>
          void onMintingClaimActionToggle(NETWORK_MUSEUM_AIRDROP_ACTION, false)
        }
      >
        {t(locale, "dropForge.saveMuseumCompletion")}
      </button>
    ) : undefined;
  const availableActionNames = Object.keys(mintingClaimActionsByName);
  const artistActionName = findBestMatchingLaunchActionName(
    availableActionNames,
    "artist"
  );
  const teamActionName = findBestMatchingLaunchActionName(
    availableActionNames,
    "team"
  );
  const artistAction = artistActionName
    ? (mintingClaimActionsByName[artistActionName] ?? null)
    : null;
  const teamAction = teamActionName
    ? (mintingClaimActionsByName[teamActionName] ?? null)
    : null;

  return (
    <div className="tw-space-y-5 tw-pt-3">
      <AirdropPolicyPill policy={airdropPolicy} />
      {phase0AirdropsError && (
        <p className="tw-mb-0 tw-text-sm tw-text-rose-300">
          {phase0AirdropsError}
        </p>
      )}

      <DropForgeAirdropSummaryActionRow
        title={t(locale, "dropForge.craft.artistAirdropsTitle")}
        category="ARTIST_AIRDROP"
        entries={artistAirdrops}
        inlineStatus={inlineStatuses?.artist}
        loading={phase0AirdropsLoading}
        summary={artistAirdropSummary}
        isInitialized={isInitialized}
        disabled={
          !isInitialized ||
          claimWritePending ||
          phase0AirdropsLoading ||
          artistAirdropSummary.totalAirdrops <= 0
        }
        buttonLabel={t(locale, "dropForge.airdropArtistCount", {
          count: formatInteger(locale, artistAirdropSummary.totalAirdrops),
        })}
        onClick={() =>
          runAirdropWrite({
            entries: artistAirdrops,
            actionLabel: "Airdrop Artist",
            mintingClaimAction: artistActionName,
          })
        }
        action={artistAction}
        claimWritePending={claimWritePending}
        actionPending={mintingClaimActionPending}
        onActionToggle={onMintingClaimActionToggle}
      />

      {networkMuseum ? (
        <DropForgeAirdropSummaryActionRow
          title={t(locale, "dropForge.networkMuseum")}
          category="NETWORK_MUSEUM_AIRDROP"
          buttonClassName="tw-whitespace-nowrap !tw-px-2 !tw-text-sm sm:!tw-text-base lg:!tw-w-auto lg:tw-min-w-64 lg:!tw-px-5"
          inlineStatus={museumStatus}
          loading={!!museumLoading}
          summary={{
            addresses: museumAirdrop ? 1 : 0,
            totalAirdrops: museumAirdrop?.amount ?? 0,
          }}
          isInitialized={isInitialized}
          disabled={
            !isInitialized ||
            claimWritePending ||
            !museumAirdrop ||
            museumInFlightOrComplete
          }
          buttonLabel={t(locale, "dropForge.airdropNetworkMuseum", {
            count: formatInteger(locale, museumAirdrop?.amount ?? 0),
          })}
          onClick={() =>
            runAirdropWrite({
              entries: museumAirdrop ? [museumAirdrop] : null,
              actionLabel: "Airdrop Network Museum",
              mintingClaimAction: NETWORK_MUSEUM_AIRDROP_ACTION,
            })
          }
          action={museumAction}
          completionControl={museumCompletionControl}
          claimWritePending={claimWritePending}
          actionPending={mintingClaimActionPending}
          onActionToggle={onMintingClaimActionToggle}
          showCompletionToggle={
            museumAction?.completed === true ||
            (museumStatus === undefined && unsavedReceipt === undefined)
          }
          recipient={museumAirdrop?.wallet}
        />
      ) : (
        <DropForgeAirdropSummaryActionRow
          title={t(locale, "dropForge.craft.teamAirdropsTitle")}
          category="TEAM_AIRDROP"
          entries={teamAirdrops}
          inlineStatus={inlineStatuses?.team}
          loading={phase0AirdropsLoading}
          summary={teamAirdropSummary}
          isInitialized={isInitialized}
          disabled={
            !isInitialized ||
            claimWritePending ||
            phase0AirdropsLoading ||
            teamAirdropSummary.totalAirdrops <= 0
          }
          buttonLabel={t(locale, "dropForge.airdropTeamCount", {
            count: formatInteger(locale, teamAirdropSummary.totalAirdrops),
          })}
          onClick={() =>
            runAirdropWrite({
              entries: teamAirdrops,
              actionLabel: "Airdrop Team",
              mintingClaimAction: teamActionName,
            })
          }
          action={teamAction}
          claimWritePending={claimWritePending}
          actionPending={mintingClaimActionPending}
          onActionToggle={onMintingClaimActionToggle}
        />
      )}
    </div>
  );
}

export function DropForgeSubscriptionAirdropSections({
  sections,
  isInitialized,
  claimWritePending,
  runAirdropWrite,
  mintingClaimActionsByName,
  mintingClaimActionPending,
  onMintingClaimActionToggle,
  inlineStatuses,
}: Readonly<{
  sections: LaunchSubscriptionAirdropSectionView[];
  inlineStatuses?: ReturnType<typeof getLaunchInlineStatuses>;
  isInitialized: boolean;
  claimWritePending: boolean;
  runAirdropWrite: DropForgeLaunchClaimPageViewProps["runAirdropWrite"];
  mintingClaimActionsByName: Record<string, ApiMintingClaimAction>;
  mintingClaimActionPending: string | null;
  onMintingClaimActionToggle: (
    action: string,
    completed: boolean
  ) => Promise<void>;
}>) {
  const locale = useBrowserLocale();
  if (sections.length === 0) {
    return null;
  }

  const availableActionNames = Object.keys(mintingClaimActionsByName);

  return (
    <div className="tw-space-y-5 tw-pt-3">
      {sections.map((section) => {
        const actionName = findBestMatchingLaunchActionName(
          availableActionNames,
          section.phaseKey
        );
        const action = actionName
          ? (mintingClaimActionsByName[actionName] ?? null)
          : null;
        const buttonLabel =
          section.airdropCount > 0
            ? t(locale, "dropForge.feedback.airdropSubscriptions", {
                count: formatInteger(locale, section.airdropCount),
              })
            : t(locale, "dropForge.feedback.subscriptions");
        return (
          <div key={section.phaseKey} className="tw-space-y-5">
            {section.error ? (
              <p className="tw-mb-0 tw-text-sm tw-text-rose-300">
                {section.error}
              </p>
            ) : null}
            <DropForgeAirdropSummaryActionRow
              title={section.title}
              category={
                getDropForgeManualAction(section.phaseKey) ?? section.phaseKey
              }
              entries={section.airdropEntries}
              inlineStatus={inlineStatuses?.subscription(section.phaseKey)}
              loading={section.loading}
              summary={section}
              isInitialized={isInitialized}
              disabled={
                !isInitialized ||
                claimWritePending ||
                section.loading ||
                section.airdropCount <= 0
              }
              buttonLabel={buttonLabel}
              onClick={() =>
                runAirdropWrite({
                  entries: section.airdropEntries,
                  actionLabel: "Airdrop Subscriptions",
                  mintingClaimAction: actionName,
                  manualCategory: section.phaseKey,
                })
              }
              action={action}
              claimWritePending={claimWritePending}
              actionPending={mintingClaimActionPending}
              onActionToggle={onMintingClaimActionToggle}
            />
          </div>
        );
      })}
    </div>
  );
}

export function DropForgeMetadataUpdateSection({
  manifoldClaim,
  metadataLocation,
  claimWritePending,
  isInitialized,
  onUpdate,
}: Readonly<{
  manifoldClaim: ManifoldClaim | null;
  metadataLocation: string | null | undefined;
  claimWritePending: boolean;
  isInitialized: boolean;
  onUpdate: () => void;
}>) {
  const uiLocale = useBrowserLocale();

  return (
    <div className="tw-space-y-4">
      <div className="tw-text-base tw-font-semibold tw-text-white">
        {t(uiLocale, "dropForge.metadataChangedStatus")}
      </div>
      <div className="tw-grid tw-grid-cols-1 tw-gap-4 lg:tw-grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] lg:tw-items-start lg:tw-gap-x-5">
        <DropForgeFieldBox
          label={t(uiLocale, "dropForge.onChainMetadataLabel")}
          contentClassName="tw-text-sm"
        >
          <span className="tw-block tw-max-w-full tw-truncate">
            <DropForgeArweaveLinkValue
              value={manifoldClaim?.location}
              truncate
            />
          </span>
        </DropForgeFieldBox>
        <DropForgeFieldBox
          label={t(uiLocale, "dropForge.updatedMetadataStatus")}
          contentClassName="tw-text-sm"
        >
          <span className="tw-block tw-max-w-full tw-truncate">
            <DropForgeArweaveLinkValue value={metadataLocation} truncate />
          </span>
        </DropForgeFieldBox>
        <button
          type="button"
          disabled={
            claimWritePending ||
            !isInitialized ||
            !manifoldClaim ||
            !metadataLocation
          }
          onClick={onUpdate}
          className={`${BTN_METADATA_UPDATE_ACTION} lg:tw-self-end`}
        >
          {claimWritePending
            ? t(uiLocale, "dropForge.processingStatus")
            : t(uiLocale, "dropForge.updateOnChainAction")}
        </button>
      </div>
    </div>
  );
}

export function DropForgeResearchAirdropSection({
  totalMinted,
  researchTargetEditionSize,
  researchTargetEditionSizeMax,
  onResearchTargetEditionSizeChange,
  claimWritePending,
  isInitialized,
  researchAirdropCount,
  runResearchAirdropWrite,
  researchAction,
  automationLaunch,
  mintingClaimActionPending,
  onMintingClaimActionToggle,
}: Readonly<{
  totalMinted: number;
  researchTargetEditionSize: number;
  researchTargetEditionSizeMax: number | null;
  onResearchTargetEditionSizeChange: (value: string) => void;
  claimWritePending: boolean;
  isInitialized: boolean;
  researchAirdropCount: number;
  runResearchAirdropWrite: (mintingClaimAction: string | null) => void;
  researchAction?: ApiMintingClaimAction | null;
  automationLaunch?: Parameters<typeof getLaunchResearchStatus>[0];
  mintingClaimActionPending: string | null;
  onMintingClaimActionToggle: (
    action: string,
    completed: boolean
  ) => Promise<void>;
}>) {
  const locale = useBrowserLocale();
  const reservation = useAirdropRow("RESEARCH_AIRDROP");
  const targetEditionId = useId();
  const isCompleted = researchAction?.completed ?? false;
  const isActionToggleDisabled =
    !isInitialized || claimWritePending || mintingClaimActionPending !== null;
  const researchActionName = researchAction?.action ?? null;
  const researchButtonLabel =
    researchAirdropCount > 0
      ? t(locale, "dropForge.research.airdropCount", {
          count: formatInteger(locale, researchAirdropCount),
        })
      : t(locale, "dropForge.research.airdrop");

  return (
    <div className="tw-space-y-5 tw-pt-4">
      <DropForgeSectionTitleWithToggle
        title={t(locale, "dropForge.research.heading")}
        status={
          <DropForgeInlineStatus
            status={airdropStatus(
              reservation,
              getLaunchResearchStatus(automationLaunch)
            )}
          />
        }
        action={reservation ? undefined : researchAction}
        toggleDisabled={isActionToggleDisabled}
        toggleAriaLabel={t(locale, "dropForge.research.completed")}
        onActionToggle={onMintingClaimActionToggle}
      />
      <div className="tw-grid tw-grid-cols-1 tw-gap-4 lg:tw-grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] lg:tw-items-start lg:tw-gap-x-5">
        <DropForgeFieldBox label={t(locale, "dropForge.research.totalMinted")}>
          {formatInteger(locale, totalMinted)}
        </DropForgeFieldBox>
        <DropForgeFieldBox
          label={t(locale, "dropForge.research.targetEditionSize")}
          htmlFor={targetEditionId}
        >
          <input
            id={targetEditionId}
            type="number"
            inputMode="numeric"
            min="0"
            max={researchTargetEditionSizeMax ?? undefined}
            step="1"
            value={researchTargetEditionSize}
            onChange={(e) => onResearchTargetEditionSizeChange(e.target.value)}
            className="tw-w-full tw-border-0 tw-bg-transparent tw-p-0 tw-text-white [color-scheme:dark] focus:tw-outline-none focus:tw-ring-0 focus-visible:tw-rounded-sm focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
          />
        </DropForgeFieldBox>
        <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-4 lg:tw-self-end">
          <button
            type="button"
            disabled={
              claimWritePending ||
              mintingClaimActionPending !== null ||
              !isInitialized ||
              !!reservation ||
              researchAirdropCount <= 0 ||
              isCompleted
            }
            onClick={() => runResearchAirdropWrite(researchActionName)}
            className={BTN_SUBSCRIPTIONS_AIRDROP}
          >
            {claimWritePending
              ? t(locale, "dropForge.research.processing")
              : researchButtonLabel}
          </button>
          {reservation?.recovery}
        </div>
      </div>
    </div>
  );
}
