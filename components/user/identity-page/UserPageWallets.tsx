"use client";

import Link from "next/link";
import type { Hex } from "viem";
import { useAccount, useConfig } from "wagmi";
import { useAuth } from "@/components/auth/Auth";
import ChainIdentityWallets from "@/components/chain-identity/ChainIdentityWallets";
import { useChainIdentityActive } from "@/hooks/useIdentityMovePhase";
import { isChainIdentityEnabled } from "@/lib/chain-identity/config";
import type { ChainIdentityRead } from "@/lib/identity-page/chainReads";
import UserPageIdentityStatementsConsolidatedAddresses from "@/components/user/identity/statements/consolidated-addresses/UserPageIdentityStatementsConsolidatedAddresses";
import ValidatorMark from "@/components/user/validator/ValidatorMark";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { isOwnIdentity } from "@/helpers/ProfileHelpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatDecimalString, formatInteger } from "@/i18n/format";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import type { WalletHoldings } from "@/lib/identity-page/chainReads";
import { isTransactionsPageOn } from "@/lib/identity-page/switches";
import { useIdentityChainSummary } from "./IdentityHeaderChain";
import {
  ChainReadState,
  IDENTITY_CARD_CLASS,
  IdentitySection,
} from "./identityPageUi";
import { identityName } from "./identityName";
import { readsChain, useWalletHoldings } from "./useIdentityChain";

/** Sums decimal strings exactly, in 10^-18 units. */
export function sumDecimals(values: readonly string[]): string {
  const SCALE = 18;
  const total = values.reduce((sum, value) => {
    const [whole = "0", fraction = ""] = value.split(".");
    const units = `${whole}${fraction.padEnd(SCALE, "0").slice(0, SCALE)}`;
    return /^\d+$/.test(units) ? sum + BigInt(units) : sum;
  }, 0n);
  const text = total.toString().padStart(SCALE + 1, "0");
  const whole = text.slice(0, -SCALE).replace(/^0+(?=\d)/, "");
  const fraction = text.slice(-SCALE).replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole;
}

const SHORTCUT_CLASS =
  "tw-inline-flex tw-min-h-10 tw-items-center tw-justify-center tw-rounded-lg tw-border tw-border-solid tw-px-4 tw-text-sm tw-font-semibold tw-no-underline tw-transition-colors";

/** Send, Claim and "Ask for $fake6529": shortcuts into the Transactions page. */
export function WalletShortcuts() {
  const locale = useBrowserLocale();
  if (!isTransactionsPageOn()) {
    return null;
  }
  return (
    <nav
      aria-label={t(locale, "identityPage.wallets.shortcutsLabel")}
      className="tw-flex tw-flex-wrap tw-gap-2"
      data-wallet-shortcuts=""
    >
      <Link
        href="/transactions/send"
        className={`${SHORTCUT_CLASS} tw-border-white tw-bg-white tw-text-black desktop-hover:hover:tw-bg-iron-200`}
      >
        {t(locale, "identityPage.wallets.send")}
      </Link>
      <Link
        href="/transactions/claim"
        className={`${SHORTCUT_CLASS} tw-border-iron-700 tw-bg-iron-900 tw-text-iron-100 desktop-hover:hover:tw-bg-iron-800`}
      >
        {t(locale, "identityPage.wallets.claim")}
      </Link>
      <Link
        href="/transactions/ask"
        className={`${SHORTCUT_CLASS} tw-border-iron-700 tw-bg-iron-900 tw-text-iron-100 desktop-hover:hover:tw-bg-iron-800`}
      >
        {t(locale, "identityPage.wallets.ask")}
      </Link>
    </nav>
  );
}

