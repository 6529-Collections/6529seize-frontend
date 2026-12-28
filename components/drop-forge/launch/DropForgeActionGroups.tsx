"use client";

import { NETWORK_MUSEUM_AIRDROP_LABEL } from "@/constants/network-museum-airdrop";
import { ChevronRightIcon } from "@heroicons/react/20/solid";
import { formatDropForgeActionTime } from "./drop-forge-retry-time";
import type { SupportedLocale } from "@/i18n/locales";
import { formatDecimalString, formatInteger } from "@/i18n/format";
import { formatEther } from "viem";
import { getAddressEtherscanLink } from "@/helpers/Helpers";
import type { ApiDropForgeLaunch } from "@/generated/models/ApiDropForgeLaunch";
import {
  ApiDropForgeActionKindEnum as Kind,
  ApiDropForgeActionStateEnum as State,
  type ApiDropForgeAction,
} from "@/generated/models/ApiDropForgeAction";
import { ApiDropForgeManualProgressStateEnum as ManualState } from "@/generated/models/ApiDropForgeManualProgress";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/drop-forge";
import DropForgeTransactionRecovery from "./DropForgeTransactionRecovery";
import DropForgeSupplyEvidence from "./DropForgeSupplyEvidence";
import {
  getAutomatedConfirmationStatus,
  getInlineStatusLabel,
  getManualInlineStatus,
  getVerifiedInitializationHash,
} from "./DropForgeInlineStatus";
import {
  getDropForgeActionGroup,
  getDropForgeActionRetryAt,
  getOpeningProgress,
  isDropForgeActionBlocked,
} from "./drop-forge-action-status";

const blockedLabel = "dropForge.actionBlocked";
const finalizedSupplyLabel = "dropForge.inline.waitingFinalizedSupply";
const actionLabels: Partial<Record<Kind, MessageKey>> = {
  [Kind.Initialize]: "dropForge.initialization",
  [Kind.Update]: "dropForge.phaseConfiguration",
};

const settled = (action: ApiDropForgeAction) =>
  action.state === State.Confirmed || action.state === State.Skipped;

const isActionOff = (
  action: ApiDropForgeAction,
  payArtistEnabled: boolean | undefined
) =>
  !settled(action) &&
  (Boolean(action.disabled_reason) ||
    (action.kind === Kind.PayArtist && payArtistEnabled === false));

function groupStatus(
  actions: ApiDropForgeAction[],
  now: number,
  payArtistEnabled: boolean | undefined
) {
  if (actions.every(settled)) return "dropForge.completed";
  if (actions.some(isDropForgeActionBlocked)) return blockedLabel;
  if (actions.some((action) => action.waiting_for_finalized_supply))
    return finalizedSupplyLabel;
  if (actions.every((action) => isActionOff(action, payArtistEnabled)))
    return "dropForge.actionOff";
  return actions.every((action) => settled(action) || action.due * 1000 > now)
    ? "dropForge.actionScheduled"
    : "dropForge.actionPending";
}

function wasCompletedManually(action: ApiDropForgeAction): boolean {
  if (action.kind === Kind.Initialize)
    return !!getVerifiedInitializationHash(action);
  const proof = action.manual_transaction;
  if (proof?.state !== ManualState.Confirmed) return false;
  return (
    action.observed === true ||
    !action.hash ||
    proof.hash === action.hash ||
    action.kind === Kind.Update
  );
}

function completedActionStatus(action: ApiDropForgeAction) {
  if ((action.unfilled_tokens ?? 0) > 0)
    return "dropForge.actionPartiallyFulfilled";
  const manual = wasCompletedManually(action);
  if (action.kind === Kind.Initialize)
    return manual
      ? "dropForge.inline.initializedManually"
      : "dropForge.inline.initialized";
  if (manual) return "dropForge.inline.completedManually";
  return action.observed ? "dropForge.actionSkipped" : "dropForge.actionDone";
}

