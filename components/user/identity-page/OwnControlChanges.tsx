"use client";

import { useCallback } from "react";
import { useConfig } from "wagmi";
import ChainIdentitySession from "@/components/chain-identity/ChainIdentitySession";
import { ChainDelegationsLink } from "@/components/chain-identity/ChainIdentitySummary";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import { identityName } from "./identityName";
import OwnChainScope from "./OwnChainScope";
import {
  OwnToolsConnectLine,
  OwnToolsReadState,
  SigningWallet,
  walletList,
} from "./OwnToolsLines";
import { useBringIntoView } from "./ownSections";
import { useOwnChainTools } from "./useOwnChainTools";

/**
 * Your own identity's changes on the Control tab, as /network/identity made
 * them: this browser's key, beside the devices, with the wallet that signs
 * under its heading, and the delegations link. While the chain's reads for
 * them come in, or after they failed, a line says so in their place;
 * signed in with a wallet that can't make them, a line names the wallets
 * to connect.
 */
export default function OwnControlChanges({
  profile,
}: {
  readonly profile: ApiIdentity;
}) {
  const config = useConfig();
  const locale = useBrowserLocale();
  const { wallet, data, identity, readState, retry, connectTo } =
    useOwnChainTools(profile);
  const refresh = data.refresh;
  const changed = useCallback(() => {
    void refresh();
  }, [refresh]);
  const shown = wallet !== null && identity !== null;
  useBringIntoView(shown, [
    "chain-identity-session",
    "chain-identity-delegations",
  ]);
  if (!shown) {
    if (connectTo !== null) {
      return (
        <OwnToolsConnectLine
          text={t(locale, "identityPage.own.connectForKey", {
            name: identityName(profile),
            wallets: walletList(locale, connectTo),
          })}
        />
      );
    }
    return <OwnToolsReadState state={readState} onRetry={retry} />;
  }
  return (
    <OwnChainScope ruleVersion={data.ruleVersion}>
      <div className="tw-grid tw-grid-cols-1 tw-gap-6 @4xl/tools:tw-grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <ChainIdentitySession
          profileControl
          wallet={wallet}
          config={config}
          principalId={identity.principalId}
          sessionKey={data.session.data ?? null}
          pendingKey={data.pendingSession.data ?? null}
          note={<SigningWallet wallet={wallet} profileControl />}
          onChanged={changed}
        />
        <ChainDelegationsLink profileControl />
      </div>
    </OwnChainScope>
  );
}