function WalletChainDetails({
  holdings,
  standsFor,
}: {
  readonly holdings: WalletHoldings | undefined;
  readonly standsFor: boolean;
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
        {formatDecimalString(locale, holdings.balance)}
        {standsFor ? (
          <span className="tw-ml-2 tw-inline-flex tw-align-middle">
            <ValidatorMark size="md" />
          </span>
        ) : null}
      </dd>
      <dt className="tw-text-[13px] tw-text-iron-400">
        {t(locale, "identityPage.wallets.holds")}
      </dt>
      <dd className="tw-m-0 tw-text-right tw-text-sm tw-text-iron-200 sm:tw-text-left">
        {[
          holdings.pieces > 0
            ? t(locale, "identityPage.wallets.pieces", {
                pieces: formatInteger(locale, holdings.pieces),
                works: formatInteger(locale, holdings.works),
              })
            : t(locale, "identityPage.wallets.piecesNone"),
          ...holdings.assets.map(
            (asset) =>
              `${formatDecimalString(locale, asset.amount)} ${asset.symbol}`
          ),
        ].join(" · ")}
      </dd>
      {hasWaiting ? (
        <dd className="tw-col-span-2 tw-m-0 tw-text-[13px] tw-text-primary-300">
          {t(locale, "identityPage.wallets.waiting", {
            amount: formatDecimalString(locale, holdings.waiting),
          })}
        </dd>
      ) : null}
    </dl>
  );
}

/**
 * Add a wallet and Leave this identity: /network/identity's own flows, here
 * when one of the identity's wallets is connected, else a way there.
 */
function ManageWallets({
  name,
  identity,
  onChanged,
}: {
  readonly name: string;
  readonly identity: ChainIdentityRead | null;
  readonly onChanged: () => void;
}) {
  const locale = useBrowserLocale();
  const config = useConfig();
  const { address } = useAccount();
  const active = useChainIdentityActive();
  const connected = address?.toLowerCase() ?? null;
  const inIdentity =
    !!connected &&
    !!identity?.wallets.some((wallet) => wallet.toLowerCase() === connected);
  if (isChainIdentityEnabled() && active && inIdentity && identity && address) {
    return (
      <ChainIdentityWallets
        wallet={address as Hex}
        config={config}
        identity={identity}
        rejoinWaitMs={null}
        onChanged={onChanged}
      />
    );
  }
  return (
    <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-3">
      <p className="tw-m-0 tw-text-sm tw-text-iron-300">
        {address
          ? t(locale, "identityPage.wallets.manageHeading")
          : t(locale, "identityPage.wallets.manageConnect", { name })}
      </p>
      <Link
        href="/network/identity#chain-identity-wallets"
        className="desktop-hover:hover:tw-text-primary-200 tw-text-sm tw-font-semibold tw-text-primary-300 tw-no-underline"
      >
        {t(locale, "identityPage.wallets.manageLink")}
      </Link>
    </div>
  );
}

/**
 * The Wallets tab: the total on the 6529 chain, each wallet's $fake6529
 * and what it holds there, Primary, and the wallet card (Etherscan,
 * OpenSea, ENS, Wallet Checker, Safe Collecting). On your own identity,
 * the shortcuts into the Transactions page and adding or removing wallets.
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
  const byWallet = new Map(
    (holdings.data ?? []).map((row) => [row.wallet.toLowerCase(), row])
  );
  const total = holdings.data
    ? sumDecimals(holdings.data.map((row) => row.balance))
    : null;

  let chainState = null;
  if (!readsChain()) {
    chainState = <ChainReadState state="no-gateway" />;
  } else if (holdings.isError) {
    chainState = (
      <ChainReadState state="error" onRetry={() => void holdings.refetch()} />
    );
  } else if (holdings.isPending) {
    chainState = <ChainReadState state="reading" />;
  }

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
                      amount: formatDecimalString(locale, total),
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
            walletDetails={(wallet) => (
              <WalletChainDetails
                holdings={byWallet.get(wallet)}
                standsFor={
                  summary.runsValidator &&
                  summary.standsFor?.toLowerCase() === wallet
                }
              />
            )}
          />
        </div>
        {isOwn ? (
          <div className={IDENTITY_CARD_CLASS}>
            <ManageWallets
              name={name}
              identity={summary.chainIdentity}
              onChanged={() => {
                void summary.identity.refetch();
                void holdings.refetch();
              }}
            />
          </div>
        ) : null}
      </IdentitySection>
    </div>
  );
}
