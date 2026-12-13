"use client";

import Link from "next/link";
import { useCallback, useState, type ReactNode } from "react";
import { parseUnits, type Hex } from "viem";
import { useConfig } from "wagmi";
import { useAuth } from "@/components/auth/Auth";
import ChainFollowedStatus from "@/components/chain-identity/ChainFollowedStatus";
import ChainIdentityFees from "@/components/chain-identity/ChainIdentityFees";
import { ChainIdentityBalances } from "@/components/chain-identity/ChainIdentitySummary";
import ChainIdentityWallets, {
  type PolicyGate,
} from "@/components/chain-identity/ChainIdentityWallets";
import ChainJoinRequests from "@/components/chain-identity/ChainJoinRequests";
import {
  mayStillGoIn,
  type ChainActionState,
} from "@/components/chain-identity/useChainAction";
import { useIdentityPageDecision } from "@/components/chain-identity/useIdentityPageHandle";
import UserPageIdentityStatementsConsolidatedAddresses from "@/components/user/identity/statements/consolidated-addresses/UserPageIdentityStatementsConsolidatedAddresses";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { isOwnIdentity } from "@/helpers/ProfileHelpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useHasHydrated } from "@/hooks/useHasHydrated";
import { formatDecimalString, formatInteger } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import "@/i18n/namespaces/chain-identity";
import { isSenior } from "@/lib/chain-identity/controlChanges";
import type { ChainIdentityControl } from "@/lib/chain-identity/gateway";
import type {
  ChainIdentityRead,
  IdentityControlRead,
  WalletRules,
} from "@/lib/identity-page/chainReads";
import type { WalletHoldings } from "@/lib/identity-page/walletHoldings";
import { formatMoney } from "@/lib/identity-page/formatMoney";
import { sumDecimals } from "@/lib/identity-page/sumDecimals";
import { useIdentityChainSummary } from "./IdentityHeaderChain";
import {
  ChainReadState,
  IDENTITY_CARD_CLASS,
  IdentitySection,
} from "./identityPageUi";
import { identityName } from "./identityName";
import {
  readsChain,
  useChainControlOf,
  useIdentityControl,
  useWalletHoldings,
  useWalletRules,
} from "./useIdentityChain";
import OwnChainScope from "./OwnChainScope";
import {
  OwnToolsReadState,
  ownReadState,
  type OwnToolsState,
  walletList,
  walletsToConnect,
} from "./OwnToolsLines";
import { useBringIntoView } from "./ownSections";
import { useOwnChainTools } from "./useOwnChainTools";
import WalletShortcuts from "./WalletShortcuts";

/** Where a wallet in no identity on the chain makes one: the create page. */
const CREATE_HREF = "/network/identity";
/**
 * Where a wallet in another identity on the chain makes that identity's
 * changes: /network/identity stays for it, as its redirect decides.
 */
const OTHER_IDENTITY_HREF = "/network/identity#chain-identity-wallets";
const LINK_CLASS =
  "desktop-hover:hover:tw-text-primary-200 tw-text-sm tw-font-semibold tw-text-primary-300 tw-no-underline";

/**
 * "8 NFTs on the 6529 chain, from 2 works · 120 GOLD · 4.5 POOL". A count
 * from part of the chain says "at least".
 */
