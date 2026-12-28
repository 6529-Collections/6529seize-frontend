"use client";

import { selectCountKey } from "@/i18n/count-key";
import type { ReactNode } from "react";
import type { Hex } from "viem";
import { useAuth } from "@/components/auth/Auth";
import UserPageIdentityStatementsConsolidatedAddresses from "@/components/user/identity/statements/consolidated-addresses/UserPageIdentityStatementsConsolidatedAddresses";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { isOwnIdentity } from "@/helpers/ProfileHelpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import {
  formatDecimalString,
  formatInteger,
  selectPluralCategory,
} from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import "@/i18n/namespaces/chain-identity";
import { isSenior } from "@/lib/chain-identity/controlChanges";
import type { ChainIdentityControl } from "@/lib/chain-identity/gateway";
import type { WalletRules } from "@/lib/identity-page/chainReads";
import type { WalletHoldings } from "@/lib/identity-page/walletHoldings";
import { formatMoney } from "@/lib/identity-page/formatMoney";
import { sumDecimals } from "@/lib/identity-page/sumDecimals";
import { useIdentityChainSummary } from "./IdentityHeaderChain";
import { ChainReadState } from "./identityPageUi";
import {
  readsChain,
  useChainControlOf,
  useWalletHoldings,
  useWalletRules,
} from "./useIdentityChain";
import { OwnWalletTools } from "./OwnTabToolsLazy";
import { useManagedWallet } from "./useManagedWallet";
import WalletTag from "@/components/user/identity/statements/consolidated-addresses/WalletTag";
import WalletShortcuts from "./WalletShortcuts";

const TOTAL_AMOUNT_CLASS =
  "tw-text-2xl tw-font-semibold tw-leading-none tw-tracking-tight tw-text-iron-100";

/**
 * "8 NFTs on the 6529 chain, from 2 works · 120 GOLD · 4.5 POOL". A count
 * from part of the chain says "at least".
 */
function holdsLine(locale: SupportedLocale, holdings: WalletHoldings): string {
  const plural = (count: number) =>
    selectPluralCategory(locale, count) === "one" ? "one" : "other";
  const part = holdings.partial ? "AtLeast" : "";
  const nftsKey =
    `identityPage.wallets.nfts${part}.${plural(holdings.pieces)}` as const;
  const worksKey =
    `identityPage.wallets.fromWorks${part}.${plural(holdings.works)}` as const;
  const none = holdings.partial
    ? "identityPage.wallets.piecesNoneInPart"
    : "identityPage.wallets.piecesNone";
  const nfts =
    holdings.pieces > 0
      ? [
          t(locale, nftsKey, {
            count: formatInteger(locale, holdings.pieces),
          }),
          t(locale, worksKey, {
            count: formatInteger(locale, holdings.works),
          }),
        ].join(", ")
      : t(locale, none);
  return [
    nfts,
    ...holdings.assets.map(
      (asset) => `${formatDecimalString(locale, asset.amount)} ${asset.symbol}`
    ),
  ].join(" · ");
}

function WalletChainDetails({
  holdings,
}: {
  readonly holdings: WalletHoldings | undefined;
}) {
  const locale = useBrowserLocale();
  if (!holdings) {
    return null;
  }
  const hasWaiting = holdings.waiting !== "0";
  const hasHoldings = holdings.pieces > 0 || holdings.assets.length > 0;
  return (
    <dl
      className="tw-m-0 tw-min-w-0 tw-space-y-1 tw-text-left tw-text-xs tw-font-normal [overflow-wrap:anywhere] @xl/wallet:tw-text-right"
      data-wallet-chain={holdings.wallet}
    >
      <div className="tw-flex tw-flex-wrap tw-items-baseline tw-gap-x-1 tw-text-sm @xl/wallet:tw-justify-end">
        <dt className="tw-order-last tw-text-iron-500">
          {t(locale, "identityPage.wallets.balance")}
        </dt>
        <dd
          className={`tw-m-0 tw-tabular-nums ${
            holdings.balance === "0"
              ? "tw-text-iron-500"
              : "tw-font-semibold tw-text-iron-100"
          }`}
        >
          {formatMoney(locale, holdings.balance)}
        </dd>
      </div>
      <div>
        <dt className="tw-inline tw-text-iron-500">
          {t(locale, "identityPage.wallets.holds")}
        </dt>{" "}
        <dd
          className={`tw-m-0 tw-inline ${hasHoldings ? "tw-text-iron-300" : "tw-text-iron-400"}`}
        >
          {holdsLine(locale, holdings)}
        </dd>
        {hasWaiting ? (
          <dd className="tw-m-0 tw-mt-1 tw-tabular-nums tw-text-iron-300">
            {t(locale, "identityPage.wallets.waiting", {
              amount: formatMoney(locale, holdings.waiting),
            })}
          </dd>
        ) : null}
      </div>
    </dl>
  );
}

