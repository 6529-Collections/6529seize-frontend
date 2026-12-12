"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { Hex } from "viem";
import { useAccount } from "wagmi";
import { useAuth } from "@/components/auth/Auth";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import {
  chainIdentityOfQuery,
  walletsOf,
} from "@/components/user/identity-page/useIdentityChain";
import { useChainIdentityActive } from "@/hooks/useIdentityMovePhase";
import { chainIdentityByWalletQuery } from "./useChainIdentityData";

/** What the page decided for one connected wallet. */
interface Decision {
  readonly wallet: string;
  /** The identity page's handle to open, or null: /network/identity stays. */
  readonly handle: string | null;
}

/**
 * Whether `/network/identity` opens your identity page instead, and at
 * which handle. A wallet whose identity is on the chain opens `/{handle}`
 * when that page makes its changes: 6529.io's identity signed in lists the
 * wallet and has a handle, and the identity the page shows on the chain is
 * the wallet's own. Otherwise the page stays and makes them itself: with
 * no identity it creates one and shows requests to join one, and a wallet
 * that 6529.io still groups under you after it left your identity on the
 * chain keeps its own identity's changes here. The wallet is the one
 * connected, as /network/identity's changes use; with none connected, the one
 * signed in to 6529.io, as the identity page's changes use. It decides
 * once for each wallet, when its reads are in, so a create or a join made
 * here never takes the page away from the change's own record.
 *
 * The one decision for every link to /network/identity: the move notice
 * and the Wallets tab link there only where it stays.
 *
 * Undefined while it is still being made: while the wallet reconnects, or
 * while its reads come in.
 */
export function useIdentityPageDecision(): string | null | undefined {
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
  // 6529.io's identity signed in must list this wallet: right after a
  // switch of account it can still be the last wallet's.
  const listed =
    wallet !== null &&
    connectedProfile?.wallets?.some(
      (item) => item.wallet.toLowerCase() === wallet
    ) === true;
  const handle = connectedProfile?.handle ?? null;
  const candidate =
    identity.isSuccess && identity.data !== null && listed && handle !== null;
  // The identity the page at that handle shows on the chain: its own read.
  const page = useQuery({
    ...chainIdentityOfQuery(
      connectedProfile ? walletsOf(connectedProfile) : []
    ),
    enabled: candidate && fetchingProfile !== true,
  });
  const [decided, setDecided] = useState<Decision | null>(null);
  // A read that failed leaves the page where it is, as no identity does,
  // and that holds: the page's own read of the same answer starts again
  // when it opens, and that must not take the page away while it reads.
  const settled =
    wallet !== null &&
    (identity.isError ||
      (identity.isSuccess &&
        fetchingProfile !== true &&
        (!candidate || page.isSuccess || page.isError)));
  if (settled && decided?.wallet !== wallet) {
    const same =
      candidate &&
      page.isSuccess &&
      page.data !== null &&
      page.data.principalId.toLowerCase() ===
        identity.data?.principalId.toLowerCase();
    setDecided({ wallet, handle: same ? handle : null });
  }
  if (wallet !== null && decided?.wallet === wallet) {
    return decided.handle;
  }
  return active && (!known || wallet !== null) ? undefined : null;
}
