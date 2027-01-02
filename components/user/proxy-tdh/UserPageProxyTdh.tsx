"use client";

import { displayHandle } from "@/helpers/chainHandle";
import {
  HEADING,
  INTRO,
  OWNER_INTRO,
  VISITOR_INTRO,
} from "@/components/user/proxy/proxyStyles";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, type ReactNode } from "react";
import { useAuth } from "@/components/auth/authContext";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import Button from "@/components/utils/button/Button";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { isOwnIdentity } from "@/helpers/ProfileHelpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/proxy-tdh";
import { PtdhTooManyError } from "@/lib/chain-ptdh/gateway";
import { readProxyTdh } from "@/lib/chain-ptdh/reads";
import { shortOf } from "@/lib/chain-ptdh/words";
import ProxyTdhGrantEntry from "./ProxyTdhGrantEntry";
import ProxyTdhList from "./ProxyTdhList";
import { proxyTdhRetry } from "./proxyTdhRetry";
import ProxyTdhOwnWrites, {
  type ProxyTdhRowActionsFor,
} from "./ProxyTdhOwnWrites";
import { useProxyTdhSigner } from "./useProxyTdhSigner";

const lower = (value: string | null | undefined): string | null =>
  value ? value.toLowerCase() : null;

/**
 * The proxy TDH section of the identity page's Proxy tab: the proxy TDH this
 * identity granted and holds on the 6529 Network, read from the chain gateway.
 */
export default function UserPageProxyTdh({
  profile,
}: {
  readonly profile: ApiIdentity;
}) {
  const locale = useBrowserLocale();
  const { connectedProfile } = useAuth();
  // The profile's wallets, and its primary wallet when the list lacks it: a
  // profile without a wallet list can still have an identity by its primary.
  const wallets = useMemo(() => {
    const listed = (profile.wallets ?? []).map((wallet) => wallet.wallet);
    const primary = profile.primary_wallet;
    const hasPrimary =
      !primary ||
      listed.some((wallet) => wallet.toLowerCase() === primary.toLowerCase());
    return hasPrimary ? listed : [...listed, primary];
  }, [profile.wallets, profile.primary_wallet]);
  const name = profile.handle
    ? displayHandle(profile.handle)
    : shortOf(profile.primary_wallet);
  const isOwn = isOwnIdentity(connectedProfile, profile);
  const client = useQueryClient();

  const lists = useQuery({
    queryKey: [
      QueryKey.PROXY_TDH,
      "lists",
      lower(profile.handle),
      wallets.map((wallet) => wallet.toLowerCase()).join(","),
    ],
    queryFn: ({ signal }) =>
      readProxyTdh({ handle: profile.handle, wallets }, signal, client),
    retry: proxyTdhRetry(client),
  });
  // The lists, once read, of an identity; a wallet alone has none.
  const listed = lists.data?.principalId === null ? undefined : lists.data;
  // Changes are offered only on the signed-in identity's own page, to one
  // of its own connected wallets.
  const { wallet: signer } = useProxyTdhSigner();
  const principalId = listed?.principalId ?? null;
  const ownWrites =
    isOwn && signer !== null && principalId !== null ? principalId : null;

  const renderLists = (actionsFor: ProxyTdhRowActionsFor | null) =>
    listed && (
      <>
        <ProxyTdhList
          locale={locale}
          side="gave"
          heading={
            isOwn
              ? t(locale, "proxyTdh.tab.youGave")
              : t(locale, "proxyTdh.tab.theyGave", { name })
          }
          empty={
            isOwn
              ? t(locale, "proxyTdh.tab.youGaveNone")
              : t(locale, "proxyTdh.tab.theyGaveNone", { name })
          }
          grants={listed.gave}
          handles={listed.handles}
          viewerIsGiver={isOwn}
          actions={actionsFor?.("granted")}
        />
        <ProxyTdhList
          locale={locale}
          side="holds"
          heading={
            isOwn
              ? t(locale, "proxyTdh.tab.youHold")
              : t(locale, "proxyTdh.tab.theyHold", { name })
          }
          empty={
            isOwn
              ? t(locale, "proxyTdh.tab.youHoldNone")
              : t(locale, "proxyTdh.tab.theyHoldNone", { name })
          }
          grants={listed.holds}
          handles={listed.handles}
          viewerIsGiver={false}
          actions={actionsFor?.("held")}
        />
      </>
    );

  const introStyle = !isOwn && signer ? VISITOR_INTRO : INTRO;
  const renderHeader = (trigger?: ReactNode) => (
    <section aria-labelledby="proxy-tdh-heading">
      <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-x-8 tw-gap-y-3">
        <div className="tw-min-w-0 tw-flex-[1_1_24rem]">
          <h2
            id="proxy-tdh-heading"
            className={
              ownWrites
                ? HEADING
                : `${HEADING} tw-flex tw-min-h-9 tw-items-center`
            }
          >
            {t(locale, "proxyTdh.tab.heading")}
          </h2>
          <p className={ownWrites ? OWNER_INTRO : introStyle}>
            {t(locale, "proxyTdh.tab.intro")}
          </p>
        </div>
        {trigger}
      </div>

      {lists.isPending && (
        <p
          className="tw-m-0 tw-text-sm tw-leading-5 tw-text-iron-400"
          role="status"
        >
          {t(locale, "proxyTdh.tab.loading")}
        </p>
      )}
      {lists.isError && lists.error instanceof PtdhTooManyError && (
        <p
          role="alert"
          className="tw-m-0 tw-text-sm tw-leading-5 tw-text-iron-400"
        >
          {t(locale, "proxyTdh.tab.tooMany")}
        </p>
      )}
      {lists.isError && !(lists.error instanceof PtdhTooManyError) && (
        <div>
          <p
            role="alert"
            className="tw-m-0 tw-text-sm tw-leading-5 tw-text-iron-400"
          >
            {t(locale, "proxyTdh.tab.readError")}
          </p>
          <div className="tw-mt-3">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void lists.refetch()}
            >
              {t(locale, "proxyTdh.tab.retry")}
            </Button>
          </div>
        </div>
      )}
      {lists.data?.principalId === null && (
        <p className="tw-m-0 tw-text-sm tw-leading-5 tw-text-iron-400">
          {isOwn
            ? t(locale, "proxyTdh.tab.youNoIdentity")
            : t(locale, "proxyTdh.tab.theyNoIdentity", { name })}
        </p>
      )}
      {!isOwn && signer && profile.handle && principalId && (
        <ProxyTdhGrantEntry
          key={[profile.handle, principalId, signer].join(":")}
          recipient={{ handle: profile.handle, principalId }}
        />
      )}
    </section>
  );
  return (
    <div className="tw-space-y-8" data-testid="proxy-tdh-tab">
      {ownWrites === null && renderHeader()}
      {listed &&
        (ownWrites !== null && signer !== null ? (
          <ProxyTdhOwnWrites
            key={`${ownWrites}:${signer}`}
            locale={locale}
            principalId={ownWrites}
            wallet={signer}
            lists={listed}
            renderHeader={renderHeader}
          >
            {renderLists}
          </ProxyTdhOwnWrites>
        ) : (
          renderLists(null)
        ))}
    </div>
  );
}
