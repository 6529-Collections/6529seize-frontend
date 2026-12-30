import { NETWORK_MUSEUM_AIRDROP_LABEL } from "@/constants/network-museum-airdrop";
import type { ReactNode } from "react";
import { formatInteger, selectPluralCategory } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import DropForgeStatusPill from "@/components/drop-forge/DropForgeStatusPill";
import {
  getSubscriptionPhaseName,
  type LaunchPhaseKey,
} from "@/components/drop-forge/launch/drop-forge-launch-claim-page-client.helpers";
import {
  ApiDropForgeActionKindEnum as Kind,
  ApiDropForgeActionStateEnum as State,
  type ApiDropForgeAction,
} from "@/generated/models/ApiDropForgeAction";
import {
  ApiDropForgeLaunchStateEnum as LaunchState,
  type ApiDropForgeLaunch,
} from "@/generated/models/ApiDropForgeLaunch";
import { ApiDropForgeManualProgressStateEnum as ManualState } from "@/generated/models/ApiDropForgeManualProgress";
import type { DropForgeManualSubmission } from "@/hooks/useDropForgeManualWrite";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/drop-forge";
import {
  getDropForgeActionRetryAt,
  isDropForgeActionBlocked,
} from "./drop-forge-action-status";

type Status = {
  key:
    | "waitingInit"
    | "waitingPhase"
    | "reserved"
    | "sent"
    | "submitted"
    | "mined"
    | "waitingFinalizedSupply"
    | "transactionVerified"
    | "reverted"
    | "needsReview"
    | "blocked"
    | "retryScheduled"
    | "completedManually"
    | "initialized"
    | "initializedManually"
    | "phaseVerified"
    | "automationOff";
  phase?: string | undefined;
  detail?: string | undefined;
  hash?: string | undefined;
  chainId?: number | undefined;
  confirmations?: number | undefined;
  requiredConfirmations?: number | undefined;
};

const normalize = (value?: string) => value?.toLowerCase().replace(/\s/g, "");

export function withLocalManualSubmission(
  launch: ApiDropForgeLaunch | null | undefined,
  submission: DropForgeManualSubmission | null
) {
  if (!launch || launch.claim_id !== submission?.claim) return launch;
  if (
    launch.actions.some(
      (action) => action.manual_transaction?.hash === submission.hash
    )
  )
    return launch;
  const labels: Record<string, string> = {
    ARTIST_AIRDROP: "Airdrop - Artist",
    TEAM_AIRDROP: "Airdrop - Team",
    NETWORK_MUSEUM_AIRDROP: NETWORK_MUSEUM_AIRDROP_LABEL,
    PHASE0_AIRDROP: "Phase 0 Subscription Airdrops",
    PHASE1_AIRDROP: "Phase 1 Subscription Airdrops",
    PHASE2_AIRDROP: "Phase 2 Subscription Airdrops",
    PUBLIC_PHASE_AIRDROP: "Public Subscription Airdrops",
    RESEARCH_AIRDROP: "Research airdrop",
  };
  const actions = launch.actions.map((action) => {
    if (
      !submission.configPhase &&
      [State.Confirmed, State.Skipped].includes(action.state)
    )
      return action;
    const serverState = action.manual_transaction?.state;
    if (
      serverState === ManualState.Submitted ||
      serverState === ManualState.Mined
    )
      return action;
    const phaseName = normalize(launch.phases[action.phase]?.name);
    const phaseKey = phaseName === "public" ? "publicphase" : phaseName;
    const matches = submission.configPhase
      ? [Kind.Initialize, Kind.Update].includes(action.kind) &&
        phaseKey === submission.configPhase
      : action.kind === Kind.Airdrop &&
        action.label !== undefined &&
        normalize(action.label) === normalize(labels[submission.action ?? ""]);
    if (!matches) return action;
    return {
      ...action,
      manual_transaction: {
        hash: submission.hash,
        state: ManualState.Submitted,
      },
    };
  });
  return { ...launch, actions };
}

