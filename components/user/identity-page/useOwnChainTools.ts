"use client";

import { useAuth } from "@/components/auth/Auth";
import { useChainIdentityData } from "@/components/chain-identity/useChainIdentityData";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { isOwnIdentity } from "@/helpers/ProfileHelpers";
import { useIdentityChainSummary } from "./IdentityHeaderChain";
import {
  ownReadState,
  type OwnToolsState,
  walletsToConnect,
} from "./OwnToolsLines";
import { useManagedWallet } from "./useManagedWallet";
import { readsChain } from "./useIdentityChain";

/**
 * Your own identity's changes on the 6529 chain, on its page, as
 * /network/identity made them: the wallet signed in when it is one of the
 * identity's wallets on the chain, and that page's reads for it (the
 * identity by that wallet, the chain's rule version, the balances, the REP
 * and NIC given, this browser's key). `wallet` and `identity` are null
 * where the changes don't show: someone else's page, signed out, before
 * the switch-on, or a wallet outside the identity. `joiner` is the wallet
 * signed in on your own page when the chain has it in no identity: the
 * requests to join one wait for it. `readState` says why the changes
 * don't show yet on your own page: the chain's reads for them are still
 * coming ("reading"), a try failed and the next is coming ("slow"), or the
 * last try failed ("error"); `retry` reads again. `connectTo`: when the
 * wallet signed in is in another identity on the chain, or in none while
 * this identity is on it, this identity's wallets to connect instead.
 * `signedIn`: the wallet signed in on your own page, once the chain's
 * changes are switched on.
 * `chainOn`: your own page, with the chain's changes switched on.
 */
export function useOwnChainTools(profile: ApiIdentity) {
  const { connectedProfile } = useAuth();
  const isOwn = isOwnIdentity(connectedProfile, profile);
  const summary = useIdentityChainSummary(profile);
  const { wallet, chainOn, signedIn } = useManagedWallet(isOwn, summary);
  const data = useChainIdentityData(signedIn ?? undefined);
  const read = data.identity.data ?? null;
  const joiner =
    signedIn !== null &&
    wallet === null &&
    data.identity.isSuccess &&
    data.identity.data === null
      ? signedIn
      : null;
  // The signed-in wallet's identity, once the chain says it is this page's.
  const identity =
    wallet !== null &&
    read !== null &&
    summary.chainIdentity !== null &&
    read.principalId.toLowerCase() ===
      summary.chainIdentity.principalId.toLowerCase()
      ? read
      : null;
  const applies = signedIn !== null && readsChain();
  // A read that isn't made (no wallets to read by) isn't "reading".
  const states = applies
    ? [ownReadState(summary.identity), ownReadState(data.identity)]
    : [];
  const readState: OwnToolsState =
    (["error", "slow", "reading"] as const).find((state) =>
      states.includes(state)
    ) ?? null;
  const refetchSummary = summary.identity.refetch;
  const refresh = data.refresh;
  const retry = () => {
    void refetchSummary();
    void refresh();
  };
  // Signed in with a wallet that can't make the changes: one in another
  // identity on the chain, or in none while this identity is on it.
  const onChain = summary.chainIdentity;
  const elsewhere =
    signedIn !== null &&
    readState === null &&
    identity === null &&
    onChain !== null &&
    data.identity.isSuccess &&
    read?.principalId.toLowerCase() !== onChain.principalId.toLowerCase();
  const others = elsewhere
    ? walletsToConnect(summary.wallets, [signedIn, ...(read?.wallets ?? [])])
    : [];
  return {
    isOwn,
    chainOn,
    summary,
    signedIn,
    wallet,
    joiner,
    data,
    identity,
    readState,
    retry,
    connectTo: others.length > 0 ? others : null,
  } as const;
}
