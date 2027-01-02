"use client";
import dynamic from "next/dynamic";
import { useEffect, useEffectEvent, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { displayHandle, isTestnetHandle } from "@/helpers/chainHandle";
import { toProfileIdentitySegment } from "@/helpers/profile-identity-segment";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useHasHydrated } from "@/hooks/useHasHydrated";
import { formatInteger } from "@/i18n/format";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import { getChainGatewayUrl } from "@/lib/chain-identity/config";
import {
  readCompletedIdentity,
  matchesPublishedIdentity,
  type CompletedIdentity,
} from "@/lib/identity-page/completedIdentity";
import {
  IdentityFact,
  IdentitySection,
  IDENTITY_CARD_CLASS,
  ChainReadState,
} from "./identityPageUi";

const HistoryList = dynamic(
  () => import("./IdentityHistory").then((module) => module.HistoryList),
  { loading: () => <ChainReadState state="reading" /> }
);

function CompletedHistory({ read }: { readonly read: CompletedIdentity }) {
  const hydrated = useHasHydrated();
  if (!hydrated) {
    return <ChainReadState state="reading" />;
  }
  if (!getChainGatewayUrl()) {
    return <ChainReadState state="no-gateway" />;
  }
  return (
    <HistoryList
      key={read.root}
      principal={read.chain_id}
      own={false}
      snapshot={{
        network: read.network,
        height: read.height,
        root: read.root,
      }}
    />
  );
}

export default function CompletedIdentityView({
  user,
  snapshot,
  history,
}: {
  readonly user: string;
  readonly snapshot: CompletedIdentity;
  readonly history: boolean;
}) {
  const locale = useBrowserLocale();
  const router = useRouter();
  const query = useQuery({
    queryKey: [
      QueryKey.CHAIN_IDENTITY,
      "identity-page",
      "identity",
      "completed",
      snapshot.network,
      snapshot.chain_id,
      user,
    ],
    queryFn: ({ signal }) => readCompletedIdentity(user, signal),
    initialData: snapshot,
    gcTime: 0,
    meta: { sitePreview: true },
    // The site can withdraw an alias independently of the current block.
    refetchInterval: ({ state }) =>
      state.status === "success" ? 10_000 : false,
    refetchIntervalInBackground: false,
    retry: false,
  });
  const refreshRoute = useEffectEvent(() => router.refresh());
  const redirected = useRef<string | null>(null);
  useEffect(() => {
    const error = query.error;
    if (
      typeof error !== "object" ||
      error === null ||
      !("status" in error) ||
      error.status !== 404
    )
      return;
    const binding = JSON.stringify([user, snapshot.network, snapshot.chain_id]);
    if (redirected.current === binding) return;
    const controller = new AbortController();
    const { signal } = controller;
    void matchesPublishedIdentity(user, snapshot.chain_id, signal).then(
      (matches) => {
        if (!signal.aborted && matches) {
          redirected.current = binding;
          refreshRoute();
        }
      }
    );
    return () => controller.abort();
  }, [query.error, snapshot.chain_id, snapshot.network, user]);
  // A route alias may be reassigned. Discard the old display instead of
  // silently attaching a new principal to the page being viewed.
  const read = query.data;
  const confirmed = read.finalized_height >= read.created_height;
  const alias = toProfileIdentitySegment(user);
  const block = formatInteger(locale, read.height);
  return (
    <div
      className="tailwind-scope tw-mx-auto tw-w-full tw-min-w-0 tw-max-w-3xl tw-space-y-6 tw-px-4 tw-py-8 tw-text-iron-100 sm:tw-px-8"
      data-completed-identity=""
    >
      <h1 className="tw-text-2xl tw-font-semibold">
        {t(locale, "identityPage.completed.title")}
      </h1>
      {query.isError ||
      read.chain_id !== snapshot.chain_id ||
      read.network !== snapshot.network ? (
        <div role="status" className="tw-space-y-3">
          <p>{t(locale, "identityPage.completed.unavailable")}</p>
          <button
            type="button"
            className="tw-min-h-11 tw-rounded-lg tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-900 tw-px-4 tw-text-iron-100"
            onClick={() => {
              void query.refetch();
              router.refresh();
            }}
          >
            {t(locale, "identityPage.completed.refresh")}
          </button>
        </div>
      ) : (
        <>
          <div className={`${IDENTITY_CARD_CLASS} tw-space-y-4`}>
            {confirmed && alias && isTestnetHandle(alias) && (
              <bdi dir="ltr" className="tw-block tw-text-lg tw-font-semibold">
                {displayHandle(alias)}
              </bdi>
            )}
            <p className="tw-m-0 tw-font-mono tw-text-sm tw-text-iron-100 [overflow-wrap:anywhere]">
              {read.chain_id}
            </p>
            <p className="tw-m-0 tw-text-sm tw-leading-6 tw-text-iron-300">
              {t(locale, "identityPage.completed.notice")}
            </p>
            <dl className="tw-m-0 tw-grid tw-grid-cols-2 tw-gap-3 sm:tw-grid-cols-3">
              <IdentityFact label={t(locale, "identityPage.completed.rep")}>
                {formatInteger(locale, read.rep)}
              </IdentityFact>
              <IdentityFact label={t(locale, "identityPage.completed.nic")}>
                {formatInteger(locale, read.cic)}
              </IdentityFact>
              {read.level !== null && (
                <IdentityFact label={t(locale, "identityPage.ring.level")}>
                  {formatInteger(locale, read.level)}
                </IdentityFact>
              )}
            </dl>
            <p className="tw-m-0 tw-text-sm tw-text-iron-300">
              {t(
                locale,
                read.finalized_height === read.height
                  ? "identityPage.completed.final"
                  : "identityPage.completed.head",
                { block }
              )}
            </p>
            <p role="status" className="tw-m-0 tw-text-sm tw-text-iron-200">
              {t(
                locale,
                confirmed
                  ? "identityPage.completed.createdFinal"
                  : "identityPage.completed.created",
                { block: formatInteger(locale, read.created_height) }
              )}
            </p>
          </div>
          {history ? (
            <IdentitySection
              id="identity-history"
              heading={t(locale, "identityPage.history.chainTransactions")}
            >
              <CompletedHistory read={read} />
            </IdentitySection>
          ) : (
            <a
              href={`/${read.chain_id}/history`}
              className="tw-inline-flex tw-min-h-11 tw-items-center tw-text-primary-300 tw-underline"
            >
              {t(locale, "identityPage.history.chainTransactions")}
            </a>
          )}
        </>
      )}
    </div>
  );
}