export function getManualInlineStatus(
  action: ApiDropForgeAction,
  chainId: number
): Status | undefined {
  const manual = action.manual_transaction;
  if (!manual) return undefined;
  const keys = {
    [ManualState.Submitted]: "submitted",
    [ManualState.Mined]: "mined",
    [ManualState.Confirmed]: "transactionVerified",
    [ManualState.Reverted]: "reverted",
    [ManualState.NeedsReview]: "needsReview",
  } as const;
  return {
    key: keys[manual.state],
    hash: manual.hash,
    detail: manual.error,
    confirmations: manual.confirmations,
    requiredConfirmations: manual.required_confirmations,
    chainId,
  };
}

export function getAutomatedConfirmationStatus(
  action: ApiDropForgeAction,
  chainId: number
): Status | undefined {
  if (
    action.state !== State.Signed ||
    isDropForgeActionBlocked(action) ||
    typeof action.confirmations !== "number" ||
    typeof action.required_confirmations !== "number"
  )
    return undefined;
  return {
    key: "mined",
    hash: action.hash ?? undefined,
    chainId,
    confirmations: action.confirmations,
    requiredConfirmations: action.required_confirmations,
  };
}

export function getVerifiedInitializationHash(action: ApiDropForgeAction) {
  const proof = action.manual_transaction;
  return proof?.state === ManualState.Confirmed &&
    (!action.hash || proof.hash === action.hash)
    ? proof.hash
    : undefined;
}

function getRowStatus(
  actions: ApiDropForgeAction[],
  waiting: Status | undefined,
  chainId: number
): Status | undefined {
  if (!actions.length) return undefined;
  if (
    actions.every(
      (action) => action.state === State.Confirmed && action.observed === true
    )
  )
    return {
      key: "completedManually",
      hash: actions[0]?.hash ?? undefined,
      chainId,
    };
  if (
    actions.every((action) =>
      [State.Confirmed, State.Skipped].includes(action.state)
    )
  )
    return actions
      .filter((action) => action.state === State.Confirmed)
      .map((action) => getManualInlineStatus(action, chainId))
      .find((status) => status?.key === "transactionVerified");
  const waitingForSupply = actions.find(
    (action) => action.waiting_for_finalized_supply
  );
  if (waitingForSupply)
    return {
      key: "waitingFinalizedSupply",
      hash: waitingForSupply.manual_transaction?.hash,
      chainId,
    };
  const manual = actions
    .filter(
      (action) => ![State.Confirmed, State.Skipped].includes(action.state)
    )
    .map((action) => getManualInlineStatus(action, chainId))
    .filter((status) => status !== undefined);
  const review = manual.find((status) =>
    ["reverted", "needsReview"].includes(status.key)
  );
  const inFlight = manual.find(
    (status) => status.key === "submitted" || status.key === "mined"
  );
  if (review || inFlight) return review ?? inFlight;
  const blocked = actions.find(isDropForgeActionBlocked);
  const automated = actions
    .map((action) => getAutomatedConfirmationStatus(action, chainId))
    .find((status) => status !== undefined);
  if (automated && !blocked) return automated;
  if (waiting) return waiting;
  if (
    actions.some(
      (action) => action.disabled_reason === "launch automation disabled"
    )
  )
    return { key: "automationOff" };
  if (blocked) {
    return { key: "blocked", detail: blocked.attempt_error ?? undefined };
  }
  const retrying = actions.find(
    (action) => getDropForgeActionRetryAt(action) !== undefined
  );
  if (retrying)
    return {
      key: "retryScheduled",
      detail: retrying.attempt_error ?? undefined,
    };
  return manual.find((status) => status.key === "transactionVerified");
}

