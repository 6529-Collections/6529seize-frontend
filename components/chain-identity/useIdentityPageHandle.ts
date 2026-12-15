"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { Hex } from "viem";
import { useAccount } from "wagmi";
import { useAuth } from "@/components/auth/Auth";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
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
  /** The chain has the wallet in an identity. */
  readonly onChain: boolean;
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
 * A read that fails, the wallet's or the identity page's own, decides that
 * /network/identity stays, for now. `holdFailure` keeps that:
 * /network/identity's own route holds it, so its Try again reads in place
 * and never moves the page. Everywhere else a read that then works decides
 * again, so the move notice and the Wallets tab don't link to
 * /network/identity only for it to send you back.
 */
export function useIdentityPageDecision(
  options: { readonly holdFailure?: boolean } = {}
): string | null | undefined {
  return useIdentityPageDecisionState(options).decision;
}

/** The decision, and how its reads are going while it is made. */
interface IdentityPageDecisionState {
  /** The handle to open, null where /network/identity stays, or undefined. */
  readonly decision: string | null | undefined;
  /**
   * /network/identity stays and shows the identity the chain has the
   * wallet in: not one your identity page here makes the changes of.
   */
  readonly walletOnChain: boolean;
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
  const { active, known, wallet } = useDecisionWallet();
  const { connectedProfile, fetchingProfile } = useAuth();
  // /network/identity opens on a read of the wallet's identity that failed
  // after its tries, with Try again. Elsewhere it is read again on opening.
  const identity = useQuery({
    ...chainIdentityByWalletQuery(wallet ?? undefined),
    retryOnMount: !holdFailure,
  });
  const handle = connectedProfile?.handle ?? null;
  const candidate =
    identity.isSuccess &&
    identity.data !== null &&
    handle !== null &&
    listsWallet(connectedProfile, wallet);
  // The identity the page at that handle shows on the chain: its own read.
  // A failure of it is held the same way.
  const page = useQuery({
    ...chainIdentityOfQuery(
      connectedProfile ? walletsOf(connectedProfile) : []
    ),
    enabled: candidate && fetchingProfile !== true,
    retryOnMount: !holdFailure,
  });
  const [decided, setDecided] = useState<Decision | null>(null);
  const made = madeDecision({
    wallet,
    identity,
    page,
    candidate,
    handle,
    profilePending: fetchingProfile === true,
  });
  // Decided once for each wallet; a failed read's decision is made again
  // once a read works, unless it is held.
  const again =
    !holdFailure &&
    made?.failed === false &&
    decided?.wallet === wallet &&
    decided.failed;
  if (made !== null && (decided?.wallet !== wallet || again)) {
    setDecided(made);
  }
  const decision = decisionFor(
    decided,
    wallet,
    active && (!known || wallet !== null)
  );
  return {
    decision,
    walletOnChain:
      decision === null && decided?.wallet === wallet && decided.onChain,
    slow: decision === undefined && (retrying(identity) || retrying(page)),
    retry: () => void readChainIdentityAgain(queryClient),
  };
}

/** The wallet a decision is for, as far as it is known. */
interface DecisionWallet {
  /** The 6529 chain's identity flows are on. */
  readonly active: boolean;
  /** False while the wallet reconnects: which wallet it is isn't known yet. */
  readonly known: boolean;
  /** The wallet in lower case, or null: none to decide for. */
  readonly wallet: Hex | null;
}

/**
 * The wallet connected, as /network/identity's changes use; with none
 * connected, the one signed in to 6529.io, as the identity page's use.
 */
function useDecisionWallet(): DecisionWallet {
  const active = useChainIdentityActive();
  const account = useAccount();
  const { address: signedIn } = useSeizeConnectContext();
  const known =
    account.status === "connected" || account.status === "disconnected";
  const address = account.status === "connected" ? account.address : signedIn;
  return {
    active,
    known,
    wallet: active && known && address ? (address.toLowerCase() as Hex) : null,
  };
}

/**
 * 6529.io's identity signed in lists the wallet: right after a switch of
 * account it can still be the last wallet's.
 */
function listsWallet(
  profile: ApiIdentity | null | undefined,
  wallet: Hex | null
): boolean {
  return (
    wallet !== null &&
    profile?.wallets?.some((item) => item.wallet.toLowerCase() === wallet) ===
      true
  );
}

/** A read as far as it has come, with the identity it found. */
interface DecisionRead {
  readonly isSuccess: boolean;
  readonly isError: boolean;
  readonly data?: { readonly principalId: string } | null | undefined;
}

/** What a decision is made from. */
interface DecisionReads {
  readonly wallet: Hex | null;
  /** The chain's identity for the wallet. */
  readonly identity: DecisionRead;
  /** The chain's identity for the identity page at `handle`. */
  readonly page: DecisionRead;
  /**
   * 6529.io lists the wallet under the identity signed in, which has a
   * handle, and the chain has the wallet in an identity: the page at
   * `handle` makes its changes if its identity on the chain is that one.
   */
  readonly candidate: boolean;
  /** 6529.io's handle for the identity signed in. */
  readonly handle: string | null;
  /** 6529.io's identity signed in is still being read. */
  readonly profilePending: boolean;
}

/**
 * The decision the reads make, or null while they aren't in. A read that
 * failed leaves the page where it is, as no identity does, for now.
 */
function madeDecision(reads: DecisionReads): Decision | null {
  const { wallet, identity, page, candidate } = reads;
  if (wallet === null) {
    return null;
  }
  if (identity.isError || (candidate && page.isError)) {
    return { wallet, handle: null, failed: true, onChain: false };
  }
  const answered =
    identity.isSuccess &&
    !reads.profilePending &&
    (!candidate || page.isSuccess);
  if (!answered) {
    return null;
  }
  const pagePrincipal = page.isSuccess
    ? page.data?.principalId.toLowerCase()
    : undefined;
  const same =
    candidate &&
    pagePrincipal !== undefined &&
    pagePrincipal === identity.data?.principalId.toLowerCase();
  return {
    wallet,
    handle: same ? reads.handle : null,
    failed: false,
    onChain: Boolean(identity.data),
  };
}

/**
 * The decision made for `wallet`. Without one: undefined while `deciding`,
 * else null.
 */
function decisionFor(
  decided: Decision | null,
  wallet: Hex | null,
  deciding: boolean
): string | null | undefined {
  if (wallet !== null && decided?.wallet === wallet) {
    return decided.handle;
  }
  return deciding ? undefined : null;
}

/** A read being tried again after a try failed. */
function retrying(read: {
  readonly isFetching: boolean;
  readonly failureCount: number;
}): boolean {
  return read.isFetching && read.failureCount > 0;
}