function holdsLine(locale: SupportedLocale, holdings: WalletHoldings): string {
  const plural = (count: number) => (count === 1 ? "one" : "other");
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
  return (
    <dl
      className="tw-m-0 tw-grid tw-grid-cols-2 tw-gap-x-4 tw-gap-y-1.5 sm:tw-grid-cols-[auto_1fr]"
      data-wallet-chain={holdings.wallet}
    >
      <dt className="tw-text-[13px] tw-text-iron-400">
        {t(locale, "identityPage.wallets.balance")}
      </dt>
      <dd className="tw-m-0 tw-text-right tw-text-sm tw-font-medium tw-tabular-nums tw-text-iron-100 sm:tw-text-left">
        {formatMoney(locale, holdings.balance)}
      </dd>
      <dt className="tw-text-[13px] tw-text-iron-400">
        {t(locale, "identityPage.wallets.holds")}
      </dt>
      <dd className="tw-m-0 tw-text-right tw-text-sm tw-text-iron-200 sm:tw-text-left">
        {holdsLine(locale, holdings)}
      </dd>
      {hasWaiting ? (
        <dd className="tw-col-span-2 tw-m-0 tw-text-[13px] tw-text-primary-300">
          {t(locale, "identityPage.wallets.waiting", {
            amount: formatMoney(locale, holdings.waiting),
          })}
        </dd>
      ) : null}
    </dl>
  );
}