function getPhaseSetupStatus(
  config: ApiDropForgeAction | undefined,
  initial: boolean,
  chainId: number
): Status | undefined {
  if (!config) return undefined;
  const proof = config.manual_transaction;
  const verifiedProof =
    proof?.state === ManualState.Confirmed ? proof : undefined;
  const configured = config.state === State.Confirmed;
  if (proof && proof.hash !== config.hash && !(configured && verifiedProof))
    return getManualInlineStatus(config, chainId);
  if (configured && initial) {
    const manualHash = getVerifiedInitializationHash(config);
    return {
      key: manualHash ? "initializedManually" : "initialized",
      hash: manualHash ?? config.hash ?? undefined,
      chainId,
    };
  }
  if (configured)
    return {
      key: "phaseVerified",
      hash: verifiedProof?.hash ?? config.hash ?? undefined,
      chainId,
    };
  return getRowStatus([config], undefined, chainId);
}

export function getLaunchInlineStatuses(
  launch: ApiDropForgeLaunch | null | undefined,
  phaseKey: "" | LaunchPhaseKey
) {
  if (
    !launch ||
    launch.state === LaunchState.Draft ||
    !phaseKey ||
    phaseKey === "research" ||
    phaseKey === "payartist"
  )
    return undefined;
  const phase = getSubscriptionPhaseName(phaseKey);
  const phaseIndex = launch.phases.findIndex(({ name }) =>
    phaseKey === "publicphase"
      ? ["public", "publicphase"].includes(normalize(name) ?? "")
      : normalize(name) === phaseKey
  );
  const config = launch.actions.find(
    (action) =>
      action.phase === phaseIndex &&
      [Kind.Initialize, Kind.Update].includes(action.kind)
  );
  const initial = phaseKey === "phase0";
  const waiting: Status | undefined =
    config &&
    config.state !== State.Confirmed &&
    config.manual_transaction?.state !== ManualState.Mined
      ? { key: initial ? "waitingInit" : "waitingPhase", phase }
      : undefined;
  const airdrops = launch.actions.filter(
    (action) => action.kind === Kind.Airdrop
  );
  const byLabel = (label: string) =>
    airdrops.filter((action) => normalize(action.label) === normalize(label));
  const museumAction = initial
    ? byLabel(NETWORK_MUSEUM_AIRDROP_LABEL)[0]
    : undefined;
  let museum: Status | undefined;
  if (museumAction?.state === State.Confirmed && !museumAction.observed) {
    museum = {
      key: "transactionVerified",
      hash: museumAction.hash ?? undefined,
      chainId: launch.chain_id,
    };
  } else if (museumAction) {
    museum = getRowStatus([museumAction], waiting, launch.chain_id);
  }
  return {
    museum,
    setup: getPhaseSetupStatus(config, initial, launch.chain_id),
    artist: initial
      ? getRowStatus(byLabel("Airdrop - Artist"), waiting, launch.chain_id)
      : undefined,
    team: initial
      ? getRowStatus(byLabel("Airdrop - Team"), waiting, launch.chain_id)
      : undefined,
    subscription: (key: LaunchPhaseKey) => {
      if (key === "publicphase") {
        const publicConfig = launch.actions.find(
          (action) =>
            action.kind === Kind.Update &&
            ["public", "publicphase"].includes(
              normalize(launch.phases[action.phase]?.name) ?? ""
            )
        );
        // Gapless Public batches follow Phase 2 setup, ahead of the Public update.
        const actions = byLabel("Public Subscription Airdrops");
        const prerequisite =
          actions[0]?.phase === publicConfig?.phase
            ? publicConfig
            : launch.actions.find(
                (action) =>
                  action.kind === Kind.Update &&
                  action.phase === actions[0]?.phase
              );
        const publicWaiting: Status | undefined =
          prerequisite && prerequisite.state !== State.Confirmed
            ? {
                key: "waitingPhase",
                phase: launch.phases[prerequisite.phase]?.name,
              }
            : undefined;
        return getRowStatus(actions, publicWaiting, launch.chain_id);
      }
      return getRowStatus(
        byLabel(`${getSubscriptionPhaseName(key)} Subscription Airdrops`),
        waiting,
        launch.chain_id
      );
    },
  };
}

export function getLaunchResearchStatus(
  launch: ApiDropForgeLaunch | null | undefined
): Status | undefined {
  const action = launch?.actions.find(
    (candidate) => candidate.id === "research-airdrop"
  );
  return launch && action
    ? getRowStatus([action], undefined, launch.chain_id)
    : undefined;
}

