"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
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
import {
  chainIdentityByWalletQuery,
  readChainIdentityAgain,
} from "./useChainIdentityData";

/** What the page decided for one connected wallet. */
interface Decision {
  readonly wallet: string;
  /** The identity page's handle to open, or null: /network/identity stays. */
  readonly handle: string | null;
  /** The chain's answer for the wallet couldn't be read, so null for now. */
  readonly failed: boolean;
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
 *
 * A read that fails decides that /network/identity stays, for now.
 * `holdFailure` keeps that: /network/identity's own route holds it, so its
 * Try again reads in place and never moves the page. Everywhere else a
 * read that then works decides again, so the move notice and the Wallets
 * tab don't link to /network/identity only for it to send you back.
 */
export function useIdentityPageDecision(
  options: { readonly holdFailure?: boolean } = {}
): string | null | undefined {
  return useIdentityPageDecisionState(options).decision;
}

/** The decision, and how its reads are going while it is made. */
export interface IdentityPageDecisionState {
  /** The handle to open, null where /network/identity stays, or undefined. */
  readonly decision: string | null | undefined;
  /** Still deciding, and a try of its reads failed: the next is coming. */
  readonly slow: boolean;
  /** Reads the chain again now. */
  readonly retry: () => void;
}

/** {@link useIdentityPageDecision}, with how its reads are going. */
export function useIdentityPageDecisionState({
  holdFailure = false,
}: { readonly holdFailure?: boolean } = {}): IdentityPageDecisionState {
  const queryClient = useQueryClient();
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
  const answered =
    wallet !== null &&
    identity.isSuccess &&
    fetchingProfile !== true &&
    (!candidate || page.isSuccess || page.isError);
  // A read that failed leaves the page where it is, as no identity does.
  const settled = answered || (wallet !== null && identity.isError);
  const again =
    !holdFailure &&
    answered &&
    decided !== null &&
    decided.wallet === wallet &&
    decided.failed;
  if (settled && (decided?.wallet !== wallet || again)) {
    const same =
      candidate &&
      page.isSuccess &&
      page.data !== null &&
      page.data.principalId.toLowerCase() ===
        identity.data?.principalId.toLowerCase();
    setDecided({ wallet, handle: same ? handle : null, failed: !answered });
  }
  const decision =
    wallet !== null && decided?.wallet === wallet
      ? decided.handle
      : active && (!known || wallet !== null)
        ? undefined
        : null;
  const retrying = (read: {
    readonly isFetching: boolean;
    readonly failureCount: number;
  }) => read.isFetching && read.failureCount > 0;
  return {
    decision,
    slow: decision === undefined && (retrying(identity) || retrying(page)),
    retry: () => void readChainIdentityAgain(queryClient),
  };
}
