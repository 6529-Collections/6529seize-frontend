"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { parseUnits, type Hex } from "viem";
import { useConfig } from "wagmi";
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
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useHasHydrated } from "@/hooks/useHasHydrated";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import "@/i18n/namespaces/chain-identity";
import type {
  ChainIdentityRead,
  IdentityControlRead,
} from "@/lib/identity-page/chainReads";
import type { WalletHoldings } from "@/lib/identity-page/walletHoldings";
import { IDENTITY_CARD_CLASS } from "./identityPageUi";
import { identityName } from "./identityName";
import { useIdentityControl } from "./useIdentityChain";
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

/** Where a wallet in no identity on the chain makes one: the create page. */
const CREATE_HREF = "/network/identity";
/**
 * Where a wallet in another identity on the chain makes that identity's
 * changes: /network/identity stays for it, as its redirect decides.
 */
const OTHER_IDENTITY_HREF = "/network/identity#chain-identity-wallets";
const LINK_CLASS =
  "desktop-hover:hover:tw-text-primary-200 tw-text-sm tw-font-semibold tw-text-primary-300 tw-no-underline";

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

interface ManageWalletsProps {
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
}

function WalletInstructions({
  identity,
  joiner,
  signedIn,
  signedInIdentity,
  wallets,
  name,
  stays,
}: Pick<
  ManageWalletsProps,
  "identity" | "joiner" | "signedIn" | "signedInIdentity" | "wallets" | "name"
> & { readonly stays: boolean }) {
  const locale = useBrowserLocale();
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
  const switchToKey = otherIdentity
    ? "identityPage.wallets.otherIdentitySwitchTo"
    : "identityPage.wallets.switchTo";
  const switchTo =
    toConnect.length > 0
      ? t(locale, switchToKey, { name, wallets: walletList(locale, toConnect) })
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
    line = switchTo || t(locale, "identityPage.wallets.otherIdentity");
    link = {
      href: OTHER_IDENTITY_HREF,
      label: t(locale, "identityPage.wallets.otherIdentityLink"),
    };
  }
  if (!line) return null;
  return (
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
  );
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
}: ManageWalletsProps) {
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
  return (
    <>
      <WalletInstructions
        identity={identity}
        joiner={joiner}
        signedIn={signedIn}
        signedInIdentity={signedInIdentity}
        wallets={wallets}
        name={name}
        stays={stays}
      />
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

export default function OwnWalletTools({
  profile,
  byWallet,
  listed,
}: {
  readonly profile: ApiIdentity;
  readonly byWallet: ReadonlyMap<string, WalletHoldings>;
  readonly listed: readonly string[];
}) {
  const locale = useBrowserLocale();
  const name = identityName(profile);
  const config = useConfig();
  // Your own identity's changes, as /network/identity made them.
  const own = useOwnChainTools(profile);
  const { wallet: managed, summary } = own;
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
  return (
    <>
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
            feeActions={
              <ChainIdentityFees
                walletTools
                wallet={managed}
                config={config}
                principalId={own.identity.principalId}
                currencyAsset={ops.currencyAsset}
                walletBalance={walletBalance}
                identityBalance={balances?.identity ?? null}
                ruleVersion={own.data.ruleVersion}
                onChanged={ownChanged}
              />
            }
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
    </>
  );
}
