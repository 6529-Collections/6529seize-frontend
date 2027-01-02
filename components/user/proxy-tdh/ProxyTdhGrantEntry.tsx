"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import type { Hex } from "viem";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { CARD, LINE } from "@/components/user/proxy/proxyStyles";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/proxy-tdh";
import { isHandle } from "@/lib/chain/codec/rules";
import { chainGateway } from "@/lib/chain-identity/gateway";
import { profileGrantText } from "@/lib/chain-ptdh/words";
import type { ProfileRecipient } from "./grantFormChecks";
import { ProxyTdhGrantPanel } from "./ProxyTdhOwnWrites";
import { useProxyTdhSigner } from "./useProxyTdhSigner";
import { useProxyTdhWrite } from "./useProxyTdhWrite";

const ROW = `${LINE} tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-x-8 tw-gap-y-3 tw-py-4 first:tw-border-t-0 [overflow-wrap:anywhere]`;

function ProfileGrantCard({
  manage,
  text,
  children,
}: {
  readonly manage: ReactNode;
  readonly text?: ReturnType<typeof profileGrantText>;
  readonly children?: ReactNode;
}) {
  return (
    <ul className={`${CARD} tw-m-0 tw-mt-4 tw-list-none tw-px-5 tw-py-0`}>
      {text && (
        <li className={ROW}>
          <p className="tw-m-0 tw-text-sm tw-font-semibold tw-leading-5 tw-text-iron-100">
            {text.grant}
          </p>
          {children}
        </li>
      )}
      <li className={ROW}>
        {text && (
          <p className="tw-m-0 tw-text-sm tw-leading-5 tw-text-iron-400">
            {text.revoke}
          </p>
        )}
        {manage}
      </li>
    </ul>
  );
}

/** Why the grant form is not offered, in words. */
const stopText = (
  locale: SupportedLocale,
  stop: NonNullable<ReturnType<typeof useProxyTdhSigner>["stop"]>
): string => {
  switch (stop) {
    case "no-wallet":
      return t(locale, "proxyTdh.write.noWallet");
    case "other-wallet":
      return t(locale, "proxyTdh.validation.signer");
    case "not-signed-in":
      return t(locale, "proxyTdh.network.grantNoIdentity");
    case "proxy":
      return t(locale, "proxyTdh.write.switchWallet");
    case "loading":
    case "chain-off":
      return t(locale, "proxyTdh.grant.loading");
    default:
      return t(locale, "proxyTdh.write.noWallet");
  }
};

/**
 * Grant proxy TDH from a recipient or the network page, for the signed-in
 * identity, signed by its connected wallet. Nothing shows to anyone else,
 * and when the wallet cannot sign, the page says why instead of nothing.
 */
export default function ProxyTdhGrantEntry({
  recipient,
}: {
  readonly recipient?: ProfileRecipient;
}) {
  const { wallet, identity, stop } = useProxyTdhSigner();
  const locale = useBrowserLocale();
  if (recipient && !isHandle(recipient.handle.toLowerCase())) return null;
  if (!wallet) {
    return (
      <p className="tw-m-0 tw-text-sm tw-leading-5 tw-text-iron-400">
        {stopText(locale, stop)}
      </p>
    );
  }
  return (
    <SignedInEntry
      key={wallet}
      wallet={wallet}
      sender={identity?.handle ?? wallet}
      recipient={recipient}
    />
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
  const manage = (
    <Link
      className={
        recipient
          ? "tw-inline-block tw-text-balance tw-text-sm tw-font-medium tw-leading-5 tw-text-primary-300 tw-no-underline hover:tw-underline focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300"
          : "tw-mt-4 tw-inline-flex tw-min-h-6 tw-text-sm tw-font-semibold tw-text-primary-400 tw-underline"
      }
      href={`/${encodeURIComponent(sender)}/proxy`}
    >
      {t(locale, "proxyTdh.network.manage")}
    </Link>
  );
  const linkOnly = recipient ? <ProfileGrantCard manage={manage} /> : manage;
  if (identity.isError && (!recipient || !identity.data)) {
    return (
      <>
        {linkOnly}
        <p role="alert">{t(locale, "proxyTdh.tab.readError")}</p>
      </>
    );
  }
  if (identity.data === undefined) {
    return linkOnly;
  }
  const found = identity.data;
  if (
    found === null ||
    ![found.primary, ...found.wallets].some(
      (own) => own.toLowerCase() === wallet
    )
  ) {
    return (
      <>
        {linkOnly}
        <p className="tw-mb-0 tw-mt-6 tw-text-sm tw-text-iron-400">
          {t(locale, "proxyTdh.network.grantNoIdentity")}
        </p>
      </>
    );
  }
  if (recipient?.principalId === found.principalId) return linkOnly;
  const renderHeader = (trigger: ReactNode) =>
    recipient ? (
      <ProfileGrantCard
        manage={manage}
        text={profileGrantText(locale, sender, recipient.handle)}
      >
        {trigger}
      </ProfileGrantCard>
    ) : (
      trigger
    );
  return (
    <>
      {!recipient && manage}
      <div className={recipient ? undefined : "tw-mt-6"}>
        {identity.isError && (
          <p role="alert">{t(locale, "proxyTdh.tab.readError")}</p>
        )}
        <SignedInGrant
          key={found.principalId}
          recipient={recipient}
          locale={locale}
          principalId={found.principalId}
          wallet={wallet}
          renderHeader={renderHeader}
        />
      </div>
    </>
  );
}

function SignedInGrant({
  renderHeader,
  recipient,
  locale,
  principalId,
  wallet,
}: {
  readonly renderHeader: (trigger: ReactNode) => ReactNode;
  readonly recipient: ProfileRecipient | undefined;
  readonly locale: SupportedLocale;
  readonly principalId: Hex;
  readonly wallet: Hex;
}) {
  const write = useProxyTdhWrite(principalId);
  return (
    <ProxyTdhGrantPanel
      isProfile={recipient !== undefined}
      renderHeader={renderHeader}
      recipient={recipient}
      locale={locale}
      principalId={principalId}
      wallet={wallet}
      write={write}
    />
  );
}
