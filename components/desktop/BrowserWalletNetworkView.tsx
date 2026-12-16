"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { getAddress } from "viem";
import { formatFake6529 } from "@/components/chain-identity/chainAmount";
import {
  ALL_USE_CASES,
  SUPPORTED_COLLECTIONS,
} from "@/components/delegation/delegation-constants";
import type { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatDate, formatDecimalString, formatList } from "@/i18n/format";
import "@/i18n/namespaces/browser-wallet-network";
import { t, tRich } from "@/i18n/messages";
import type { NetworkSignature } from "@/lib/desktop/wallet-network/check";
import type { DecisionAdminCheck } from "@/lib/desktop/wallet-network/decisionAdmin";
import type {
  NetworkDecisionName,
  NetworkWaitingChange,
  WaveSettingChange,
} from "@/lib/desktop/wallet-network/names";
import BrowserWalletDecisionAdmin from "./BrowserWalletDecisionAdmin";
import BrowserWalletJoinWallet from "./BrowserWalletJoinWallet";
import BrowserWalletProxyTdh from "./BrowserWalletProxyTdh";
import {
  ALERT_BOX_CLASS,
  FeeCurrencyNotice,
  RecipientNotice,
  RetryButton,
  WaitingChangeNotice,
  waitingChangeLine,
} from "./BrowserWalletNetworkNotices";
import BrowserWalletWavePolicy from "./BrowserWalletWavePolicy";
import type { DecisionAdminState } from "./useDecisionAdminCheck";
import {
  hasNameableIds,
  isWaveTarget,
  useNetworkNames,
  type FeeCurrencyState,
  type NetworkNames,
  type RecipientState,
  type WaitingChangeState,
  type WavePolicyState,
} from "./useNetworkNames";

type Locale = ReturnType<typeof useBrowserLocale>;

interface Detail {
  readonly label: string;
  readonly value: string;
}

const DATE_TIME: Intl.DateTimeFormatOptions = {
  dateStyle: "medium",
  timeStyle: "short",
};

/** A 32-byte id in the short form the sentence uses; details show it whole. */
const shortId = (value: string): string =>
  /^0x[0-9a-f]{64}$/.test(value)
    ? `${value.slice(0, 6)}…${value.slice(-4)}`
    : value;

/**
 * What the signature can cost: nothing for an identity document; the fee
 * for a change; for a session-key grant, the fee plus the key's budget; and
 * for a transfer, the amount moved plus the fee.
 */
function safetyKey(network: NetworkSignature) {
  if (network.maxFee === null) return "browserConnector.wallet.safety";
  if (network.operation === "BalanceTransfer") {
    return "browserConnector.network.safetyTransfer";
  }
  return network.grant === null
    ? "browserConnector.network.safety"
    : "browserConnector.network.safetyGrant";
}

const FAKE6529_UNIT = 10n ** 18n;
const FAKE6529_DECIMALS = 18;

/**
 * A $fake6529 amount given in base units, with every decimal it has (never
 * rounded: a transfer shows exactly what it moves), in the reader's locale.
 */
function exactFake6529(locale: Locale, baseUnits: string): string {
  const value = BigInt(baseUnits);
  const whole = (value / FAKE6529_UNIT).toString();
  const digits = (value % FAKE6529_UNIT)
    .toString()
    .padStart(FAKE6529_DECIMALS, "0");
  // The decimals without their trailing zeros.
  let end = digits.length;
  while (end > 0 && digits[end - 1] === "0") end -= 1;
  const fraction = digits.slice(0, end);
  return formatDecimalString(
    locale,
    fraction === "" ? whole : `${whole}.${fraction}`
  );
}

