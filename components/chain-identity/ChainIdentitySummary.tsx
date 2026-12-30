"use client";

import Link from "next/link";
import GuidanceButton from "@/components/utils/tooltip/GuidanceButton";
import ButtonLink from "@/components/utils/button/ButtonLink";
import ProfileControlSection, {
  CONTROL_BUTTON_CLASS,
} from "./ProfileControlSection";
import type { ReactNode } from "react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t, tRich, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import {
  moneyRulesOf,
  type ChainMoneyRules,
} from "@/lib/chain-identity/feePayer";
import type { ChainIdentity } from "@/lib/chain-identity/gateway";
import { formatFake6529Money } from "./chainAmount";
import { ChainSection, shortHex } from "./chainIdentityUi";

/**
 * What the two balances are for, by the chain's fee rules. While identities
 * hold money each pays its own changes. After that, what is left on the
 * identity pays only when it covers the whole fee, otherwise the signing
 * wallet does; a wallet with no identity pays for creating one and for its
 * own delegations either way. Nothing is said while the rules are unknown.
 */
const BALANCE_HINTS: Record<
  ChainMoneyRules,
  { readonly identity: MessageKey | null; readonly wallet: MessageKey | null }
> = {
  identity: {
    identity: "chainIdentity.summary.identityBalanceHint",
    wallet: "chainIdentity.summary.walletBalanceHint",
  },
  wallets: {
    identity: "chainIdentity.summary.identityLeftoverHint",
    wallet: "chainIdentity.summary.walletPaysHint",
  },
  unknown: { identity: null, wallet: null },
};

function SummaryRow({
  label,
  value,
  hint,
}: {
  readonly label: string;
  readonly value: string;
  readonly hint?: string | undefined;
}) {
  return (
    <div className="tw-min-w-0">
      <dt className="tw-text-xs tw-font-semibold tw-uppercase tw-tracking-wide tw-text-iron-400">
        {label}
      </dt>
      <dd className="tw-m-0 tw-mt-1 tw-break-all tw-text-sm tw-text-iron-100">
        {value}
      </dd>
      {hint && (
        <dd className="tw-m-0 tw-mt-1 tw-text-xs tw-text-iron-400">{hint}</dd>
      )}
    </div>
  );
}

function BalanceRow({
  label,
  value,
  hint,
  walletTools,
}: {
  readonly label: string;
  readonly value: bigint | null | undefined;
  readonly hint: string | undefined;
  readonly walletTools: boolean;
}) {
  const locale = useBrowserLocale();
  const amount =
    value === null || value === undefined
      ? null
      : formatFake6529Money(locale, value);
  if (!walletTools) {
    return (
      <SummaryRow
        label={label}
        value={
          amount === null ? "—" : t(locale, "chainIdentity.amount", { amount })
        }
        hint={hint}
      />
    );
  }
  return (
    <div className="tw-grid tw-grid-cols-1 tw-gap-y-0.5 tw-border-0 tw-py-4 @xs/tools:tw-grid-cols-[minmax(0,1fr)_auto] @xs/tools:tw-gap-x-4 @lg/tools:tw-gap-x-8">
      <dt className="tw-text-sm tw-font-medium tw-text-iron-100">{label}</dt>
      <dd className="tw-m-0 tw-text-sm tw-tabular-nums tw-text-iron-500 [overflow-wrap:anywhere] @lg/tools:tw-row-span-2 @lg/tools:tw-self-center">
        {amount === null
          ? "—"
          : tRich(locale, "chainIdentity.amount", {
              amount: (
                <span
                  key="amount"
                  className={
                    value === 0n
                      ? undefined
                      : "tw-font-semibold tw-text-iron-100"
                  }
                >
                  {amount}
                </span>
              ),
            })}
      </dd>
      {hint && (
        <dd className="tw-m-0 tw-max-w-[72ch] tw-text-pretty tw-text-xxs tw-text-iron-400 @xs/tools:tw-col-span-2 @lg/tools:tw-col-span-1">
          {hint}
        </dd>
      )}
    </div>
  );
}

/**
 * The identity's handle and ID, what is left on it, and the connected
 * wallet's balance, each with what it pays for under the chain's fee rules.
 * A wallet with no identity shows its own balance only.
 */