/** By the address of the wallet that runs the identity's validators. */
function RunsValidators({ count }: { readonly count: number }) {
  const locale = useBrowserLocale();
  return (
    <span data-runs-validators="">
      {t(
        locale,
        selectCountKey(locale, count, {
          one: "identityPage.wallets.runs.one",
          other: "identityPage.wallets.runs.other",
          few: "identityPage.wallets.runs.few",
        }),
        { count: formatInteger(locale, count) }
      )}
    </span>
  );
}

function recoveryText(locale: SupportedLocale, rules: WalletRules): string {
  if (!rules.recovery) {
    return t(locale, "identityPage.wallets.noRecovery");
  }
  if (rules.contacts === 0) {
    return t(locale, "identityPage.wallets.recoveryNoContact");
  }
  return t(
    locale,
    selectCountKey(locale, rules.contacts, {
      one: "identityPage.wallets.recoveryContacts.one",
      other: "identityPage.wallets.recoveryContacts.other",
      few: "identityPage.wallets.recoveryContacts.few",
    }),
    { count: formatInteger(locale, rules.contacts) }
  );
}

/**
 * Your own wallet's daily limit and recovery, read-only: 6529.io shows
 * them; the validator app changes them.
 */
function WalletRulesDetails({
  rules,
}: {
  readonly rules: WalletRules | undefined;
}) {
  const locale = useBrowserLocale();
  if (!rules) {
    return null;
  }
  return (
    <div
      className="tw-min-h-11 tw-w-full tw-space-y-1 tw-rounded-lg tw-border tw-border-solid tw-border-white/[0.06] tw-bg-[#0e0e11] tw-py-2 tw-pl-3 tw-pr-11 tw-text-xs tw-text-iron-400 lg:tw-min-h-10"
      data-wallet-rules={rules.wallet}
    >
      <p className="tw-m-0 tw-text-sm tw-font-medium tw-tabular-nums tw-text-iron-100">
        {rules.dailyLimit === null
          ? t(locale, "identityPage.wallets.noRules")
          : t(locale, "identityPage.wallets.dailyLimit", {
              amount: formatMoney(locale, rules.dailyLimit),
            })}
      </p>
      <p className="tw-m-0 tw-text-iron-300">{recoveryText(locale, rules)}</p>
      <p className="tw-m-0">{t(locale, "identityPage.wallets.rulesInApp")}</p>
    </div>
  );
}

/**
 * What an "Each wallet" row's head says beside its address: that it runs
 * the identity's validators, and, where the wallet changes show, "This
 * wallet" and "Long-standing" as the wallet changes would tag it.
 */
function walletBadge(
  locale: SupportedLocale,
  wallet: string,
  input: {
    readonly runner: string | null;
    readonly validatorCount: number;
    readonly managed: Hex | null;
    readonly control: ChainIdentityControl | null;
  }
): ReactNode {
  const tags: string[] = [];
  if (wallet === input.managed?.toLowerCase()) {
    tags.push(t(locale, "chainIdentity.wallets.current"));
  }
  if (
    input.managed &&
    input.control?.decides &&
    isSenior(input.control, wallet as Hex)
  ) {
    tags.push(t(locale, "chainIdentity.wallets.longStanding"));
  }
  if (wallet !== input.runner && tags.length === 0) {
    return null;
  }
  return (
    <>
      {tags.map((tag) => (
        <WalletTag key={tag}>
          <span data-wallet-tag="">{tag}</span>
        </WalletTag>
      ))}
      {wallet === input.runner && (
        <WalletTag>
          <RunsValidators count={input.validatorCount} />
        </WalletTag>
      )}
    </>
  );
}

/** What the total says while the holdings aren't read: why, or reading. */
function holdingsState(
  ready: boolean,
  holdings: Pick<
    ReturnType<typeof useWalletHoldings>,
    "isError" | "isPending" | "refetch"
  >
): ReactNode {
  if (!readsChain()) {
    return <ChainReadState state="no-gateway" />;
  }
  if (!ready || (!holdings.isError && holdings.isPending)) {
    return <ChainReadState state="reading" />;
  }
  if (holdings.isError) {
    return (
      <ChainReadState state="error" onRetry={() => void holdings.refetch()} />
    );
  }
  return null;
}