/** Whether (and how) each change can be changed afterwards (chain rules). */
const RATING_AFTER = "browserConnector.network.after.RatingSet";
const AFTER_KEYS = {
  VoteSet: "browserConnector.network.after.VoteSet",
  "RatingSet.rep": RATING_AFTER,
  "RatingSet.nic": RATING_AFTER,
  "RatingSet.waveRep": RATING_AFTER,
  "RatingSet.waveRepNoCategory": RATING_AFTER,
  PollBallotSet: "browserConnector.network.after.PollBallotSet",
  HandleClaim: "browserConnector.network.after.HandleClaim",
  "HandleClaim.first": "browserConnector.network.after.HandleClaimFirst",
  SettlementRequest: "browserConnector.network.after.SettlementRequest",
  "SettlementRequest.one": "browserConnector.network.after.SettlementRequest",
  BalanceTransfer: "browserConnector.network.after.BalanceTransfer",
  IdentityRemove: "browserConnector.network.after.IdentityRemove",
  IdentityJoin: "browserConnector.network.after.IdentityJoin",
  "DelegationSet.identity": "browserConnector.network.after.DelegationSet",
  "DelegationSet.wallet": "browserConnector.network.after.DelegationSet",
  DelegationRevoke: "browserConnector.network.after.DelegationRevoke",
  WavePolicyReplace: "browserConnector.network.after.WavePolicyReplace",
  PolicyCancel: "browserConnector.network.after.PolicyCancel",
  WavePauseSet: "browserConnector.network.after.WavePauseSet",
  WavePauseRemove: "browserConnector.network.after.WavePauseRemove",
  DecisionArchive: "browserConnector.network.after.DecisionArchive",
  GroupCreate: "browserConnector.network.after.GroupCreate",
  GroupReplace: "browserConnector.network.after.GroupReplace",
  ModerationDecide: "browserConnector.network.after.ModerationDecide",
  WaveCreate: "browserConnector.network.after.WaveCreate",
  "PtdhGrant.identity": "browserConnector.network.after.PtdhGrant",
  "PtdhGrant.wallet": "browserConnector.network.after.PtdhGrant",
  "PtdhGrant.many": "browserConnector.network.after.PtdhGrant",
  PtdhRevoke: "browserConnector.network.after.PtdhRevoke",
  PtdhEndSet: "browserConnector.network.after.PtdhEndSet",
  "PtdhRate.rep": "browserConnector.network.after.PtdhRate",
  "PtdhRate.nic": "browserConnector.network.after.PtdhRate",
  "PtdhRate.waveRep": "browserConnector.network.after.PtdhRate",
  "PtdhRate.waveRepNoCategory": "browserConnector.network.after.PtdhRate",
  "PtdhRevoke.one": "browserConnector.network.after.PtdhRevoke",
} as const;

/** Numbers in a sentence, written in the reader's locale. */
const NUMBER_KEYS = new Set([
  "value",
  "amount",
  "version",
  "result",
  "entries",
  "pause",
  "holders",
  "grants",
]);

/**
 * What the network fee means for an operation, under the fee row: a settle
 * is charged when the network includes it, even when someone else settled
 * the result first (the chain's settlement request rules).
 */
const FEE_NOTE_KEY = "browserConnector.network.feeNote.SettlementRequest";

/**
 * How many name lines a signature can show: its identity, the rated
 * identity or wave, the entry, the decision, a transfer's recipient and the
 * waiting change a cancel names.
 */
const expectedNameLines = (network: NetworkSignature): number =>
  (network.principal === null ? 0 : 1) +
  (network.recipient === null ? 0 : 1) +
  ["target", "entry", "decision", "wave", "change"].filter(
    (key) => key in network.summary
  ).length;

/**
 * The names box's height for that many lines, so it keeps its place while
 * the names load and has no empty space once they arrive: padding (1.5rem),
 * the heading (1.25rem), the gap below it (0.5rem), and 1.25rem lines
 * 0.25rem apart.
 */
const NAMES_MIN_HEIGHT = [
  "tw-min-h-[4.5rem]",
  "tw-min-h-[4.5rem]",
  "tw-min-h-[6rem]",
  "tw-min-h-[7.5rem]",
  "tw-min-h-[9rem]",
] as const;

const namesMinHeight = (network: NetworkSignature): string =>
  NAMES_MIN_HEIGHT[Math.min(expectedNameLines(network), 4)] ??
  NAMES_MIN_HEIGHT[4];

const afterKey = (network: NetworkSignature) =>
  Object.hasOwn(AFTER_KEYS, network.title)
    ? AFTER_KEYS[network.title as keyof typeof AFTER_KEYS]
    : null;