export function getInlineStatusLabel(locale: SupportedLocale, status: Status) {
  const { confirmations, requiredConfirmations } = status;
  if (
    status.key === "mined" &&
    confirmations !== undefined &&
    requiredConfirmations !== undefined &&
    Number.isSafeInteger(confirmations) &&
    Number.isSafeInteger(requiredConfirmations) &&
    confirmations > 0 &&
    confirmations < requiredConfirmations
  ) {
    const key =
      selectPluralCategory(locale, requiredConfirmations) === "one"
        ? "dropForge.inline.confirmationCount.one"
        : "dropForge.inline.confirmationCount.other";
    return t(locale, key, {
      count: formatInteger(locale, confirmations),
      total: formatInteger(locale, requiredConfirmations),
    });
  }
  return t(locale, `dropForge.inline.${status.key}`, {
    phase: status.phase ?? "",
  });
}

export function DropForgeInlineStatus({
  status,
  heading,
  isInitialization = false,
}: Readonly<{
  status: Status | undefined;
  heading?: ReactNode;
  isInitialization?: boolean;
}>) {
  const locale = useBrowserLocale();
  if (!status)
    return (
      <div className="tw-contents">
        {heading}
        <output aria-atomic="true" />
      </div>
    );
  const positive = [
    "completedManually",
    "initialized",
    "initializedManually",
    "phaseVerified",
    "transactionVerified",
  ].includes(status.key);
  const needsAttention = ["needsReview", "reverted", "blocked"].includes(
    status.key
  );
  const explorers: Partial<Record<number, string>> = {
    1: "https://etherscan.io",
    11155111: "https://sepolia.etherscan.io",
  };
  const explorer =
    status.chainId === undefined ? undefined : explorers[status.chainId];
  let tone = "tw-bg-blue-950 tw-text-blue-200 tw-ring-blue-500/40";
  if (positive)
    tone = "tw-bg-emerald-950 tw-text-emerald-200 tw-ring-emerald-600/40";
  if (needsAttention)
    tone = "tw-bg-amber-950 tw-text-amber-200 tw-ring-amber-500/40";
  const adminPermissionError =
    status.detail === "Operational signer lacks creator-admin permission";
  const permissionLabel = isInitialization
    ? "dropForge.inline.adminCanInitialize"
    : "dropForge.inline.adminPermission";
  const detail = adminPermissionError
    ? t(locale, permissionLabel)
    : status.detail;
  const hasHeading = heading !== undefined && heading !== null;
  return (
    <div
      className={
        hasHeading ? "tw-space-y-1.5" : "tw-inline-block tw-max-w-full"
      }
    >
      <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2">
        {heading}
        <output aria-atomic="true">
          <DropForgeStatusPill
            label={getInlineStatusLabel(locale, status)}
            className={tone}
          />
        </output>
        {explorer && status.hash && /^0x[\da-f]{64}$/i.test(status.hash) && (
          <a
            href={`${explorer}/tx/${status.hash}`}
            target="_blank"
            rel="noreferrer"
            aria-label={t(locale, "dropForge.transactionLink", {
              hash: `${status.hash.slice(0, 10)}…${status.hash.slice(-6)}`,
            })}
            className="tw-text-sm tw-text-primary-300 hover:tw-underline"
          >
            {t(locale, "dropForge.transaction")}
          </a>
        )}
      </div>
      {detail &&
        (adminPermissionError || (hasHeading && detail.length <= 120) ? (
          <p className="tw-mb-0 tw-text-sm tw-text-iron-300 [overflow-wrap:anywhere]">
            {detail}
          </p>
        ) : (
          <details className="tw-text-sm tw-text-iron-300">
            <summary className="tw-w-fit tw-cursor-pointer tw-rounded-sm">
              {t(locale, "dropForge.transactionDetails")}
            </summary>
            <span className="[overflow-wrap:anywhere]">{detail}</span>
          </details>
        ))}
    </div>
  );
}