function actionStatus(
  action: ApiDropForgeAction,
  now: number,
  waitingForInitialization: boolean,
  payArtistEnabled: boolean | undefined
) {
  if (action.state === State.Skipped) return "dropForge.actionSoldOut" as const;
  if (action.state === State.Confirmed) return completedActionStatus(action);
  if (action.waiting_for_finalized_supply) return finalizedSupplyLabel;
  if (isActionOff(action, payArtistEnabled))
    return "dropForge.actionOff" as const;
  if (action.state === State.Pending && waitingForInitialization)
    return "dropForge.actionInitializing" as const;
  if (isDropForgeActionBlocked(action)) return blockedLabel;
  if (action.state === State.Pending && action.due * 1000 > now)
    return "dropForge.actionScheduled" as const;
  if (action.state === State.Cancelled)
    return "dropForge.actionCancelled" as const;
  if (action.state === State.Failed) return "dropForge.actionFailed" as const;
  if (action.state === State.Signed)
    return "dropForge.actionSubmitted" as const;
  return action.attempt_error
    ? ("dropForge.actionReadinessFailed" as const)
    : ("dropForge.actionPending" as const);
}
function groupActions(actions: ApiDropForgeAction[]) {
  const groups = new Map<string, ApiDropForgeAction[]>();
  for (const action of actions) {
    const id = getDropForgeActionGroup(action);
    const group = groups.get(id) ?? [];
    group.push(action);
    groups.set(id, group);
  }
  return Array.from(groups.entries());
}
function ActionRow({
  launch,
  action,
  now,
  waitingForInitialization,
  payArtistEnabled,
  onChange,
}: Readonly<{
  launch: ApiDropForgeLaunch;
  action: ApiDropForgeAction;
  now: number;
  waitingForInitialization: boolean;
  payArtistEnabled: boolean | undefined;
  onChange: () => Promise<unknown>;
}>) {
  const locale = useBrowserLocale();
  const unfilledCards = action.unfilled_tokens ?? 0;
  const retryStatus =
    action.wallet_blocked !== true &&
    getDropForgeActionRetryAt(action, now) !== undefined
      ? t(locale, "dropForge.actionRetryWindow")
      : undefined;
  const explorer = (
    {
      1: "https://etherscan.io",
      11155111: "https://sepolia.etherscan.io",
    } as Partial<Record<number, string>>
  )[launch.chain_id];
  const labelKey = actionLabels[action.kind];
  const airdropLabel =
    action.label === NETWORK_MUSEUM_AIRDROP_LABEL
      ? t(locale, "dropForge.networkMuseumAirdrop")
      : action.label;
  const label =
    labelKey === undefined
      ? (airdropLabel ?? launch.phases[action.phase]?.name)
      : t(locale, labelKey);
  const manual = getManualInlineStatus(action, launch.chain_id);
  const automated = getAutomatedConfirmationStatus(action, launch.chain_id);
  const stateLabel = actionStatus(
    action,
    now,
    waitingForInitialization,
    payArtistEnabled
  );
  const manualLabel =
    manual &&
    !settled(action) &&
    !action.waiting_for_finalized_supply &&
    manual.key !== "transactionVerified"
      ? getInlineStatusLabel(locale, manual)
      : undefined;
  const showManualReceipt =
    manualLabel !== undefined ||
    action.waiting_for_finalized_supply === true ||
    (action.state === State.Confirmed && wasCompletedManually(action));
  const hash = showManualReceipt
    ? (manual?.hash ?? action.hash)
    : (action.hash ?? manual?.hash);
  const showError =
    Boolean(action.attempt_error) &&
    !settled(action) &&
    !action.waiting_for_finalized_supply &&
    !(
      getDropForgeActionGroup(action) === "phase-0" &&
      isDropForgeActionBlocked(action)
    );
  return (
    <li className="tw-text-sm tw-text-iron-200">
      <div className="tw-flex tw-items-baseline tw-justify-between tw-gap-x-3">
        <div className="tw-flex tw-min-w-0 tw-flex-1 tw-flex-wrap tw-items-baseline tw-gap-x-3 tw-gap-y-0.5">
          <span className="tw-min-w-0 tw-break-words">{label}</span>
          {hash && explorer && /^0x[\da-f]{64}$/i.test(hash) && (
            <a
              target="_blank"
              rel="noopener noreferrer"
              className="tw-text-primary-300"
              href={`${explorer}/tx/${hash}`}
              aria-label={t(locale, "dropForge.transactionLink", { hash })}
            >
              {t(locale, "dropForge.transaction")}
            </a>
          )}
        </div>
        <span
          className={`tw-max-w-[45%] tw-shrink-0 tw-break-words tw-text-right ${
            stateLabel === blockedLabel
              ? "tw-text-amber-300"
              : "tw-text-iron-400"
          }`}
        >
          {manualLabel ??
            (automated
              ? getInlineStatusLabel(locale, automated)
              : t(locale, stateLabel))}
        </span>
      </div>
      {unfilledCards > 0 && (
        <p className="tw-my-1 tw-text-iron-400">
          {t(locale, "dropForge.actionUnfilledCards", {
            count: formatInteger(locale, unfilledCards),
          })}
        </p>
      )}
      {action.payment_amount_wei && action.payment_recipient && (
        <p className="tw-my-1 tw-break-all tw-text-iron-300">
          {t(locale, "dropForge.settings.paymentDetails", {
            amount: formatDecimalString(
              locale,
              formatEther(BigInt(action.payment_amount_wei))
            ),
          })}
          {" · "}
          <a
            href={getAddressEtherscanLink(
              launch.chain_id,
              action.payment_recipient
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="tw-text-primary-300"
          >
            {action.payment_recipient}
          </a>
        </p>
      )}
      {action.disabled_reason && (
        <p className="tw-my-1 tw-text-iron-400">{action.disabled_reason}</p>
      )}
      {action.supply_evidence && !action.waiting_for_finalized_supply && (
        <DropForgeSupplyEvidence evidence={action.supply_evidence} />
      )}
      {showError && (
        <p role="alert" className="tw-my-1 tw-text-error">
          {action.attempt_error}
        </p>
      )}
      {retryStatus !== undefined && (
        <p className="tw-my-1 tw-text-iron-400">{retryStatus}</p>
      )}
      {action.hash && action.recovery && (
        <DropForgeTransactionRecovery
          launch={launch}
          action={action}
          onChange={onChange}
        />
      )}
    </li>
  );
}
function ActionList({
  actions,
  launch,
  now,
  payArtistEnabled,
  onChange,
}: Readonly<{
  actions: ApiDropForgeAction[];
  launch: ApiDropForgeLaunch;
  now: number;
  payArtistEnabled: boolean | undefined;
  onChange: () => Promise<unknown>;
}>) {
  const waitingForInitialization = actions.some(
    (action) => action.kind === Kind.Initialize && !settled(action)
  );
  return (
    <ol className="tw-mb-0 tw-list-none tw-space-y-2 tw-p-0">
      {actions.map((action) => (
        <ActionRow
          key={action.id}
          action={action}
          launch={launch}
          now={now}
          waitingForInitialization={
            waitingForInitialization && action.kind === Kind.Airdrop
          }
          payArtistEnabled={payArtistEnabled}
          onChange={onChange}
        />
      ))}
    </ol>
  );
}

function groupTitle(
  locale: SupportedLocale,
  id: string,
  phaseName: string | undefined
) {
  if (id === "phase-0") return t(locale, "dropForge.openingGroup");
  if (id === "research") return t(locale, "dropForge.researchGroup");
  if (id === "post-mint") return t(locale, "dropForge.postMintGroup");
  if (id === "metadata") return t(locale, "dropForge.metadataGroup");
  return phaseName ?? t(locale, "dropForge.phaseGroup");
}

function openingStatus(
  locale: SupportedLocale,
  status: ReturnType<typeof groupStatus>,
  actions: ApiDropForgeAction[]
): string {
  const { confirmed, total } = getOpeningProgress(actions);
  if (
    !total ||
    status === "dropForge.completed" ||
    status === "dropForge.actionOff"
  )
    return t(locale, status);
  return t(
    locale,
    status === blockedLabel
      ? "dropForge.opening.blockedCount"
      : "dropForge.opening.count",
    {
      confirmed: formatInteger(locale, confirmed),
      total: formatInteger(locale, total),
    }
  );
}

export default function DropForgeActionGroups({
  launch,
  now,
  payArtistEnabled,
  onChange,
}: Readonly<{
  launch: ApiDropForgeLaunch;
  now: number;
  payArtistEnabled: boolean | undefined;
  onChange: () => Promise<unknown>;
}>) {
  const locale = useBrowserLocale();
  const groups = groupActions(launch.actions);
  const opening = groups.find(([id]) => id === "phase-0");
  const laterGroups = groups.filter(([id]) => id !== "phase-0");
  const orderedGroups = opening ? [opening, ...laterGroups] : laterGroups;
  const openingMint = launch.phases[0];
  return (
    <div className="tw-divide-y tw-divide-iron-800 tw-border-t tw-border-iron-800">
      {orderedGroups.map(([id, actions]) => {
        const isOpening = id === "phase-0";
        const title = groupTitle(
          locale,
          id,
          launch.phases[actions[0]?.phase ?? 0]?.name
        );
        const status = groupStatus(actions, now, payArtistEnabled);
        return (
          <details key={id} className="tw-group/forge-phase tw-py-1">
            <summary className="tw-flex tw-min-h-11 tw-cursor-pointer tw-list-none tw-flex-wrap tw-items-center tw-justify-between tw-gap-x-3 tw-rounded-md tw-text-sm [&::-webkit-details-marker]:tw-hidden">
              <span className="tw-inline-flex tw-items-center tw-gap-2 tw-font-medium tw-text-iron-100">
                <ChevronRightIcon
                  aria-hidden="true"
                  className="tw-size-4 tw-transition-transform group-open/forge-phase:tw-rotate-90 motion-reduce:tw-transition-none"
                />
                {title}
              </span>
              <span
                className={
                  status === blockedLabel
                    ? "tw-text-amber-300"
                    : "tw-text-iron-400"
                }
              >
                {isOpening
                  ? openingStatus(locale, status, actions)
                  : t(locale, status)}
              </span>
            </summary>
            <div className="tw-pb-3 tw-pl-6">
              {isOpening && openingMint && openingMint.start * 1000 > now && (
                <p className="tw-mb-2 tw-text-sm tw-text-iron-400">
                  {t(locale, "dropForge.openingMintTime", {
                    time: formatDropForgeActionTime(locale, openingMint.start),
                  })}
                </p>
              )}
              <ActionList
                actions={actions}
                launch={launch}
                now={now}
                payArtistEnabled={payArtistEnabled}
                onChange={onChange}
              />
            </div>
          </details>
        );
      })}
    </div>
  );
}