/** Operation codes a session key's grant may list, and their names. */
const GRANT_OP_KEYS = {
  258: "browserConnector.network.grantOp.identity",
  1542: "browserConnector.network.grantOp.vote",
  1544: "browserConnector.network.grantOp.poll",
  1793: "browserConnector.network.grantOp.rating",
} as const;

function grantOpNames(locale: Locale, ops: readonly number[]): string {
  return formatList(
    locale,
    ops.map((op) =>
      op in GRANT_OP_KEYS
        ? t(locale, GRANT_OP_KEYS[op as keyof typeof GRANT_OP_KEYS])
        : String(op)
    )
  );
}

/** A delegation use case by number and its name in the Delegation Center. */
function labelUseCase(locale: Locale, id: string): string {
  const known = ALL_USE_CASES.find((item) => String(item.use_case) === id);
  return known
    ? t(locale, "browserConnector.tx.useCase", { id, name: known.display })
    : id;
}

/** A delegation collection by its Delegation Center name, else its address. */
const collectionLabel = (address: string): string =>
  SUPPORTED_COLLECTIONS.find(
    (item) => item.contract.toLowerCase() === address.toLowerCase()
  )?.title ?? getAddress(address);

/** A wallet address's length as text: `0x` and 40 hex digits. */
const WALLET_LENGTH = 42;

/** The sentence's values, with ids shortened and numbers localized. */
function sentenceValues(
  locale: Locale,
  summary: Readonly<Record<string, string>>
): Record<string, string> {
  const values: Record<string, string> = {};
  for (const [key, value] of Object.entries(summary)) {
    if (NUMBER_KEYS.has(key)) {
      values[key] = formatDecimalString(locale, value);
    } else if (key === "tokens") {
      values[key] = exactFake6529(locale, value);
    } else if (key === "start") {
      // A pause's start, which is when its signature stops being valid.
      values[key] = formatDate(locale, Number(value), DATE_TIME);
    } else if (key === "useCase") {
      values[key] = labelUseCase(locale, value);
    } else if (key === "collection") {
      values[key] = collectionLabel(value);
    } else if (
      key === "delegate" ||
      (key === "holder" && value.length === WALLET_LENGTH)
    ) {
      // A delegate, or a proxy TDH grant's wallet holder.
      values[key] = getAddress(value);
    } else if (key === "options") {
      values[key] = formatList(locale, value.split(", "));
    } else {
      values[key] = shortId(value);
    }
  }
  return values;
}

/** The sentence that says what the signature does. */
export const networkTitle = (
  locale: Locale,
  network: NetworkSignature
): string =>
  t(
    locale,
    `browserConnector.network.title.${network.title}`,
    sentenceValues(locale, network.summary)
  );

/** A name from 6529 Network data, isolated from the text around it. */
const nameNode = (name: string, key = "name") => <bdi key={key}>{name}</bdi>;

/**
 * The decision a signature names, with its wave: by its title on 6529.io,
 * else by its 6529 Network number, so two decisions of one wave read apart.
 * A title read without its wave's name is still shown.
 */
function decisionLine(
  locale: Locale,
  decision: NetworkDecisionName
): ReactNode {
  const number =
    decision.number === null
      ? null
      : formatDecimalString(locale, decision.number);
  if (decision.wave === null) {
    if (decision.title !== null) {
      return tRich(locale, "browserConnector.network.names.decisionTitle", {
        title: nameNode(decision.title, "title"),
      });
    }
    return number === null
      ? null
      : t(locale, "browserConnector.network.names.decisionNumber", { number });
  }
  const name = nameNode(decision.wave);
  if (decision.title !== null) {
    return tRich(locale, "browserConnector.network.names.decisionTitled", {
      title: nameNode(decision.title, "title"),
      name,
    });
  }
  return number === null
    ? tRich(locale, "browserConnector.network.names.decision", { name })
    : tRich(locale, "browserConnector.network.names.decisionNumbered", {
        number,
        name,
      });
}

type NameKey =
  | "browserConnector.network.names.identity"
  | "browserConnector.network.names.target"
  | "browserConnector.network.names.wave"
  | "browserConnector.network.names.recipient"
  | "browserConnector.network.names.settingsWave";

