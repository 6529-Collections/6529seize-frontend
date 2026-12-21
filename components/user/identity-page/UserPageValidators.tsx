"use client";

import Image from "next/image";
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
  ValidatorSection,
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
import { ChainReadState } from "./identityPageUi";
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
      <p className="tw-m-0 tw-text-sm tw-leading-[1.375rem] tw-text-iron-300">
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
  const valueColumn = "tw-pl-1 @[15rem]:tw-pl-3 @sm:tw-pl-8";
  const count = list.length;
  const countKey =
    count === 1
      ? "identityPage.validators.count.one"
      : "identityPage.validators.count.other";
  return (
    <div className="tw-@container">
      <div className="tw-grid tw-items-center tw-gap-5 @[56rem]:tw-grid-cols-[minmax(0,4fr)_minmax(0,5fr)] @[56rem]:tw-gap-12">
        <div className="tw-grid tw-min-w-0 tw-items-center tw-gap-4 only:tw-col-span-full @[15rem]:tw-grid-cols-[auto_minmax(0,1fr)] @sm:tw-gap-x-6">
          {count > 0 && (
            <Image
              unoptimized
              src="/validator/result-rosette.svg"
              width={64}
              height={64}
              alt=""
              className="tw-hidden tw-size-16 @[15rem]:tw-block @sm:tw-row-span-2 @2xl:tw-size-20"
            />
          )}
          <p
            id="validator-count-result"
            tabIndex={-1}
            className="tw-m-0 tw-scroll-mt-24 tw-text-balance tw-text-sm tw-font-medium tw-leading-[1.375rem] tw-tracking-tight tw-text-iron-100 only:tw-col-span-full focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 @sm:tw-text-lg"
            data-validator-count={count}
          >
            {count === 0
              ? t(locale, "identityPage.validators.none", { name })
              : t(locale, countKey, {
                  name,
                  count: formatInteger(locale, count),
                })}
          </p>
          {count > 0 && (
            <dl className="tw-col-span-full tw-m-0 tw-space-y-1 tw-text-sm @sm:tw-col-start-2">
              <dt className="tw-text-pretty tw-text-iron-400">
                {t(locale, "identityPage.validators.standsFor", { name })}
              </dt>
              <dd className="tw-m-0 tw-font-semibold tw-tabular-nums tw-text-iron-100">
                {representative ??
                  t(locale, "identityPage.validators.noneStandsFor", { name })}
              </dd>
            </dl>
          )}
        </div>
        {count > 0 && (
          <div className="tw-min-w-0 tw-@container">
            <table className="tw-w-full tw-border-collapse tw-text-right tw-text-sm tw-tabular-nums tw-text-iron-300 @[15rem]:[overflow-wrap:normal]">
              <caption className="tw-sr-only">
                {t(locale, "identityPage.validators.listLabel", { name })}
              </caption>
              <thead>
                <tr className="tw-text-xs tw-text-iron-500">
                  <th
                    scope="col"
                    className="tw-pb-2.5 tw-text-left tw-font-medium"
                  >
                    {t(locale, "identityPage.validators.code")}
                  </th>
                  <th
                    scope="col"
                    className={`${valueColumn} tw-pb-2.5 tw-text-right tw-font-medium @[15rem]:tw-w-px @[15rem]:tw-whitespace-nowrap`}
                  >
                    {t(locale, "identityPage.validators.share")}
                  </th>
                  <th
                    scope="col"
                    className={`${valueColumn} tw-pb-2.5 tw-text-right tw-font-medium @sm:tw-w-px @sm:tw-whitespace-nowrap`}
                  >
                    {t(locale, "identityPage.validators.since")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {list.map((validator) => (
                  <tr
                    key={validator.id}
                    className="tw-border-0 tw-border-t tw-border-solid tw-border-white/[0.06]"
                  >
                    <th
                      scope="row"
                      className="tw-py-4 tw-text-left tw-font-semibold"
                    >
                      {validator.code}
                    </th>
                    <td
                      className={`${valueColumn} tw-py-4 tw-font-semibold tw-text-iron-100 @[15rem]:tw-whitespace-nowrap`}
                    >
                      {formatNumber(locale, validator.sharePercent / 100, {
                        style: "percent",
                        maximumFractionDigits: 2,
                      })}
                    </td>
                    <td
                      className={`${valueColumn} tw-py-4 @sm:tw-whitespace-nowrap`}
                    >
                      {validator.sinceMs === null
                        ? "—"
                        : weekdayDate(locale, validator.sinceMs)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function Overview({ children }: { readonly children: ReactNode }) {
  const locale = useBrowserLocale();
  return (
    <ValidatorSection
      id="identity-validators"
      heading={t(locale, "identityPage.validators.heading")}
    >
      {children}
    </ValidatorSection>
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
          <p className="tw-m-0 tw-text-sm tw-leading-[1.375rem] tw-text-iron-400">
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
    <div
      className="tw-space-y-7 [overflow-wrap:anywhere] sm:tw-space-y-8"
      data-identity-tab="validators"
    >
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
            <p className="tw-m-0 tw-text-sm tw-leading-[1.375rem] tw-text-iron-400">
              {t(locale, "identityPage.validators.unavailable")}
            </p>
          </Overview>
        ))
      )}
    </div>
  );
}
