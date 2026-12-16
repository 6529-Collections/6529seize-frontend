"use client";

import { useParams } from "next/navigation";
import type { ReactNode } from "react";
import { ChainFeesHrefContext } from "@/components/chain-identity/ChainActionStatus";
import { ChainRuleVersionContext } from "@/components/chain-identity/chainRuleVersion";

/**
 * Around your identity's changes on its page: their fee lines follow the
 * chain's rule version, as on /network/identity, and a change its fee
 * stopped links to "$fake6529 for fees" on the Wallets tab.
 */
export default function OwnChainScope({
  ruleVersion,
  children,
}: {
  readonly ruleVersion: number | null;
  readonly children: ReactNode;
}) {
  // Null outside the App Router's tree, though its type doesn't say so.
  const params = useParams() as ReturnType<typeof useParams> | null;
  const user = params?.["user"]?.toString().toLowerCase() ?? "";
  const feesHref =
    user === ""
      ? "#chain-identity-fees"
      : `/${encodeURIComponent(user)}/wallets#chain-identity-fees`;
  return (
    <ChainRuleVersionContext value={ruleVersion}>
      <ChainFeesHrefContext value={feesHref}>{children}</ChainFeesHrefContext>
    </ChainRuleVersionContext>
  );
}