/** Names from 6529 Network data, each saying what it names. */
function nameLines(
  locale: Locale,
  network: NetworkSignature,
  names: NetworkNames,
  change: NetworkWaitingChange | null
): { readonly key: string; readonly node: ReactNode }[] {
  const lines: { readonly key: string; readonly node: ReactNode }[] = [];
  const add = (key: NameKey, name: string | null) => {
    if (name !== null) {
      lines.push({ key, node: tRich(locale, key, { name: nameNode(name) }) });
    }
  };
  add("browserConnector.network.names.identity", names.identity);
  add(
    isWaveTarget(network)
      ? "browserConnector.network.names.wave"
      : "browserConnector.network.names.target",
    names.target
  );
  if (names.entry !== null) {
    const number = formatDecimalString(locale, names.entry.number);
    lines.push({
      key: "entry",
      node:
        names.entry.author === null
          ? t(locale, "browserConnector.network.names.entry", { number })
          : tRich(locale, "browserConnector.network.names.entryBy", {
              number,
              author: nameNode(names.entry.author),
            }),
    });
  }
  const decision =
    names.decision === null ? null : decisionLine(locale, names.decision);
  if (decision !== null) lines.push({ key: "decision", node: decision });
  add("browserConnector.network.names.recipient", names.recipient);
  add("browserConnector.network.names.settingsWave", names.wave);
  if (change !== null) {
    lines.push({ key: "change", node: waitingChangeLine(locale, change) });
  }
  return lines;
}

/**
 * For a settle: the sentence numbers the decision's results from 1 (check.ts
 * shows the signed `occurrence` plus one), while the signed data counts them
 * from 0, as the chain does. Said next to the signed fields; null otherwise.
 */
function settleOccurrenceNote(
  locale: Locale,
  network: NetworkSignature,
  details: readonly Detail[]
): string | null {
  if (network.operation !== "SettlementRequest") return null;
  const result = network.summary["result"];
  const occurrence = details.find(
    (detail) => detail.label === "body.occurrence"
  )?.value;
  if (result === undefined || occurrence === undefined) return null;
  return t(locale, "browserConnector.network.settleOccurrenceNote", {
    result: formatDecimalString(locale, result),
    occurrence: formatDecimalString(locale, occurrence),
  });
}

/**
 * A delegation's tokens (every token, or one by id) and, for a new one,
 * when it ends (never, or a date).
 */
function DelegationRows({
  locale,
  delegation,
}: {
  readonly locale: Locale;
  readonly delegation: NonNullable<NetworkSignature["delegation"]>;
}) {
  return (
    <>
      <div>
        <dt className="tw-text-iron-400">
          {t(locale, "browserConnector.network.delegation.tokens")}
        </dt>
        <dd className="tw-m-0 tw-break-all tw-text-iron-100">
          {delegation.tokenId === null
            ? t(locale, "browserConnector.network.delegation.allTokens")
            : t(locale, "browserConnector.network.delegation.token", {
                id: delegation.tokenId.toString(),
              })}
        </dd>
      </div>
      {delegation.expiry !== null && (
        <div>
          <dt className="tw-text-iron-400">
            {t(locale, "browserConnector.network.delegation.expiry")}
          </dt>
          <dd className="tw-m-0 tw-text-iron-100">
            {delegation.expiry === 0n
              ? t(locale, "browserConnector.network.delegation.never")
              : formatDate(locale, Number(delegation.expiry) * 1000, DATE_TIME)}
          </dd>
        </div>
      )}
    </>
  );
}

/**
 * Whose account the change is for: a settle and a transfer are paid from
 * the wallet's own $fake6529 (a transfer also names the identity it goes
 * to, in full); every other change names its identity, or says it is the
 * wallet's own (a delegation, or the end of grants it holds on its own).
 */