/** By the address of the wallet that runs the identity's validators. */
function RunsValidators({ count }: { readonly count: number }) {
  const locale = useBrowserLocale();
  return (
    <span
      className="tw-inline-flex tw-items-center tw-gap-1.5 tw-font-sans tw-text-xs tw-font-semibold tw-text-primary-300"
      data-runs-validators=""
    >
      {t(
        locale,
        count === 1
          ? "identityPage.wallets.runs.one"
          : "identityPage.wallets.runs.other",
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
    rules.contacts === 1
      ? "identityPage.wallets.recoveryContacts.one"
      : "identityPage.wallets.recoveryContacts.other",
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
      className="tw-rounded-md tw-border tw-border-solid tw-border-white/10 tw-bg-black/30 tw-px-3 tw-py-2.5"
      data-wallet-rules={rules.wallet}
    >
      <p className="tw-m-0 tw-text-sm tw-text-iron-100">
        {rules.dailyLimit === null
          ? t(locale, "identityPage.wallets.noRules")
          : t(locale, "identityPage.wallets.dailyLimit", {
              amount: formatMoney(locale, rules.dailyLimit),
            })}
      </p>
      <p className="tw-m-0 tw-mt-1 tw-text-sm tw-text-iron-300">
        {recoveryText(locale, rules)}
      </p>
      <p className="tw-m-0 tw-mt-2 tw-text-[13px] tw-text-iron-400">
        {t(locale, "identityPage.wallets.rulesInApp")}
      </p>
    </div>
  );
}

/** The policy read as Add a wallet and Leave take it. */
function policyGateOf(read: {
  readonly data?: IdentityControlRead | undefined;
  readonly isError: boolean;
}): PolicyGate {
  // A failed read counts as failed even while an earlier one stays on
  // screen: nothing is offered from a read that may be out of date.
  if (read.isError) return { status: "error" };
  if (read.data) {
    return {
      status: "read",
      inForce: read.data.rulesInForce,
      joinsAlone: read.data.joinsAlone,
      members: read.data.policyMembers,
      waitingNames: read.data.waitingNames,
    };
  }
  return { status: "reading" };
}

/**
 * Add a wallet and Leave this identity: /network/identity's own flows.
 * Signed in with one of the identity's wallets on the chain, they are
 * here. Otherwise a line says why not, and no link leads back here:
 * - while the reads for them come in, or after they failed: "Reading the
 *   6529 chain…", or the error with Try again;
 * - a wallet the chain has in no identity, though 6529.io lists it: the
 *   wallets to connect instead, and the requests for this wallet to join
 *   an identity; where the identity isn't on the chain yet, that this
 *   wallet can make a new identity there;
 * - a wallet in another identity on the chain: that it is, and a link to
 *   that identity's changes on /network/identity, which stays for it; the
 *   wallets to connect leave out this wallet and the other identity's;
 * - any other wallet: the wallets to connect instead.
 * While a join handed off from this tab can still go in, the requests
 * wait, as on /network/identity. Before the chain's changes are switched
 * on, none of this shows.
 */
function ManageWallets({
  chainOn,
  name,
  wallets,
  identity,
  managed,
  signedIn,
  joiner,
  signedInIdentity,
  readState,
  onRetry,
  held,
  listedElsewhere,
  rejoinWaitMs,
  onChanged,
  onIncluded,
}: {
  readonly chainOn: boolean;
  readonly name: string;
  readonly wallets: readonly string[];
  readonly identity: ChainIdentityRead | null;
  /** The wallet signed in, when the 6529 chain's wallet changes show. */
  readonly managed: Hex | null;
  /** The wallet signed in, once the chain's changes are switched on. */
  readonly signedIn: Hex | null;
  /** The wallet signed in, when the chain has it in no identity yet. */
  readonly joiner: Hex | null;
  /** The chain's identity for the wallet signed in, once read. */
  readonly signedInIdentity: {
    readonly principalId: Hex;
    readonly wallets: readonly string[];
  } | null;
  readonly readState: OwnToolsState;
  readonly onRetry: () => void;
  /** A join handed off from this tab can still go in. */
  readonly held: boolean;
  /** The wallets the "Each wallet" list shows, with their tags. */
  readonly listedElsewhere: readonly string[];
  /** The chain's wait before a wallet that left can join again; null: unknown. */
  readonly rejoinWaitMs: number | null;
  readonly onChanged: () => void;
  /** Hears a leave or a join once a block holds it: the tab shows where it stands. */
  readonly onIncluded: (txId: Hex, final: boolean) => void;
}) {
  const locale = useBrowserLocale();
  const config = useConfig();
  const hydrated = useHasHydrated();
  // Whether /network/identity stays for the wallet signed in: the decision
  // its redirect makes, so a link there never comes back here.
  const stays = useIdentityPageDecision() === null;
  // The policy, from the read the Control tab makes: whether this wallet
  // approves a new wallet alone.
  const policy = useIdentityControl(
    managed && identity ? identity.principalId : null
  );
  if (!hydrated || !chainOn) {
    return null;
  }
  // The chain's identity for the wallet signed in must be the one this
  // page shows: reads at two heights can still differ on it.
  if (
    managed &&
    identity &&
    signedInIdentity?.principalId.toLowerCase() ===
      identity.principalId.toLowerCase()
  ) {
    // Its own titled card: the wallets by short address with Leave, and
    // Add a wallet; each wallet's details stay on its row above.
    return (
      <ChainIdentityWallets
        wallet={managed}
        config={config}
        identity={identity}
        rejoinWaitMs={rejoinWaitMs}
        onChanged={onChanged}
        onIncluded={onIncluded}
        policyRead={policyGateOf(policy)}
        compact={{
          heading: t(locale, "identityPage.wallets.manageHeading"),
          listedElsewhere,
        }}
      />
    );
  }
  if (readState !== null) {
    return (
      <div className={IDENTITY_CARD_CLASS}>
        <OwnToolsReadState state={readState} onRetry={onRetry} />
      </div>
    );
  }
  // The identity isn't on the chain yet, and neither is this wallet.
  const notOnChain = identity === null && joiner !== null;
  const otherIdentity =
    joiner === null &&
    signedInIdentity !== null &&
    signedInIdentity.principalId.toLowerCase() !==
      identity?.principalId.toLowerCase();
  // Never this wallet, nor one the chain has in its other identity: reads
  // at two heights can both list a wallet that moved between them.
  const toConnect = walletsToConnect(wallets, [
    ...(signedIn ? [signedIn] : []),
    ...(otherIdentity ? signedInIdentity.wallets : []),
  ]);
  // After "This wallet is in another identity on the 6529 chain.", the
  // line doesn't name the chain a second time.
  const switchTo =
    toConnect.length > 0
      ? t(
          locale,
          otherIdentity
            ? "identityPage.wallets.otherIdentitySwitchTo"
            : "identityPage.wallets.switchTo",
          { name, wallets: walletList(toConnect) }
        )
      : "";
  let line = switchTo;
  let link: { readonly href: string; readonly label: string } | null = null;
  if (notOnChain) {
    line = t(locale, "identityPage.wallets.notOnChain", { name });
    link = {
      href: CREATE_HREF,
      label: t(locale, "identityPage.wallets.createLink"),
    };
  } else if (otherIdentity) {
    line = [t(locale, "identityPage.wallets.otherIdentity", { name }), switchTo]
      .filter(Boolean)
      .join(" ");
    link = {
      href: OTHER_IDENTITY_HREF,
      label: t(locale, "identityPage.wallets.otherIdentityLink"),
    };
  }
  return (
    <>
      {line ? (
        <div
          className={`${IDENTITY_CARD_CLASS} tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-3`}
          data-manage-wallets-line=""
        >
          <p className="tw-m-0 tw-text-sm tw-text-iron-300">{line}</p>
          {link && stays ? (
            <Link href={link.href} className={LINK_CLASS}>
              {link.label}
            </Link>
          ) : null}
        </div>
      ) : null}
      {joiner && held ? (
        <p className="tw-m-0 tw-text-sm tw-text-iron-300" data-join-held="">
          {t(locale, "chainIdentity.action.createJoinAfterFinal")}
        </p>
      ) : null}
      {joiner && !held ? (
        <ChainJoinRequests
          wallet={joiner}
          config={config}
          rejoinWaitMs={rejoinWaitMs}
          onChanged={onChanged}
          onIncluded={onIncluded}
        />
      ) : null}
    </>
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
      {wallet === input.runner ? (
        <RunsValidators count={input.validatorCount} />
      ) : null}
      {tags.map((tag) => (
        <span
          key={tag}
          className="tw-whitespace-nowrap tw-font-sans tw-text-xs tw-text-iron-400"
          data-wallet-tag=""
        >
          {tag}
        </span>
      ))}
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
  const name = identityName(profile);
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
  const config = useConfig();
  // Your own identity's changes, as /network/identity made them.
  const own = useOwnChainTools(profile);
  const managed = own.wallet;
  const ops = own.data.ops.data;
  const rejoinWaitMs =
    typeof ops?.rejoinWaitMs === "number" ? ops.rejoinWaitMs : null;
  const refreshOwn = own.data.refresh;
  // Reads every chain read again, the wallets' rows and balances included.
  const ownChanged = useCallback(() => {
    void refreshOwn();
  }, [refreshOwn]);
  // A leave or a join a block took: where it stands shows here until
  // final, after its own section goes with the wallet.
  const [included, setIncluded] = useState<{
    readonly txId: Hex;
    readonly final: boolean;
  } | null>(null);
  // While that change can still go in, the requests to join aren't
  // offered: they come back once it is final, refused at final, or its
  // time passed.
  const [includedState, setIncludedState] = useState<ChainActionState | null>(
    null
  );
  const handOff = useCallback(
    (txId: Hex, final: boolean) => {
      setIncluded({ txId, final });
      setIncludedState({ kind: "done", final });
    },
    [setIncludedState]
  );
  const held =
    included !== null && includedState !== null && mayStillGoIn(includedState);
  const fundsShown =
    managed !== null && own.identity !== null && ops !== undefined;
  // The signed-in wallet's balance, from the one read its row shows, so the
  // card, the fee and the row agree; null until that read is in.
  const managedRow = managed ? byWallet.get(managed.toLowerCase()) : undefined;
  const walletBalance = managedRow ? parseUnits(managedRow.balance, 18) : null;
  const balances = own.data.balances.data;
  // The balances and fees wait for the fee rules' read (ops) too; the
  // identity's own reads say where they stand under "Add or remove wallets".
  const fundsState: OwnToolsState =
    managed !== null && own.identity !== null
      ? ownReadState(own.data.ops)
      : null;
  useBringIntoView(fundsShown, [
    "chain-identity-summary",
    "chain-identity-fees",
    "chain-identity-wallets",
  ]);
  const control = useChainControlOf(
    managed && summary.chainIdentity ? summary.chainIdentity.principalId : null
  );
  // The wallets the "Each wallet" list shows: 6529.io's for the identity.
  const listed = (profile.wallets ?? []).map((item) =>
    item.wallet.toLowerCase()
  );

  const chainState = holdingsState(summary.ready, holdings);

  return (
    <div className="tw-space-y-6" data-identity-tab="wallets">
      <IdentitySection
        id="identity-wallets"
        heading={t(locale, "identityPage.wallets.heading")}
      >
        <div className={`${IDENTITY_CARD_CLASS} tw-space-y-4`}>
          <div className="tw-flex tw-flex-wrap tw-items-end tw-justify-between tw-gap-4">
            <div>
              <p className="tw-m-0 tw-text-[13px] tw-text-iron-400">
                {t(locale, "identityPage.wallets.total")}
              </p>
              <p
                className="tw-m-0 tw-mt-1 tw-text-2xl tw-font-semibold tw-tabular-nums tw-text-iron-50"
                data-wallets-total=""
              >
                {total === null
                  ? "—"
                  : t(locale, "identityPage.wallets.amount", {
                      amount: formatMoney(locale, total),
                    })}
              </p>
            </div>
            {isOwn ? <WalletShortcuts /> : null}
          </div>
          {chainState}
        </div>
        <div className={IDENTITY_CARD_CLASS}>
          <UserPageIdentityStatementsConsolidatedAddresses
            profile={profile}
            heading={t(locale, "identityPage.wallets.each")}
            // How many wallets it lists. 6529.io's consolidation limit
            // doesn't apply to an identity on the 6529 chain.
            countLabel={t(
              locale,
              listed.length === 1
                ? "identityPage.wallets.count.one"
                : "identityPage.wallets.count.other",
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
        </div>
        {fundsShown ? (
          <OwnChainScope ruleVersion={own.data.ruleVersion}>
            <ChainIdentityBalances
              identity={own.identity}
              balances={
                balances
                  ? { identity: balances.identity, wallet: walletBalance }
                  : undefined
              }
              ruleVersion={own.data.ruleVersion}
              showHandle={false}
              showId={false}
              heading={t(locale, "identityPage.wallets.feeBalances")}
            />
            <ChainIdentityFees
              wallet={managed}
              config={config}
              principalId={own.identity.principalId}
              currencyAsset={ops.currencyAsset}
              walletBalance={walletBalance}
              identityBalance={balances?.identity ?? null}
              ruleVersion={own.data.ruleVersion}
              onChanged={ownChanged}
            />
          </OwnChainScope>
        ) : (
          <OwnToolsReadState state={fundsState} onRetry={own.retry} />
        )}
        {included ? (
          <div id="chain-identity-included">
            <ChainFollowedStatus
              key={included.txId}
              txId={included.txId}
              final={included.final}
              onMove={ownChanged}
              onState={setIncludedState}
            />
          </div>
        ) : null}
        {isOwn ? (
          <OwnChainScope ruleVersion={own.data.ruleVersion}>
            <ManageWallets
              chainOn={own.chainOn}
              name={name}
              wallets={summary.wallets}
              identity={summary.chainIdentity}
              managed={managed}
              signedIn={own.signedIn}
              joiner={own.joiner}
              signedInIdentity={own.data.identity.data ?? null}
              readState={own.readState}
              onRetry={own.retry}
              held={held}
              listedElsewhere={listed}
              rejoinWaitMs={rejoinWaitMs}
              onChanged={() => {
                void summary.identity.refetch();
                ownChanged();
              }}
              onIncluded={handOff}
            />
          </OwnChainScope>
        ) : null}
      </IdentitySection>
    </div>
  );
}
