"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import type { Hex } from "viem";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/proxy-tdh";
import { chainGateway } from "@/lib/chain-identity/gateway";
import { ProxyTdhGrantPanel } from "./ProxyTdhOwnWrites";
import { useProxyTdhSigner } from "./useProxyTdhSigner";
import { useProxyTdhWrite } from "./useProxyTdhWrite";

/**
 * Grant proxy TDH on the network's proxy TDH page, for the signed-in
 * identity, signed by its connected wallet. Nothing shows to anyone else.
 */
export default function ProxyTdhGrantEntry() {
  const locale = useBrowserLocale();
  const { wallet, identity } = useProxyTdhSigner();
  return wallet === null ? null : (
    <>
      <Link
        className="tw-mt-4 tw-inline-flex tw-text-sm tw-font-semibold tw-text-primary-400"
        href={`/${encodeURIComponent(identity?.handle ?? wallet)}/proxy`}
      >
        {t(locale, "proxyTdh.network.manage")}
      </Link>
      <SignedInEntry key={wallet} wallet={wallet} />
    </>
  );
}

function SignedInEntry({ wallet }: { readonly wallet: Hex }) {
  const locale = useBrowserLocale();
  const identity = useQuery({
    queryKey: [QueryKey.PROXY_TDH, "by-wallet", wallet],
    queryFn: ({ signal }) => chainGateway.getIdentityByWallet(wallet, signal),
  });
  if (identity.isError) {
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
  return (
    <div className="tw-mt-6">
      <SignedInGrant
        key={found.principalId}
        locale={locale}
        principalId={found.principalId}
        wallet={wallet}
      />
    </div>
  );
}

function SignedInGrant({
  locale,
  principalId,
  wallet,
}: {
  readonly locale: SupportedLocale;
  readonly principalId: Hex;
  readonly wallet: Hex;
}) {
  const write = useProxyTdhWrite(principalId);
  return (
    <ProxyTdhGrantPanel
      locale={locale}
      principalId={principalId}
      wallet={wallet}
      write={write}
    />
  );
}