function AccountRows({
  locale,
  network,
}: {
  readonly locale: Locale;
  readonly network: NetworkSignature;
}) {
  if (network.operation === "SettlementRequest") {
    return (
      <div>
        <dt className="tw-text-iron-400">
          {t(locale, "browserConnector.network.payer")}
        </dt>
        <dd className="tw-m-0 tw-text-iron-100">
          {t(locale, "browserConnector.network.payerWallet")}
        </dd>
      </div>
    );
  }
  if (network.recipient !== null) {
    return (
      <>
        <div>
          <dt className="tw-text-iron-400">
            {t(locale, "browserConnector.network.transferFrom")}
          </dt>
          <dd className="tw-m-0 tw-text-iron-100">
            {t(locale, "browserConnector.network.transferFromWallet")}
          </dd>
        </div>
        <div>
          <dt className="tw-text-iron-400">
            {t(locale, "browserConnector.network.transferTo")}
          </dt>
          <dd className="tw-m-0 tw-break-all tw-font-mono tw-text-iron-100">
            {network.recipient}
          </dd>
        </div>
      </>
    );
  }
  return (
    <div>
      <dt className="tw-text-iron-400">
        {t(locale, "browserConnector.network.identity")}
      </dt>
      <dd className="tw-m-0 tw-break-all tw-font-mono tw-text-iron-100">
        {network.principal ?? t(locale, noIdentityKey(network))}
      </dd>
    </div>
  );
}

/**
 * What the identity row says for principal zero: a delegation is the
 * wallet's own record, and the end of proxy TDH grants is for grants the
 * wallet holds on its own; otherwise the change creates an identity.
 */
function noIdentityKey(network: NetworkSignature) {
  if (network.delegation !== null) {
    return "browserConnector.network.walletOnly";
  }
  return network.proxyTdh === null
    ? "browserConnector.network.newIdentity"
    : "browserConnector.network.ptdh.walletHolds";
}

/** How long "Copied" or the copy failure stays on screen. */
const COPY_STATUS_MS = 4_000;
/** The pause between clearing the copy status and the new one. */
const ANNOUNCE_DELAY_MS = 100;

/** The full session key, wrapped, with a control to copy it. */
function GrantKey({
  locale,
  value,
}: {
  readonly locale: Locale;
  readonly value: string;
}) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current);
    },
    []
  );
  const show = (next: "copied" | "failed") => {
    setStatus(next);
    if (timer.current !== null) clearTimeout(timer.current);
    // Back to quiet after a while, so the next copy is announced again.
    timer.current = setTimeout(() => setStatus("idle"), COPY_STATUS_MS);
  };
  // Cleared first and set a moment later, so the live region changes (and
  // is announced) even when the same result comes twice.
  const later = (next: "copied" | "failed") => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = setTimeout(() => show(next), ANNOUNCE_DELAY_MS);
  };
  const copy = () => {
    setStatus("idle");
    if (!("clipboard" in navigator)) {
      // No clipboard here (an older browser or an insecure page): the key
      // stays selectable.
      later("failed");
      return;
    }
    navigator.clipboard
      .writeText(value)
      .then(() => later("copied"))
      .catch(() => later("failed"));
  };
  return (
    <div className="tw-flex tw-min-w-0 tw-flex-col tw-gap-2">
      <span className="tw-text-sm tw-text-amber-200">
        {t(locale, "browserConnector.network.grantKey")}
      </span>
      <code className="tw-block tw-break-all tw-font-mono tw-text-sm tw-text-amber-50">
        {value}
      </code>
      <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-3">
        <button
          type="button"
          onClick={copy}
          className="tw-min-h-11 tw-rounded-lg tw-border tw-border-solid tw-border-amber-400 tw-bg-transparent tw-px-4 tw-py-2 tw-text-sm tw-font-semibold tw-text-amber-100 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400"
        >
          {t(locale, "browserConnector.network.copyKey")}
        </button>
        <output aria-live="polite" className="tw-text-sm tw-text-amber-100">
          {status === "copied" && t(locale, "browserConnector.network.copied")}
          {status === "failed" &&
            t(locale, "browserConnector.network.copyFailed")}
        </output>
      </div>
    </div>
  );
}

/**
 * A 6529 Network change for the browser page: what it does in one sentence,
 * names for its ids from 6529 Network data, whether it can be changed later,
 * the identity (for a settle or a transfer, that the wallet itself pays),
 * a proxy TDH grant's holders, scope and end day or the grants an end
 * names, the most fee it allows and how long the signature can be used, a
 * notice for a session-key grant, the check of a transfer's recipient, and
 * every signed field.
 */
