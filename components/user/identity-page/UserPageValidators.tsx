"use client";

import { selectCountKey } from "@/i18n/count-key";
import type { ReactElement, ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Hex } from "viem";
import { getChainGatewayUrl } from "@/lib/chain-identity/config";
import { expectedNetworkId } from "@/lib/chain-identity/operation";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import {
  readValidators,
  unsupported,
  UTC_DAY,
} from "@/lib/identity-page/validatorActivity";
import ValidatorDetails, {
  RefreshWarning,
  useValidatorRetry,
} from "./ValidatorDetails";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger, formatNumber } from "@/i18n/format";
import { weekdayDate } from "@/lib/identity-page/weekdayDate";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import { useIdentityChainSummary } from "./IdentityHeaderChain";
import { shortWallet } from "./shortWallet";
import {
  ChainReadState,
  IDENTITY_CARD_CLASS,
  IdentityFact,
  IdentitySection,
} from "./identityPageUi";
import { identityName } from "./identityName";
import { readsChain } from "./useIdentityChain";

type IdentityChainSummary = ReturnType<typeof useIdentityChainSummary>;

/** What the Validators card says while the chain has no answer, else null. */
function validatorsState({
  summary,
  name,
  locale,
}: {
  readonly summary: IdentityChainSummary;
  readonly name: string;
  readonly locale: ReturnType<typeof useBrowserLocale>;
}): ReactElement | null {
  const { identity, validators } = summary;
  if (!readsChain()) {
    return <ChainReadState state="no-gateway" />;
  }
  if (!summary.ready) {
    return <ChainReadState state="reading" />;
  }
  if (identity.isError || validators.isError) {
    return (
      <ChainReadState
        state="error"
        onRetry={() => {
          void identity.refetch();
          void validators.refetch();
        }}
      />
    );
  }
  if (identity.isPending) {
    return <ChainReadState state="reading" />;
  }
  if (!summary.chainIdentity) {
    return (
      <p className="tw-m-0 tw-text-sm tw-text-iron-300">
        {t(locale, "identityPage.common.notInIdentity", { name })}
      </p>
    );
  }
  if (validators.isPending) {
    return <ChainReadState state="reading" />;
  }
  return null;
}

