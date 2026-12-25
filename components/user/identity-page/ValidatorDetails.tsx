"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { ChevronDownIcon } from "@heroicons/react/24/outline";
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
import { shortWallet } from "./shortWallet";
import {
  IdentitySection,
  IDENTITY_CARD_BASE_CLASS,
  ChainReadState,
} from "./identityPageUi";

const text =
  "tw-m-0 tw-text-pretty tw-text-sm tw-leading-[1.375rem] tw-text-iron-400";
const keyText = "tw-m-0 tw-text-sm tw-leading-[1.375rem] tw-text-iron-300";
const label = "tw-text-xs tw-font-medium tw-text-iron-500";
const code = "tw-font-semibold tw-tabular-nums tw-text-iron-300";

export function ValidatorSection({
  id,
  heading,
  children,
  className = "tw-space-y-4",
}: {
  readonly id: string;
  readonly heading: string;
  readonly children: ReactNode;
  readonly className?: string;
}) {
  return (
    <IdentitySection
      id={id}
      heading={heading}
      headingClassName="tw-min-h-11 tw-leading-7 tw-tracking-tight"
    >
      <div
        className={`${IDENTITY_CARD_BASE_CLASS} tw-px-[min(1rem,8cqw)] ${className}`}
      >
        {children}
      </div>
    </IdentitySection>
  );
}

export function ValidatorTableScroll({
  children,
}: {
  readonly children: ReactNode;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const viewport = scroller.current;
    const table = viewport?.querySelector("table");
    if (!viewport || !table) return;

    // Fade only the edges that conceal more data. Focus the named table
    // itself so a table that already fits adds no extra keyboard stop.
    const update = () => {
      const frame = viewport.getBoundingClientRect();
      const bounds = table.getBoundingClientRect();
      const start = frame.left - bounds.left > 1 ? "20px" : "0";
      const end = bounds.right - frame.right > 1 ? "calc(100% - 20px)" : "100%";
      const scrollable = bounds.width > frame.width + 1;
      const tabIndex = scrollable ? 0 : -1;
      if (table.tabIndex !== tabIndex) table.tabIndex = tabIndex;
      viewport.style.maskImage = scrollable
        ? `linear-gradient(to right, transparent, black ${start}, black ${end}, transparent)`
        : "";
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.target !== table ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        table.tabIndex < 0
      )
        return;
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        viewport.scrollBy({ left: event.key === "ArrowRight" ? 40 : -40 });
      }
    };
    const observer =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    observer?.observe(viewport);
    observer?.observe(table);
    viewport.addEventListener("scroll", update, { passive: true });
    table.addEventListener("keydown", onKeyDown);
    update();
    return () => {
      observer?.disconnect();
      viewport.removeEventListener("scroll", update);
      table.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  return (
    <div
      ref={scroller}
      className="tw-no-scrollbar tw-overflow-x-auto tw-overscroll-x-contain tw-whitespace-nowrap has-[:focus-visible]:tw-outline has-[:focus-visible]:tw-outline-2 has-[:focus-visible]:-tw-outline-offset-2 has-[:focus-visible]:tw-outline-primary-400"
    >
      {children}
    </div>
  );
}

type Props = {
  readonly record: ValidatorSnapshot;
  readonly cache: readonly unknown[];
  readonly refresh: () => void;
};
type Days = Awaited<ReturnType<typeof readValidatorDays>>;

const awardsSectionId = "validator-awards";
const awardFields = ["lastAmount", "vesting", "lastDay", "settled"] as const;
const amountStyle =
  "tw-inline-block tw-tracking-tight @[18rem]:tw-text-lg @2xl:tw-min-w-[7rem] @2xl:tw-text-sm @4xl:tw-min-w-[8.5rem] @4xl:tw-text-lg";
const awardStyle = {
  lastAmount: `${amountStyle} tw-font-semibold tw-text-iron-100`,
  vesting: `${amountStyle} tw-font-medium tw-text-iron-300`,
  lastDay: "",
  settled: "",
};