export default function BrowserWalletNetworkView({
  locale,
  network,
  details,
  feeCurrency,
  onRetryFeeCurrency,
  recipient,
  onRetryRecipient,
  joinConfirmed,
  onJoinConfirmedChange,
  wavePolicy,
  onRetryWavePolicy,
  waitingChange,
  onRetryWaitingChange,
  decisionAdmin,
  onRetryDecisionAdmin,
}: {
  readonly locale: Locale;
  readonly network: NetworkSignature;
  readonly details: readonly Detail[];
  /** Whether the network's fee token is confirmed as $fake6529. */
  readonly feeCurrency: FeeCurrencyState;
  readonly onRetryFeeCurrency: () => void;
  /** For a transfer: whether it goes to this wallet's own identity. */
  readonly recipient: RecipientState;
  readonly onRetryRecipient: () => void;
  /** For a join: whether the user ticked that they control the wallet. */
  readonly joinConfirmed: boolean;
  readonly onJoinConfirmedChange: (confirmed: boolean) => void;
  /** For a wave settings change: its check against the wave, and what it changes. */
  readonly wavePolicy: {
    readonly state: WavePolicyState;
    readonly changes: readonly WaveSettingChange[];
  };
  readonly onRetryWavePolicy: () => void;
  /** For a cancel: whether the change it names waits, and that change. */
  readonly waitingChange: {
    readonly state: WaitingChangeState;
    readonly change: NetworkWaitingChange | null;
  };
  readonly onRetryWaitingChange: () => void;
  /** For a decision's pause, resume or archive: its check against the decision. */
  readonly decisionAdmin: {
    readonly state: DecisionAdminState;
    readonly check: DecisionAdminCheck | null;
  };
  readonly onRetryDecisionAdmin: () => void;
}) {
  const { grant } = network;
  const lookup = useNetworkNames(network);
  const names = nameLines(locale, network, lookup.names, waitingChange.change);
  const showNames = hasNameableIds(network);
  const after = afterKey(network);
  const occurrenceNote = settleOccurrenceNote(locale, network, details);
  return (
    <>
      <p className="tw-m-0 tw-text-lg tw-font-semibold [overflow-wrap:anywhere]">
        {networkTitle(locale, network)}
      </p>
      {showNames && (
        <div
          className={`${namesMinHeight(network)} tw-rounded-lg tw-bg-iron-900 tw-p-3 tw-text-sm`}
          aria-busy={!lookup.settled}
        >
          <p className="tw-m-0 tw-text-iron-400">
            {t(locale, "browserConnector.network.names.heading")}
          </p>
          {names.length === 0 ? (
            <p className="tw-m-0 tw-mt-2 tw-text-iron-300">
              {t(
                locale,
                lookup.settled
                  ? "browserConnector.network.names.none"
                  : "browserConnector.network.names.loading"
              )}
            </p>
          ) : (
            <ul className="tw-m-0 tw-mt-2 tw-flex tw-list-none tw-flex-col tw-gap-1 tw-p-0 tw-text-iron-100 [overflow-wrap:anywhere]">
              {names.map((line) => (
                <li key={line.key}>{line.node}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      {after !== null && (
        <p className="tw-m-0 tw-text-sm tw-text-iron-200">{t(locale, after)}</p>
      )}
      <dl className="tw-m-0 tw-flex tw-flex-col tw-gap-2 tw-text-sm">
        <AccountRows locale={locale} network={network} />
        {network.delegation !== null && (
          <DelegationRows locale={locale} delegation={network.delegation} />
        )}
        {network.proxyTdh !== null && (
          <BrowserWalletProxyTdh locale={locale} proxyTdh={network.proxyTdh} />
        )}
        {network.maxFee !== null && (
          <div>
            <dt className="tw-text-iron-400">
              {t(locale, "browserConnector.network.fee")}
            </dt>
            <dd className="tw-m-0 tw-text-iron-100">
              {t(locale, "browserConnector.network.feeValue", {
                fee: formatFake6529(locale, network.maxFee, true),
              })}
            </dd>
            {network.operation === "SettlementRequest" && (
              <dd className="tw-m-0 tw-mt-1 tw-text-iron-200">
                {t(locale, FEE_NOTE_KEY)}
              </dd>
            )}
            <dd className="tw-m-0 tw-mt-1 tw-text-iron-300">
              {t(locale, "browserConnector.network.feeToken")}
            </dd>
          </div>
        )}
        {network.expiresAtMs !== null && (
          <div>
            <dt className="tw-text-iron-400">
              {t(locale, "browserConnector.network.validUntil")}
            </dt>
            <dd className="tw-m-0 tw-text-iron-100">
              {formatDate(locale, Number(network.expiresAtMs), DATE_TIME)}
            </dd>
          </div>
        )}
      </dl>
      {network.delegation?.highImpact === true &&
        network.operation === "DelegationSet" && (
          <p
            role="alert"
            className="tw-m-0 tw-rounded-lg tw-border tw-border-solid tw-border-amber-500 tw-p-3 tw-text-sm tw-text-amber-100"
          >
            {t(locale, "browserConnector.network.delegation.highImpact")}
          </p>
        )}
      {network.joining !== null && (
        <BrowserWalletJoinWallet
          locale={locale}
          joining={network.joining}
          confirmed={joinConfirmed}
          onConfirmedChange={onJoinConfirmedChange}
          checkboxId="browser-wallet-join-confirm"
        />
      )}
      {grant !== null && (
        <div className="tw-flex tw-min-w-0 tw-flex-col tw-gap-3 tw-rounded-lg tw-border tw-border-solid tw-border-amber-500 tw-p-3 tw-text-sm tw-text-amber-100">
          <p className="tw-m-0">
            {t(locale, "browserConnector.network.grant", {
              ops: grantOpNames(locale, grant.ops),
              date: formatDate(locale, Number(grant.expiresAtMs), DATE_TIME),
              budget: formatFake6529(locale, grant.feeBudget, true),
            })}
          </p>
          <p className="tw-m-0">
            {t(locale, "browserConnector.network.grantOff")}
          </p>
          <GrantKey locale={locale} value={network.summary["key"] ?? ""} />
        </div>
      )}
      <FeeCurrencyNotice
        locale={locale}
        state={network.maxFee === null ? "same" : feeCurrency}
        onRetry={onRetryFeeCurrency}
        settle={network.operation === "SettlementRequest"}
      />
      {network.recipient !== null && (
        <RecipientNotice
          locale={locale}
          state={recipient}
          onRetry={onRetryRecipient}
        />
      )}
      <BrowserWalletWavePolicy
        locale={locale}
        state={wavePolicy.state}
        changes={wavePolicy.changes}
        alertClassName={ALERT_BOX_CLASS}
        retry={<RetryButton locale={locale} onRetry={onRetryWavePolicy} />}
      />
      <WaitingChangeNotice
        locale={locale}
        state={waitingChange.state}
        change={waitingChange.change}
        onRetry={onRetryWaitingChange}
      />
      <BrowserWalletDecisionAdmin
        locale={locale}
        action={network.decisionAdmin?.action ?? null}
        state={decisionAdmin.state}
        check={decisionAdmin.check}
        alertClassName={ALERT_BOX_CLASS}
        retry={<RetryButton locale={locale} onRetry={onRetryDecisionAdmin} />}
      />
      <details className="tw-rounded-lg tw-bg-iron-900 tw-p-3">
        <summary className="tw-cursor-pointer tw-text-sm tw-font-semibold focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400">
          {t(locale, "browserConnector.wallet.details")}
        </summary>
        <dl className="tw-m-0 tw-mt-3 tw-flex tw-flex-col tw-gap-2 tw-text-sm">
          {details.map((detail) => (
            <div key={detail.label}>
              <dt className="tw-break-all tw-font-mono tw-text-iron-400">
                {detail.label}
              </dt>
              <dd className="tw-m-0 tw-break-all tw-font-mono tw-text-iron-100">
                {detail.value}
              </dd>
            </div>
          ))}
        </dl>
        {occurrenceNote !== null && (
          <p className="tw-m-0 tw-mt-3 tw-text-sm tw-text-iron-300">
            {occurrenceNote}
          </p>
        )}
      </details>
      <p className="tw-m-0 tw-text-sm tw-text-iron-300">
        {t(locale, safetyKey(network))}
      </p>
    </>
  );
}