/** The count, the wallet that stands for the identity, and each validator. */
function ValidatorList({
  list,
  representative,
  name,
}: {
  readonly list: readonly {
    readonly id: string;
    readonly code: string;
    readonly sharePercent: number;
    readonly sinceMs: number | null;
  }[];
  readonly representative: string | null;
  readonly name: string;
}) {
  const locale = useBrowserLocale();
  const count = list.length;
  const countKey = selectCountKey(locale, count, {
    one: "identityPage.validators.count.one",
    other: "identityPage.validators.count.other",
    few: "identityPage.validators.count.few",
  });
  return (
    <div className="tw-space-y-4">
      <p
        id="validator-count-result"
        tabIndex={-1}
        className="tw-m-0 tw-scroll-mt-24 tw-text-base tw-text-iron-200 focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
        data-validator-count={count}
      >
        {count === 0
          ? t(locale, "identityPage.validators.none", { name })
          : t(locale, countKey, { name, count: formatInteger(locale, count) })}
      </p>
      {count > 0 ? (
        <>
          <dl className="tw-m-0">
            <IdentityFact
              label={t(locale, "identityPage.validators.standsFor", { name })}
            >
              <span className="tw-font-mono">
                {representative ??
                  t(locale, "identityPage.validators.noneStandsFor", {
                    name,
                  })}
              </span>
            </IdentityFact>
          </dl>
          <table className="tw-w-full tw-border-collapse tw-text-left">
            <caption className="tw-sr-only">
              {t(locale, "identityPage.validators.listLabel", { name })}
            </caption>
            <thead>
              <tr className="tw-text-[13px] tw-text-iron-400">
                <th scope="col" className="tw-py-2 tw-pr-3 tw-font-normal">
                  {t(locale, "identityPage.validators.code")}
                </th>
                <th scope="col" className="tw-py-2 tw-pr-3 tw-font-normal">
                  {t(locale, "identityPage.validators.share")}
                </th>
                <th scope="col" className="tw-py-2 tw-font-normal">
                  {t(locale, "identityPage.validators.since")}
                </th>
              </tr>
            </thead>
            <tbody>
              {list.map((validator) => (
                <tr
                  key={validator.id}
                  className="tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-text-sm tw-text-iron-100"
                >
                  <td className="tw-break-all tw-py-3 tw-pr-3 tw-font-mono">
                    {validator.code}
                  </td>
                  <td className="tw-py-3 tw-pr-3">
                    {formatNumber(locale, validator.sharePercent / 100, {
                      style: "percent",
                      maximumFractionDigits: 2,
                    })}
                  </td>
                  <td className="tw-py-3">
                    {validator.sinceMs === null
                      ? "—"
                      : weekdayDate(locale, validator.sinceMs)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : null}
    </div>
  );
}

function Overview({ children }: { readonly children: ReactNode }) {
  const locale = useBrowserLocale();
  return (
    <IdentitySection
      id="identity-validators"
      heading={t(locale, "identityPage.validators.heading")}
    >
      <div className={IDENTITY_CARD_CLASS}>{children}</div>
    </IdentitySection>
  );
}

function Activity({
  principal,
  current,
  name,
  fallback,
}: {
  readonly principal: Hex;
  readonly current: ReactNode;
  readonly name: string;
  readonly fallback: ReactNode;
}) {
  const locale = useBrowserLocale();
  const cache = [
    QueryKey.CHAIN_IDENTITY,
    "validator-activity",
    getChainGatewayUrl(),
    expectedNetworkId(),
    principal,
  ] as const;
  const query = useQuery({
    queryKey: cache,
    queryFn: ({ signal }) => readValidators(principal, signal),
    staleTime: 60000,
    refetchInterval: 300000,
    retry: false,
  });
  const retry = useValidatorRetry(
    query.isSuccess,
    () => void query.refetch(),
    "validator-count-result"
  );
  const record = query.data;
  if (!record)
    return (
      <>
        {fallback}
        {unsupported(query.error) ? (
          <p className="tw-text-sm tw-text-iron-300">
            {t(locale, "identityPage.validators.unavailable")}
          </p>
        ) : (
          <ChainReadState
            state={query.isError ? "error" : "reading"}
            onRetry={retry}
          />
        )}
      </>
    );
  const list = record.keys
    .filter((k) => k.running)
    .map((k) => ({
      id: k.keyId,
      code: k.code,
      sharePercent: k.share / 100,
      sinceMs: k.namedDay === null ? null : k.namedDay * UTC_DAY,
    }));
  let representative = null;
  if (record.seat)
    representative = record.seat.wallet
      ? shortWallet(record.seat.wallet)
      : t(locale, "identityPage.validators.account");
  return (
    <>
      <Overview>
        {query.isError && <RefreshWarning />}
        {current ?? (
          <ValidatorList
            name={name}
            list={list}
            representative={representative}
          />
        )}
      </Overview>
      {record.keys.length > 0 && (
        <ValidatorDetails
          key={record.principal}
          record={record}
          cache={cache}
          refresh={() => void query.refetch()}
        />
      )}
    </>
  );
}

export default function UserPageValidators({
  profile,
}: {
  readonly profile: ApiIdentity;
}) {
  const locale = useBrowserLocale();
  const name = identityName(profile);
  const summary = useIdentityChainSummary(profile);
  const list =
    summary.validators.data?.validators.map((v) => ({
      ...v,
      id: `${v.wallet}-${v.code}`,
    })) ?? [];
  const principal = profile.chain_id ?? summary.chainIdentity?.principalId;
  const data = summary.validators.data;
  const current =
    summary.ready &&
    readsChain() &&
    !summary.validators.isError &&
    data &&
    "principal" in data &&
    data.principal === principal?.toLowerCase() ? (
      <ValidatorList
        name={name}
        list={data.validators.map((v) => ({ ...v, id: v.keyId }))}
        representative={
          data.seat?.wallet
            ? shortWallet(data.seat.wallet)
            : data.seat && t(locale, "identityPage.validators.account")
        }
      />
    ) : null;
  const fallback = (
    <Overview>
      {current ?? validatorsState({ summary, name, locale }) ?? (
        <ValidatorList
          name={name}
          list={list}
          representative={
            summary.standsFor ? shortWallet(summary.standsFor) : null
          }
        />
      )}
    </Overview>
  );
  const matches =
    !profile.chain_id ||
    profile.chain_id.toLowerCase() ===
      summary.chainIdentity?.principalId.toLowerCase();
  const safeFallback =
    matches || !readsChain() || !summary.ready ? fallback : null;
  return (
    <div className="tw-space-y-6" data-identity-tab="validators">
      {summary.ready &&
      readsChain() &&
      principal &&
      /^0x(?!0{64}$)[0-9a-f]{64}$/i.test(principal) ? (
        <Activity
          principal={principal.toLowerCase() as Hex}
          name={name}
          current={current}
          fallback={current ? fallback : safeFallback}
        />
      ) : (
        (safeFallback ?? (
          <Overview>
            <p>{t(locale, "identityPage.validators.unavailable")}</p>
          </Overview>
        ))
      )}
    </div>
  );
}
