"use client";

import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChainGatewayError } from "@/lib/chain-identity/gateway";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger, formatUtcDateTime, formatList } from "@/i18n/format";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import { unitsToDecimal } from "@/lib/identity-page/chainValues";
import { formatMoney } from "@/lib/identity-page/formatMoney";
import {
  readDayRoster,
  readValidatorDays,
  unsupported,
  UTC_DAY,
  type ValidatorSnapshot,
  type ValidatorKey,
} from "@/lib/identity-page/validatorActivity";
import { weekdayDate } from "@/lib/identity-page/weekdayDate";
import { shortWallet } from "./IdentityRing";
import {
  IdentityFact,
  IdentitySection,
  IDENTITY_CARD_CLASS,
  ChainReadState,
} from "./identityPageUi";

const text = "tw-m-0 tw-text-sm tw-leading-6 tw-text-iron-300";
const row =
  "tw-space-y-3 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-pt-4";
type Props = {
  readonly record: ValidatorSnapshot;
  readonly cache: readonly unknown[];
  readonly refresh: () => void;
};
type Days = Awaited<ReturnType<typeof readValidatorDays>>;

function Awards({ item }: { readonly item: ValidatorKey }) {
  const locale = useBrowserLocale();
  const awards = item.awards;
  const amount = (raw: string) => formatMoney(locale, unitsToDecimal(raw, 18));
  const date = (day: number) => weekdayDate(locale, day * UTC_DAY);
  const status =
    item.status === "dropped"
      ? "identityPage.validators.dropped"
      : "identityPage.validators.inactive";
  return (
    <div className={row}>
      <h3 className="tw-m-0 tw-flex tw-flex-wrap tw-items-center tw-gap-2 tw-text-sm tw-font-medium tw-text-iron-100">
        <span className="tw-font-mono">{item.code}</span>
        <span className="tw-text-iron-400">
          {item.wallet
            ? shortWallet(item.wallet)
            : t(locale, "identityPage.validators.account")}
        </span>
        {!item.running && <span>{t(locale, status)}</span>}
      </h3>
      {awards ? (
        <dl className="tw-m-0 tw-grid tw-grid-cols-1 tw-gap-3 sm:tw-grid-cols-2">
          <IdentityFact label={t(locale, "identityPage.validators.lastAmount")}>
            {amount(awards.lastAmount)}
          </IdentityFact>
          <IdentityFact label={t(locale, "identityPage.validators.vesting")}>
            {amount(awards.vesting)}
          </IdentityFact>
          <IdentityFact label={t(locale, "identityPage.validators.lastDay")}>
            {date(awards.lastDay)}
          </IdentityFact>
          <IdentityFact label={t(locale, "identityPage.validators.settled")}>
            {date(awards.settledDay)}
          </IdentityFact>
        </dl>
      ) : (
        <p className={text}>{t(locale, "identityPage.validators.noAward")}</p>
      )}
    </div>
  );
}

function Coverage({ data }: { readonly data: Days }) {
  const locale = useBrowserLocale();
  const date = (d: number) => weekdayDate(locale, d * UTC_DAY);
  const dates = (ds: number[]) =>
    ds.length
      ? formatList(locale, ds.map(date), { type: "unit" })
      : t(locale, "identityPage.validators.noDates");
  if (!data.held)
    return (
      <p className={text}>{t(locale, "identityPage.validators.noDays")}</p>
    );
  return (
    <>
      <p className={text}>
        {t(locale, "identityPage.validators.range", {
          from: date(data.held.from),
          to: date(data.held.to),
        })}
      </p>
      {(data.held.from > data.from || data.held.to < data.to) && (
        <p className={text}>
          {t(locale, "identityPage.validators.partial", {
            from: date(data.from),
            to: date(data.to),
          })}
        </p>
      )}
      {data.gaps.length > 0 && (
        <p className={text}>
          {t(locale, "identityPage.validators.gaps", {
            dates: dates(data.gaps),
          })}
        </p>
      )}
      <p className={text}>{t(locale, "identityPage.validators.explanation")}</p>
      {data.keys.map((k) =>
        k.listed === 0 ? (
          <p className={`${text} ${row}`} key={k.keyId}>
            <span className="tw-mr-3 tw-font-mono">{k.code}</span>
            {t(locale, "identityPage.validators.noList")}
          </p>
        ) : (
          <details className={row} key={k.keyId}>
            <summary className="tw-min-h-11 tw-cursor-pointer tw-rounded tw-text-sm tw-leading-6 tw-text-iron-100 focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400">
              <span className="tw-mr-3 tw-font-mono">{k.code}</span>
              {t(locale, "identityPage.validators.record", {
                signed: formatInteger(locale, k.signed.length),
                missed: formatInteger(locale, k.missed.length),
              })}
            </summary>
            <dl className="tw-m-0 tw-space-y-3">
              <IdentityFact label={t(locale, "identityPage.validators.signed")}>
                {dates(k.signed)}
              </IdentityFact>
              <IdentityFact label={t(locale, "identityPage.validators.missed")}>
                {dates(k.missed)}
              </IdentityFact>
            </dl>
          </details>
        )
      )}
    </>
  );
}

