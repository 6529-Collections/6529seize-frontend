"use client";

import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { Hex } from "viem";
import { useAccount } from "wagmi";
import { useAuth } from "@/components/auth/Auth";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import {
  NETWORK_PAGE_TITLE_CLASSES,
  NETWORK_REFERENCE_PAGE_CLASSES,
} from "@/components/network/networkPageLayoutClasses";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useChainIdentityActive } from "@/hooks/useIdentityMovePhase";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import { identityPagePath } from "@/lib/chain-identity/identityPageTarget";
import ChainIdentityPage from "./ChainIdentityPage";
import { chainIdentityByWalletQuery } from "./useChainIdentityData";

/** What the page decided for one connected wallet. */
interface Decision {
  readonly wallet: string;
  /** The identity page's handle to open, or null: this page stays. */
  readonly handle: string | null;
}

/**
 * Whether `/network/identity` opens your identity page instead, and at
 * which handle. A wallet whose identity is on the chain, and which 6529.io
 * knows by a handle, opens `/{handle}`. With no identity the page stays:
 * it creates one, and shows requests to join one. The wallet is the one
 * connected, as this page's changes use; with none connected, the one
 * signed in to 6529.io, as the identity page's changes use. It decides
 * once for each wallet, when its reads are in, so a create or a join made
 * here never takes the page away from the change's own record.
 */
export function useIdentityPageHandle(): string | null {
  const active = useChainIdentityActive();
  const account = useAccount();
  const { address: signedIn } = useSeizeConnectContext();
  const { connectedProfile, fetchingProfile } = useAuth();
  // While the wallet reconnects, which wallet it is isn't known yet.
  const known =
    account.status === "connected" || account.status === "disconnected";
  const address = account.status === "connected" ? account.address : signedIn;
  const wallet =
    active && known && address ? (address.toLowerCase() as Hex) : null;
  const identity = useQuery(chainIdentityByWalletQuery(wallet ?? undefined));
  const [decided, setDecided] = useState<Decision | null>(null);
  const settled =
    wallet !== null && identity.isSuccess && fetchingProfile !== true;
  if (settled && decided?.wallet !== wallet) {
    // 6529.io's identity signed in must list this wallet: just after a
    // switch of account it can still be the last wallet's.
    const listed =
      connectedProfile?.wallets?.some(
        (item) => item.wallet.toLowerCase() === wallet
      ) === true;
    const handle =
      identity.data && listed && connectedProfile?.handle
        ? connectedProfile.handle
        : null;
    setDecided({ wallet, handle });
  }
  return wallet !== null && decided?.wallet === wallet ? decided.handle : null;
}

/**
 * `/network/identity`: your identity page, where your identity is on the
 * chain and 6529.io has its handle (at the tab that holds the part the
 * link's #fragment names); otherwise the page that creates an identity and
 * shows requests to join one.
 */
export default function NetworkIdentityRoute() {
  const locale = useBrowserLocale();
  const router = useRouter();
  const handle = useIdentityPageHandle();

  useEffect(() => {
    if (handle !== null) {
      router.replace(identityPagePath(handle, globalThis.location.hash));
    }
  }, [handle, router]);

  if (handle === null) {
    return <ChainIdentityPage />;
  }
  return (
    <main className={NETWORK_REFERENCE_PAGE_CLASSES}>
      <h1 className={NETWORK_PAGE_TITLE_CLASSES}>
        {t(locale, "chainIdentity.title")}
      </h1>
      <p role="status" className="tw-mt-4 tw-text-sm tw-text-iron-400">
        {t(locale, "chainIdentity.opening")}
      </p>
    </main>
  );
}
