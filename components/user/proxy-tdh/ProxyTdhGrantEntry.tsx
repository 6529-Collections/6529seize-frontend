"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import type { Hex } from "viem";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/proxy-tdh";
import { isHandle } from "@/lib/chain/codec/rules";
import { chainGateway } from "@/lib/chain-identity/gateway";
import type { ProfileRecipient } from "./grantFormChecks";
import { ProxyTdhGrantPanel } from "./ProxyTdhOwnWrites";
import { useProxyTdhSigner } from "./useProxyTdhSigner";
import { useProxyTdhWrite } from "./useProxyTdhWrite";

/**
 * Grant proxy TDH from a recipient or the network page, for the signed-in
 * identity, signed by its connected wallet. Nothing shows to anyone else.
 */
export default function ProxyTdhGrantEntry({
  recipient,
}: {
  readonly recipient?: ProfileRecipient;
}) {
  const locale = useBrowserLocale();
  const { wallet, identity } = useProxyTdhSigner();
  if (!wallet || (recipient && !isHandle(recipient.handle.toLowerCase())))
    return null;
  return (
    <>
      <Link
        className="tw-mt-4 tw-inline-flex tw-min-h-6 tw-text-sm tw-font-semibold tw-text-primary-400 tw-underline"
        href={`/${encodeURIComponent(identity?.handle ?? wallet)}/proxy`}
      >
        {t(locale, "proxyTdh.network.manage")}
      </Link>
      <SignedInEntry
        key={wallet}
        wallet={wallet}
        sender={identity?.handle ?? wallet}
        recipient={recipient}
      />
    </>
  );
}

function SignedInEntry({
  sender,
  wallet,
  recipient,
}: {
  readonly sender: string;
  readonly wallet: Hex;
  readonly recipient: ProfileRecipient | undefined;
}) {
  const locale = useBrowserLocale();
  const identity = useQuery({
    queryKey: [QueryKey.PROXY_TDH, "by-wallet", wallet],
    queryFn: ({ signal }) => chainGateway.getIdentityByWallet(wallet, signal),
  });
  if (identity.isError && (!recipient || !identity.data)) {
    return <p role="alert">{t(locale, "proxyTdh.tab.readError")}</p>;
  }
  if (identity.data === undefined) {
    return null;
  }
  const found = identity.data;
  if (
    found === null ||
    ![found.primary, ...found.wallets].some(
      (own) => own.toLowerCase() === wallet
    )
  ) {
    return (
      <p className="tw-mb-0 tw-mt-6 tw-text-sm tw-text-iron-400">
        {t(locale, "proxyTdh.network.grantNoIdentity")}
      </p>
    );
  }
  if (recipient?.principalId === found.principalId) return null;
  return (
    <div className="tw-mt-6">
      {identity.isError && (
        <p role="alert">{t(locale, "proxyTdh.tab.readError")}</p>
      )}
      {recipient && (
        <p className="tw-mb-3 tw-break-words tw-text-sm tw-text-iron-300">
          {t(locale, "proxyTdh.grant.fromProfile", {
            sender,
            recipient: recipient.handle,
          })}
        </p>
      )}
      <SignedInGrant
        key={found.principalId}
        recipient={recipient}
        locale={locale}
        principalId={found.principalId}
        wallet={wallet}
      />
    </div>
  );
}

function SignedInGrant({
  recipient,
  locale,
  principalId,
  wallet,
}: {
  readonly recipient: ProfileRecipient | undefined;
  readonly locale: SupportedLocale;
  readonly principalId: Hex;
  readonly wallet: Hex;
}) {
  const write = useProxyTdhWrite(principalId);
  return (
    <ProxyTdhGrantPanel
      recipient={recipient}
      locale={locale}
      principalId={principalId}
      wallet={wallet}
      write={write}
    />
  );
}