export function useValidatorRetry(
  success: boolean,
  retry: () => void,
  target: string
) {
  const requested = useRef(false);
  useEffect(() => {
    if (!success || !requested.current) return;
    requested.current = false;
    if (document.activeElement === document.body)
      document.getElementById(target)?.focus();
  }, [success, target]);
  return () => {
    const active = document.activeElement;
    requested.current =
      active instanceof HTMLButtonElement && active.matches(":focus-visible");
    retry();
  };
}

export function RefreshWarning() {
  const locale = useBrowserLocale();
  return (
    <p className={text} role="status">
      {t(locale, "identityPage.validators.refreshError")}
    </p>
  );
}

function ReadStatus({
  error,
  retry,
  unavailable,
}: {
  readonly error: unknown;
  readonly retry: () => void;
  readonly unavailable: string;
}) {
  if (unsupported(error)) return <p className={text}>{unavailable}</p>;
  return (
    <ChainReadState
      state={error !== null ? "error" : "reading"}
      onRetry={retry}
    />
  );
}

export default function ValidatorDetails({ record, cache, refresh }: Props) {
  const locale = useBrowserLocale();
  // A new snapshot height alone must not close the dates someone is reading.
  // The days route is not height-pinned. Reuse only the same identity's keys.
  const scope = JSON.stringify([
    ...cache,
    record.read.network,
    record.keys.map((k) => [k.keyId, k.code, k.status, k.wallet]),
  ]);
  const options = { staleTime: 60000, retry: false };
  const roster = useQuery({
    ...options,
    queryKey: [...cache, "roster", scope, record.read.height],
    queryFn: async ({ signal }) => ({
      ...(await readDayRoster(record, signal)),
      scope,
    }),
    placeholderData: (previous) =>
      previous?.scope === scope && previous.day === record.day
        ? previous
        : undefined,
  });
  const days = useQuery({
    ...options,
    queryKey: [...cache, "days", scope],
    queryFn: ({ signal }) => readValidatorDays(record, signal),
    refetchInterval: 300000,
  });
  const retryRoster = useValidatorRetry(
    roster.isSuccess,
    () => {
      if (
        roster.error instanceof ChainGatewayError &&
        roster.error.status === 409
      )
        refresh();
      else void roster.refetch();
    },
    "validator-roster-result"
  );
  const retryDays = useValidatorRetry(
    days.isSuccess,
    () => void days.refetch(),
    "validator-days-result"
  );
  return (
    <>
      <IdentitySection
        id="validator-list"
        heading={t(locale, "identityPage.validators.roster", {
          date: weekdayDate(locale, record.day * UTC_DAY),
        })}
      >
        <div className={`${IDENTITY_CARD_CLASS} tw-space-y-2`}>
          <p className={text}>
            {t(locale, "identityPage.validators.snapshot", {
              time: formatUtcDateTime(locale, record.read.time),
            })}
          </p>
          {roster.data && roster.isError && <RefreshWarning />}
          {roster.data ? (
            <>
              <p
                tabIndex={-1}
                id="validator-roster-result"
                className={`${text} tw-scroll-mt-24 focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400`}
              >
                {roster.data.codes.length
                  ? t(locale, "identityPage.validators.listed", {
                      codes: formatList(locale, roster.data.codes),
                    })
                  : t(locale, "identityPage.validators.notListed")}
              </p>
              {roster.data.kept && (
                <p className={text}>
                  {t(locale, "identityPage.validators.kept")}
                </p>
              )}
            </>
          ) : (
            <ReadStatus
              error={roster.error}
              retry={retryRoster}
              unavailable={t(locale, "identityPage.validators.noRoster")}
            />
          )}
        </div>
      </IdentitySection>
      <IdentitySection
        id="validator-awards"
        heading={t(locale, "identityPage.validators.awards")}
      >
        <div className={`${IDENTITY_CARD_CLASS} tw-space-y-4`}>
          <p className={text}>{t(locale, "identityPage.validators.units")}</p>
          {record.keys.map((k) => (
            <Awards key={k.keyId} item={k} />
          ))}
        </div>
      </IdentitySection>
      <IdentitySection
        id="validator-days"
        heading={t(locale, "identityPage.validators.days")}
      >
        <div className={`${IDENTITY_CARD_CLASS} tw-space-y-4`}>
          {days.data && days.isError && <RefreshWarning />}
          {days.data ? (
            <div
              id="validator-days-result"
              tabIndex={-1}
              className="tw-scroll-mt-24 tw-space-y-4 focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
            >
              <Coverage data={days.data} />
            </div>
          ) : (
            <ReadStatus
              error={days.error}
              retry={retryDays}
              unavailable={t(locale, "identityPage.validators.noDays")}
            />
          )}
        </div>
      </IdentitySection>
    </>
  );
}