export function ChainIdentityBalances({
  identity,
  balances,
  ruleVersion,
  showHandle = true,
  showId = true,
  heading,
  feeActions,
}: {
  readonly identity: ChainIdentity | null;
  readonly balances:
    | {
        readonly identity: bigint | null;
        readonly wallet: bigint | null;
      }
    | undefined;
  readonly ruleVersion: number | null;
  /** Off where the page shows the handle itself. */
  readonly showHandle?: boolean | undefined;
  /** Off on the identity page, which shows no identity ID. */
  readonly showId?: boolean | undefined;
  /** In place of "Identity", where the page names the section itself. */
  readonly heading?: string | undefined;
  readonly feeActions?: ReactNode;
}) {
  const locale = useBrowserLocale();
  const rules = moneyRulesOf(ruleVersion);
  const hints = BALANCE_HINTS[rules];
  const hint = (key: MessageKey | null) =>
    key === null ? undefined : t(locale, key);
  const walletTools = feeActions !== undefined && feeActions !== null;
  const rows = (
    <dl
      className={
        walletTools
          ? "tw-m-0 tw-divide-y tw-divide-solid tw-divide-white/[0.06] tw-border-0"
          : "tw-m-0 tw-grid tw-gap-4 sm:tw-grid-cols-2"
      }
    >
      {identity && (
        <>
          {showHandle && (
            <SummaryRow
              label={t(locale, "chainIdentity.summary.handle")}
              value={
                identity.handle ?? t(locale, "chainIdentity.summary.noHandle")
              }
            />
          )}
          {showId && (
            <SummaryRow
              label={t(locale, "chainIdentity.summary.id")}
              value={shortHex(identity.principalId)}
            />
          )}
          <BalanceRow
            walletTools={walletTools}
            label={t(locale, "chainIdentity.summary.identityBalance")}
            value={balances?.identity}
            hint={hint(hints.identity)}
          />
        </>
      )}
      <BalanceRow
        walletTools={walletTools}
        label={t(locale, "chainIdentity.summary.walletBalance")}
        value={balances?.wallet}
        hint={hint(
          // A wallet with no identity has no leftover to mention.
          !identity && rules !== "identity"
            ? "chainIdentity.summary.walletNoIdentityHint"
            : hints.wallet
        )}
      />
    </dl>
  );
  return (
    <ChainSection
      id="chain-identity-summary"
      heading={heading ?? t(locale, "chainIdentity.summary.heading")}
      walletTools={walletTools}
    >
      {walletTools ? (
        <div className="tw-mt-3 tw-divide-y tw-divide-solid tw-divide-white/[0.06] tw-rounded-xl tw-bg-iron-950 tw-px-4 tw-py-1 sm:tw-px-5">
          {rows}
          {feeActions}
        </div>
      ) : (
        rows
      )}
    </ChainSection>
  );
}

const DECIMAL = /^\d+$/;

interface RatingProps {
  readonly locale: SupportedLocale;
  readonly identity: ChainIdentity;
  readonly given: { readonly rep: bigint; readonly nic: bigint } | undefined;
}

/**
 * REP and NIC left to give: the identity's TDH (its `level.tdh`, the cap the
 * chain checks) less what it has given in each, both from the chain.
 */
function ratingSummary<T>(
  { locale, identity, given }: RatingProps,
  formatLeft: (amounts: { left: string; tdh: string }, full: boolean) => T
) {
  const raw = identity.level?.tdh;
  const tdh = raw !== undefined && DECIMAL.test(raw) ? BigInt(raw) : null;
  const shown = (value: bigint) => formatInteger(locale, Number(value));
  const left = (spent: bigint | undefined) => {
    if (tdh === null || spent === undefined) {
      return t(locale, "chainIdentity.rating.unknown");
    }
    const remaining = tdh > spent ? tdh - spent : 0n;
    return formatLeft(
      { left: shown(remaining), tdh: shown(tdh) },
      remaining === tdh
    );
  };
  return {
    heading: t(locale, "chainIdentity.rating.heading"),
    body:
      tdh === null
        ? t(locale, "chainIdentity.rating.bodyNoTdh")
        : t(locale, "chainIdentity.rating.body", { tdh: shown(tdh) }),
    rep: {
      label: t(locale, "chainIdentity.rating.rep"),
      value: left(given?.rep),
    },
    nic: {
      label: t(locale, "chainIdentity.rating.nic"),
      value: left(given?.nic),
    },
  };
}