function Awards({ items }: { readonly items: readonly ValidatorKey[] }) {
  const locale = useBrowserLocale();
  // Keep the table, row group and cell roles explicit for WebKit when
  // the phone layout replaces native table display with blocks and grids.
  return (
    <table
      role="table"
      aria-labelledby={`${awardsSectionId}-heading`}
      className="tw-block tw-w-full tw-min-w-max tw-border-collapse tw-text-left tw-text-sm tw-tabular-nums tw-text-iron-300 @2xl:tw-table"
    >
      <thead
        role="rowgroup"
        className="tw-sr-only @2xl:tw-not-sr-only @2xl:tw-table-header-group"
      >
        <tr role="row">
          <th role="columnheader" scope="col" className="tw-p-0">
            <span className="tw-sr-only">
              {t(locale, "identityPage.validators.code")}
            </span>
          </th>
          {awardFields.map((field) => (
            <th
              key={field}
              role="columnheader"
              scope="col"
              className={`${label} tw-pb-2.5 tw-pl-8 tw-text-right tw-align-bottom`}
            >
              {t(locale, `identityPage.validators.${field}`)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody role="rowgroup" className="tw-block @2xl:tw-table-row-group">
        {items.map((item) => (
          <AwardRow key={item.keyId} item={item} />
        ))}
      </tbody>
    </table>
  );
}

function AwardRow({ item }: { readonly item: ValidatorKey }) {
  const locale = useBrowserLocale();
  const awards = item.awards;
  const amount = (raw: string) => formatMoney(locale, unitsToDecimal(raw, 18));
  const date = (day: number) => weekdayDate(locale, day * UTC_DAY);
  const status =
    item.status === "dropped"
      ? "identityPage.validators.dropped"
      : "identityPage.validators.inactive";
  const values = awards && {
    lastAmount: amount(awards.lastAmount),
    vesting: amount(awards.vesting),
    lastDay: date(awards.lastDay),
    settled: date(awards.settledDay),
  };
  return (
    <tr
      role="row"
      className="tw-grid tw-grid-cols-2 tw-gap-3 tw-border-0 tw-border-t tw-border-solid tw-border-white/[0.06] tw-py-4 last:tw-pb-0 @2xl:tw-table-row @2xl:tw-py-0"
    >
      <th
        role="rowheader"
        scope="row"
        className="tw-col-span-2 tw-p-0 tw-text-left tw-font-normal @2xl:tw-min-w-[5.5rem] @2xl:tw-py-4"
      >
        <span className={code}>{item.code}</span>
        <span className="tw-block tw-text-xs tw-text-iron-500">
          {item.wallet
            ? shortWallet(item.wallet)
            : t(locale, "identityPage.validators.account")}
        </span>
        {!item.running && <span className="tw-block">{t(locale, status)}</span>}
      </th>
      {values ? (
        awardFields.map((field) => (
          <td
            role="cell"
            key={field}
            className="tw-row-span-2 tw-grid tw-min-w-0 tw-grid-rows-subgrid tw-gap-y-1 tw-p-0 @2xl:tw-table-cell @2xl:tw-py-4 @2xl:tw-pl-8 @2xl:tw-text-right"
          >
            <span
              aria-hidden="true"
              className={`${label} tw-block @2xl:tw-hidden`}
            >
              {t(locale, `identityPage.validators.${field}`)}
            </span>
            <span className={awardStyle[field]}>{values[field]}</span>
          </td>
        ))
      ) : (
        <td
          role="cell"
          colSpan={awardFields.length}
          className="tw-col-span-2 tw-p-0 @2xl:tw-py-4 @2xl:tw-pl-8 @2xl:tw-text-right"
        >
          <p className={text}>{t(locale, "identityPage.validators.noAward")}</p>
        </td>
      )}
    </tr>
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
      <p className={keyText}>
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
      <div className="tw-divide-x-0 tw-divide-y tw-divide-solid tw-divide-white/[0.06] tw-text-sm tw-text-iron-400 tw-@container">
        {data.keys.map((k) =>
          k.listed === 0 ? (
            <p
              className="tw-m-0 tw-grid tw-min-h-[52px] tw-items-center tw-gap-x-3 tw-py-1.5 @[15rem]:tw-flex"
              key={k.keyId}
            >
              <span className={`${code} tw-shrink-0`}>{k.code}</span>
              {t(locale, "identityPage.validators.noList")}
            </p>
          ) : (
            <details
              className="tw-group/day tw-relative tw-isolate before:tw-pointer-events-none before:tw-absolute before:tw-inset-x-[max(-12px,-8cqw)] before:tw-inset-y-1 before:tw-z-[-1] before:tw-rounded-lg before:tw-bg-transparent before:tw-transition-colors before:tw-duration-150 before:tw-content-[''] desktop-hover:hover:before:tw-bg-white/[0.035] motion-reduce:before:tw-transition-none"
              key={k.keyId}
            >
              <summary className="tw-group/summary -tw-mx-1 tw-grid tw-min-h-[52px] tw-cursor-pointer tw-list-none tw-grid-cols-[minmax(0,1fr)_auto] tw-items-center tw-gap-x-3 tw-rounded tw-px-1 tw-py-1.5 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:-tw-outline-offset-2 focus-visible:tw-outline-primary-400 @[15rem]:tw-flex [&::-webkit-details-marker]:tw-hidden">
                <span
                  className={`${code} tw-shrink-0 desktop-hover:group-hover/summary:tw-text-iron-100`}
                >
                  {k.code}
                </span>
                {t(locale, "identityPage.validators.record", {
                  signed: formatInteger(locale, k.signed.length),
                  missed: formatInteger(locale, k.missed.length),
                })}
                <ChevronDownIcon
                  aria-hidden="true"
                  className="tw-col-start-2 tw-row-span-2 tw-row-start-1 tw-ml-auto tw-size-4 tw-shrink-0 group-open/day:tw-rotate-180 desktop-hover:group-hover/summary:tw-text-iron-100 motion-safe:tw-transition-transform"
                />
              </summary>
              <dl className="tw-m-0 tw-space-y-3 tw-pb-4 tw-text-iron-300">
                <div>
                  <dt className={label}>
                    {t(locale, "identityPage.validators.signed")}
                  </dt>
                  <dd className="tw-m-0 tw-mt-1">{dates(k.signed)}</dd>
                </div>
                <div>
                  <dt className={label}>
                    {t(locale, "identityPage.validators.missed")}
                  </dt>
                  <dd className="tw-m-0 tw-mt-1">{dates(k.missed)}</dd>
                </div>
              </dl>
            </details>
          )
        )}
      </div>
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
      <ValidatorSection
        id="validator-list"
        className="tw-space-y-2"
        heading={t(locale, "identityPage.validators.roster", {
          date: weekdayDate(locale, record.day * UTC_DAY),
        })}
      >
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
              className={`${keyText} tw-scroll-mt-24 tw-tabular-nums focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400`}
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
      </ValidatorSection>
      <ValidatorSection
        id={awardsSectionId}
        className="tw-space-y-4 tw-@container"
        heading={t(locale, "identityPage.validators.awards")}
      >
        <p className={text}>{t(locale, "identityPage.validators.units")}</p>
        <ValidatorTableScroll>
          <Awards items={record.keys} />
        </ValidatorTableScroll>
      </ValidatorSection>
      <ValidatorSection
        id="validator-days"
        heading={t(locale, "identityPage.validators.days")}
      >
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
      </ValidatorSection>
    </>
  );
}
