"use client";

import { useEffect } from "react";
import { useIdentityPageDecisionState } from "@/components/chain-identity/useIdentityPageHandle";

/** Where your identity's changes are made, as the move notice says it. */
export type OwnChangesWhere = "deciding" | "here" | "there" | "thisWallet";

/**
 * On your own identity page, tells the move notice where your identity's
 * changes are made: "here" while /network/identity opens your identity page again
 * (its redirect's own decision), "there" once that page is decided to
 * stay, and "deciding" until then. "thisWallet" is a "there" where that
 * page shows the identity the chain has the wallet in, not this page's.
 * The notice links to /network/identity only for "there" and "thisWallet".
 */
export default function OwnPageMoveDecision({
  onDecided,
}: {
  readonly onDecided: (where: OwnChangesWhere) => void;
}) {
  const { decision, walletOnChain } = useIdentityPageDecisionState();
  let where: OwnChangesWhere = "here";
  if (decision === undefined) {
    where = "deciding";
  } else if (decision === null) {
    where = walletOnChain ? "thisWallet" : "there";
  }
  useEffect(() => {
    onDecided(where);
  }, [where, onDecided]);
  useEffect(() => () => onDecided("deciding"), [onDecided]);
  return null;
}
