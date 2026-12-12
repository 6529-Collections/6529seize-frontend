"use client";

import { useEffect } from "react";
import { useIdentityPageDecision } from "@/components/chain-identity/useIdentityPageHandle";

/** Where your identity's changes are made, as the move notice says it. */
export type OwnChangesWhere = "deciding" | "here" | "there";

/**
 * On your own identity page, tells the move notice where your identity's
 * changes are made: "here" while /network/identity opens your identity page again
 * (its redirect's own decision), "there" once that page is decided to
 * stay, and "deciding" until then. The notice links to /network/identity
 * only for "there".
 */
export default function OwnPageMoveDecision({
  onDecided,
}: {
  readonly onDecided: (where: OwnChangesWhere) => void;
}) {
  const decision = useIdentityPageDecision();
  let where: OwnChangesWhere = "here";
  if (decision === undefined) {
    where = "deciding";
  } else if (decision === null) {
    where = "there";
  }
  useEffect(() => {
    onDecided(where);
  }, [where, onDecided]);
  useEffect(() => () => onDecided("deciding"), [onDecided]);
  return null;
}