/**
 * The Wallets tab: the total on the 6529 chain, each wallet's $fake6529
 * and what it holds there, Primary, and the wallet card (Etherscan,
 * OpenSea, ENS, Wallet Checker, Safe Collecting). On your own identity,
 * the shortcuts into the Transactions page, adding or removing wallets,
 * and each wallet's daily limit and recovery when its card opens.
 */
export default function UserPageWallets({
  profile,
}: {
  readonly profile: ApiIdentity;
}) {
  const locale = useBrowserLocale();
  const { connectedProfile } = useAuth();
  const isOwn = isOwnIdentity(connectedProfile, profile);
  const summary = useIdentityChainSummary(profile);
  const holdings = useWalletHoldings(summary.wallets);
  // Like the summary, the holdings show once the page has hydrated.
  const rows = summary.ready ? holdings.data : undefined;
  const byWallet = new Map(
    (rows ?? []).map((row) => [row.wallet.toLowerCase(), row])
  );
  const total = rows ? sumDecimals(rows.map((row) => row.balance)) : null;
  const rules = useWalletRules(summary.wallets, isOwn && summary.ready);
  const rulesByWallet = new Map(
    (rules.data ?? []).map((row) => [row.wallet.toLowerCase(), row])
  );
  const runner =
    summary.runsValidator && summary.standsFor
      ? summary.standsFor.toLowerCase()
      : null;
  const { wallet: managed } = useManagedWallet(isOwn, summary);
  const control = useChainControlOf(
    managed && summary.chainIdentity ? summary.chainIdentity.principalId : null
  );
  // The wallets the "Each wallet" list shows: 6529.io's for the identity.
  const listed = (profile.wallets ?? []).map((item) =>
    item.wallet.toLowerCase()
  );

  const chainState = holdingsState(summary.ready, holdings);

  return (
    <section
      aria-labelledby="identity-wallets-heading"
      className="tw-space-y-3"
      data-identity-tab="wallets"
    >
      <UserPageIdentityStatementsConsolidatedAddresses
        profile={profile}
        header={{
          title: (
            <h2
              id="identity-wallets-heading"
              className="tw-m-0 tw-text-lg tw-font-semibold tw-leading-7 tw-tracking-tight tw-text-iron-100"
            >
              {t(locale, "identityPage.wallets.heading")}
            </h2>
          ),
          total: (
            <div className="tw-space-y-4 tw-rounded-xl tw-bg-iron-950 tw-p-4 sm:tw-p-5">
              <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-4">
                <div className="tw-min-w-0 tw-text-sm tw-text-iron-400">
                  <p className="tw-m-0 tw-font-medium">
                    {t(locale, "identityPage.wallets.total")}
                  </p>
                  <p
                    className="tw-m-0 tw-mt-2 tw-tabular-nums tw-text-iron-300 [overflow-wrap:anywhere]"
                    data-wallets-total=""
                  >
                    {total === null ? (
                      <span className={TOTAL_AMOUNT_CLASS}>—</span>
                    ) : (
                      tRich(locale, "identityPage.wallets.amount", {
                        amount: (
                          <span key="amount" className={TOTAL_AMOUNT_CLASS}>
                            {formatMoney(locale, total)}
                          </span>
                        ),
                      })
                    )}
                  </p>
                </div>
                {isOwn ? <WalletShortcuts /> : null}
              </div>
              {chainState}
            </div>
          ),
        }}
        heading={t(locale, "identityPage.wallets.each")}
        // How many wallets it lists. 6529.io's consolidation limit
        // doesn't apply to an identity on the 6529 chain.
        countLabel={t(
          locale,
          selectCountKey(locale, listed.length, {
            one: "identityPage.wallets.count.one",
            other: "identityPage.wallets.count.other",
            few: "identityPage.wallets.count.few",
          }),
          { count: formatInteger(locale, listed.length) }
        )}
        walletDetails={(wallet) => {
          // No holdings read for it: no details, not an empty strip.
          const row = byWallet.get(wallet);
          return row ? <WalletChainDetails holdings={row} /> : null;
        }}
        walletBadge={(wallet) =>
          walletBadge(locale, wallet, {
            runner,
            validatorCount: summary.validatorCount,
            managed,
            control: control.data ?? null,
          })
        }
        walletOpenDetails={
          isOwn
            ? (wallet) => (
                <WalletRulesDetails rules={rulesByWallet.get(wallet)} />
              )
            : undefined
        }
      />
      {isOwn && summary.ready ? (
        <OwnWalletTools profile={profile} byWallet={byWallet} listed={listed} />
      ) : null}
    </section>
  );
}