export function ChainRatingSummary(props: RatingProps) {
  const { heading, body, rep, nic } = ratingSummary(props, (amounts) =>
    t(props.locale, "chainIdentity.rating.left", amounts)
  );
  return (
    <ChainSection id="chain-identity-rating" heading={heading} body={body}>
      <dl className="tw-m-0 tw-grid tw-gap-4 sm:tw-grid-cols-2">
        <SummaryRow {...rep} />
        <SummaryRow {...nic} />
      </dl>
    </ChainSection>
  );
}

function RatingItem({
  label,
  value,
}: {
  readonly label: string;
  readonly value: ReactNode;
}) {
  return (
    <div className="tw-flex tw-min-w-0 tw-flex-col tw-gap-0.5 @[40rem]/owner:tw-flex-row @[40rem]/owner:tw-flex-wrap @[40rem]/owner:tw-gap-x-1.5">
      <dt className="tw-font-normal tw-text-iron-400">{label}</dt>
      <dd className="tw-m-0 tw-flex tw-flex-wrap tw-gap-x-1 tw-text-iron-400">
        {value}
      </dd>
    </div>
  );
}

export function ChainRatingLine(props: RatingProps) {
  const { heading, body, rep, nic } = ratingSummary(
    props,
    ({ left, tdh }, full) => {
      const amount = (
        <span key="left" className="tw-font-medium tw-text-iron-50">
          {left}
        </span>
      );
      return full
        ? amount
        : tRich(props.locale, "chainIdentity.rating.left", {
            left: amount,
            tdh,
          });
    }
  );
  return (
    <section
      id="chain-identity-rating-heading"
      aria-label={heading}
      tabIndex={-1}
      className="tw-flex tw-min-w-0 tw-items-center focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400"
    >
      <dl
        id="chain-identity-rating"
        className="tw-m-0 tw-flex tw-min-w-0 tw-scroll-mt-24 tw-items-start tw-gap-x-8 tw-text-[13px] tw-proportional-nums tw-leading-5 [overflow-wrap:anywhere] @[40rem]/owner:tw-gap-x-6"
      >
        <RatingItem {...rep} />
        <RatingItem {...nic} />
      </dl>
      <GuidanceButton label={heading} inline>
        <div className="tw-max-h-[calc(100dvh-3rem)] tw-overflow-y-auto tw-font-normal tw-text-iron-300">
          <div aria-hidden="true" className="tw-font-semibold">
            {heading}
          </div>
          {body}
        </div>
      </GuidanceButton>
    </section>
  );
}

/** Delegations and the primary address: on the chain, managed in the Delegation Center. */
export function ChainDelegationsLink({
  profileControl = false,
}: {
  readonly profileControl?: boolean;
}) {
  const locale = useBrowserLocale();
  const id = "chain-identity-delegations";
  const heading = t(locale, "chainIdentity.delegations.heading");
  const body = t(locale, "chainIdentity.delegations.body");
  const label = t(locale, "chainIdentity.delegations.link");
  const href = "/safe-collecting";
  if (profileControl) {
    return (
      <ProfileControlSection id={id} heading={heading}>
        <div className="tw-flex tw-flex-1 tw-flex-col tw-items-start tw-rounded-xl tw-bg-iron-950 tw-px-4 tw-py-5 sm:tw-px-5">
          <p className="tw-mb-6 tw-mt-0 tw-max-w-[48ch] tw-text-pretty tw-text-sm tw-leading-6 tw-text-iron-300">
            {body}
          </p>
          <ButtonLink
            href={href}
            variant="secondary"
            size="md"
            className={`tw-mt-auto ${CONTROL_BUTTON_CLASS}`}
          >
            {label}
          </ButtonLink>
        </div>
      </ProfileControlSection>
    );
  }
  return (
    <ChainSection id={id} heading={heading} body={body}>
      <Link
        href={href}
        className="hover:tw-text-primary-200 tw-text-sm tw-font-semibold tw-text-primary-300"
      >
        {label}
      </Link>
    </ChainSection>
  );
}
