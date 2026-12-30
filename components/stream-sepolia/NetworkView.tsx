"use client";

import { selectCountKey } from "@/i18n/count-key";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatDate } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import type { MessageKey } from "@/i18n/messages/en-US.complete";
import "@/i18n/namespaces/stream-sepolia";
import "@/i18n/namespaces/stream-sepolia-network";
import { getStreamInstance } from "@/lib/stream/instances";
import { NETWORK_VIEW_INSTANCE, readNetwork, type GovernedFunction, type NetworkState } from "@/lib/stream/network";
import { sameAddress } from "@/lib/stream/state";

import { formatCount, formatDuration, formatShare, sepoliaAddressUrl, shortAddress } from "./format";
import { CARD, LABEL } from "./OneOfOnePanel";
import { StreamIdentity } from "./StreamIdentity";
import { StreamLoading } from "./StreamLoading";

const LINK = "tw-text-primary-300 tw-underline tw-underline-offset-4 hover:tw-text-primary-400";
// A minimum width: on a phone the table scrolls sideways in its card instead of crushing its columns.
const TABLE = "tw-w-full tw-min-w-[36rem] tw-border-collapse tw-text-left tw-text-sm";
const TH = "tw-border-0 tw-border-b tw-border-solid tw-border-white/[0.07] tw-px-2 tw-py-2 tw-text-xs tw-font-semibold tw-text-iron-400";
const TD = "tw-border-0 tw-border-b tw-border-solid tw-border-white/[0.05] tw-px-2 tw-py-2 tw-align-top tw-text-iron-100";
const MONO = "tw-break-all tw-font-mono tw-text-xs tw-text-iron-200";

/** Status colors; the status is always spelled out in words too. */
const GOOD = "tw-text-emerald-400";
const WARN = "tw-text-amber-400";

/** The access manager's public role: anyone may call. */
const PUBLIC_ROLE = 2n ** 64n - 1n;

function ContractLink({ address, name }: { readonly address: string; readonly name?: string | undefined }) {
  return (
    <a href={sepoliaAddressUrl(address)} target="_blank" rel="noreferrer" className={LINK} title={address}>
      {name ? `${name} (${shortAddress(address)})` : shortAddress(address)}
    </a>
  );
}

/** A wait in seconds, in whole days or hours when it is one ("7 days"), else as a duration. */
function waitText(seconds: number | bigint, locale: SupportedLocale): string {
  const value = Number(seconds);
  if (value === 0) return t(locale, "streamSepolia.network.wait.none");
  if (value % 86_400 === 0) {
    const days = value / 86_400;
    return t(locale, selectCountKey(locale, days, { one: "streamSepolia.network.wait.day", other: "streamSepolia.network.wait.days", few: "dateCountdown.days.few" }), { count: formatCount(days, locale) });
  }
  if (value % 3_600 === 0) {
    const hours = value / 3_600;
    return t(locale, selectCountKey(locale, hours, { one: "streamSepolia.network.wait.hour", other: "streamSepolia.network.wait.hours", few: "dateCountdown.hours.few" }), { count: formatCount(hours, locale) });
  }
  return formatDuration(value, locale);
}

function dateText(unixSeconds: number | bigint, locale: SupportedLocale): string {
  return formatDate(locale, new Date(Number(unixSeconds) * 1000), { dateStyle: "medium", timeStyle: "short" });
}

/** A rate out of 100,000 as a percentage (6,529 -> "6.529%"). */
function rateText(outOf100k: number, locale: SupportedLocale): string {
  return formatShare(outOf100k / 1_000, locale);
}

function Section({ id, title, lead, children }: { readonly id: string; readonly title: string; readonly lead?: string; readonly children: ReactNode }) {
  return (
    <section aria-labelledby={id} className={`${CARD} tw-flex tw-min-w-0 tw-flex-col tw-gap-3`}>
      <h2 id={id} className="tw-m-0 tw-text-lg tw-font-semibold tw-text-iron-50">
        {title}
      </h2>
      {lead ? <p className="tw-m-0 tw-text-sm tw-leading-6 tw-text-iron-400">{lead}</p> : null}
      {children}
    </section>
  );
}

function Facts({ children }: { readonly children: ReactNode }) {
  // Term above value on a phone; side by side from sm.
  return <dl className="tw-m-0 tw-grid tw-grid-cols-1 tw-gap-x-4 tw-gap-y-1 tw-text-sm sm:tw-grid-cols-[minmax(0,14rem)_minmax(0,1fr)] sm:tw-gap-y-2">{children}</dl>;
}

function Row({ term, children }: { readonly term: string; readonly children: ReactNode }) {
  return (
    <div className="tw-contents">
      <dt className="tw-text-iron-500">{term}</dt>
      <dd className="tw-m-0 tw-mb-2 tw-min-w-0 tw-break-words tw-text-iron-100 sm:tw-mb-0">{children}</dd>
    </div>
  );
}

/** A table that scrolls sideways inside its card on a narrow screen, never the page. */
function Table({ caption, head, children }: { readonly caption: string; readonly head: readonly string[]; readonly children: ReactNode }) {
  return (
    <div className="tw-min-w-0 tw-overflow-x-auto">
      <table className={TABLE}>
        <caption className="tw-sr-only">{caption}</caption>
        <thead>
          <tr>
            {head.map((label) => (
              <th key={label} scope="col" className={TH}>
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function Flag({ on, onKey, offKey, warnWhenOn }: { readonly on: boolean; readonly onKey: MessageKey; readonly offKey: MessageKey; readonly warnWhenOn: boolean }) {
  const locale = useBrowserLocale();
  const warn = on === warnWhenOn;
  return <span className={warn ? WARN : GOOD}>{t(locale, on ? onKey : offKey)}</span>;
}

function Overview({ state }: { readonly state: NetworkState }) {
  const locale = useBrowserLocale();
  return (
    <Section id="network-overview" title={t(locale, "streamSepolia.network.overview.title")}>
      <Facts>
        <Row term={t(locale, "streamSepolia.network.overview.network")}>
          <span className="tw-flex tw-flex-wrap tw-items-center tw-gap-2">
            <StreamIdentity address={state.network} />
            <span className={state.networkUnchanged ? GOOD : WARN}>
              {t(locale, state.networkUnchanged ? "streamSepolia.network.asAtGenesis" : "streamSepolia.network.changedSinceGenesis")}
            </span>
          </span>
        </Row>
        <Row term={t(locale, "streamSepolia.network.overview.pendingNetwork")}>
          {state.pendingNetwork ? <StreamIdentity address={state.pendingNetwork} /> : t(locale, "streamSepolia.network.none")}
        </Row>
        <Row term={t(locale, "streamSepolia.network.overview.accessManager")}>
          <ContractLink address={state.accessManager} />
        </Row>
        <Row term={t(locale, "streamSepolia.network.overview.museum")}>
          <ContractLink address={state.museum} />
        </Row>
        <Row term={t(locale, "streamSepolia.network.overview.readAt")}>{dateText(state.readAt, locale)}</Row>
      </Facts>
    </Section>
  );
}

function Sales({ state }: { readonly state: NetworkState }) {
  const locale = useBrowserLocale();
  const a = getStreamInstance().addresses;
  const pauses = [
    { key: "englishAuction", label: "streamSepolia.network.sales.englishAuction", name: "EnglishAuction", address: a.englishAuction, paused: state.paused.englishAuction },
    { key: "editionAuction", label: "streamSepolia.network.sales.editionAuction", name: "UniformEditionAuction", address: a.editionAuction, paused: state.paused.editionAuction },
    {
      key: "independentEditionAuction",
      label: "streamSepolia.network.sales.independentEditionAuction",
      name: "IndependentEditionAuction",
      address: a.independentEditionAuction,
      paused: state.paused.independentEditionAuction,
    },
  ] as const;
  return (
    <Section id="network-sales" title={t(locale, "streamSepolia.network.sales.title")} lead={t(locale, "streamSepolia.network.sales.lead")}>
      <Facts>
        {pauses.map((entry) => (
          <Row key={entry.key} term={t(locale, entry.label)}>
            <span className="tw-flex tw-flex-wrap tw-gap-2">
              <Flag on={entry.paused} onKey="streamSepolia.network.paused" offKey="streamSepolia.network.open" warnWhenOn />
              <ContractLink address={entry.address} name={entry.name} />
            </span>
          </Row>
        ))}
        <Row term={t(locale, "streamSepolia.network.sales.englishMints")}>
          <Flag on={state.minters.englishAuctionOnStream} onKey="streamSepolia.network.yes" offKey="streamSepolia.network.no" warnWhenOn={false} />
        </Row>
        <Row term={t(locale, "streamSepolia.network.sales.editionMints")}>
          <Flag on={state.minters.editionAuctionOnEditions} onKey="streamSepolia.network.yes" offKey="streamSepolia.network.no" warnWhenOn={false} />
        </Row>
      </Facts>
    </Section>
  );
}

const PRODUCT_KEYS: Record<NetworkState["economics"][number]["product"], MessageKey> = {
  stream: "streamSepolia.network.product.stream",
  editions: "streamSepolia.network.product.editions",
  independent: "streamSepolia.network.product.independent",
};

function Economics({ state }: { readonly state: NetworkState }) {
  const locale = useBrowserLocale();
  return (
    <Section id="network-economics" title={t(locale, "streamSepolia.network.economics.title")} lead={t(locale, "streamSepolia.network.economics.lead")}>
      <Table
        caption={t(locale, "streamSepolia.network.economics.title")}
        head={[
          t(locale, "streamSepolia.network.col.product"),
          t(locale, "streamSepolia.network.col.feeRecipient"),
          t(locale, "streamSepolia.network.col.feeShare"),
          t(locale, "streamSepolia.network.col.royaltyRate"),
        ]}
      >
        {state.economics.map((terms) => (
          <tr key={terms.product}>
            <th scope="row" className={`${TD} tw-font-normal`}>
              {t(locale, PRODUCT_KEYS[terms.product])}
            </th>
            <td className={TD}>
              <ContractLink address={terms.feeRecipient} />
            </td>
            <td className={TD}>{rateText(terms.feeShare, locale)}</td>
            <td className={TD}>{rateText(terms.royaltyRate, locale)}</td>
          </tr>
        ))}
      </Table>
    </Section>
  );
}

function Modules({ state }: { readonly state: NetworkState }) {
  const locale = useBrowserLocale();
  const now = Number(state.readAt);
  return (
    <Section id="network-modules" title={t(locale, "streamSepolia.network.modules.title")} lead={t(locale, "streamSepolia.network.modules.lead")}>
      <Table
        caption={t(locale, "streamSepolia.network.modules.title")}
        head={[
          t(locale, "streamSepolia.network.col.contract"),
          t(locale, "streamSepolia.network.col.slot"),
          t(locale, "streamSepolia.network.col.module"),
          t(locale, "streamSepolia.network.col.pending"),
        ]}
      >
        {state.modules.map((slot) => (
          <tr key={`${slot.on}:${slot.slot}`}>
            <td className={TD}>
              <ContractLink address={slot.address} name={slot.on} />
            </td>
            <th scope="row" className={`${TD} tw-font-normal`}>
              <span className={MONO}>{slot.slot}</span>
            </th>
            <td className={TD}>{slot.module ? <ContractLink address={slot.module} /> : t(locale, "streamSepolia.network.emptySlot")}</td>
            <td className={TD}>
              {slot.pending ? (
                <span className="tw-flex tw-flex-col tw-gap-1">
                  <ContractLink address={slot.pending.module} />
                  <span className={slot.pending.readyAt <= now ? WARN : "tw-text-iron-400"}>
                    {slot.pending.readyAt <= now
                      ? t(locale, "streamSepolia.network.readyNow")
                      : t(locale, "streamSepolia.network.readyAt", { date: dateText(slot.pending.readyAt, locale) })}
                  </span>
                </span>
              ) : (
                t(locale, "streamSepolia.network.none")
              )}
            </td>
          </tr>
        ))}
      </Table>
      <h3 className={LABEL}>{t(locale, "streamSepolia.network.modules.delays")}</h3>
      <Facts>
        {state.moduleDelays.map((delay) => (
          <Row key={delay.on} term={delay.on}>
            {waitText(delay.seconds, locale)}
          </Row>
        ))}
      </Facts>
    </Section>
  );
}

function Settings({ state }: { readonly state: NetworkState }) {
  const locale = useBrowserLocale();
  return (
    <Section id="network-settings" title={t(locale, "streamSepolia.network.settings.title")} lead={t(locale, "streamSepolia.network.settings.lead")}>
      <Table
        caption={t(locale, "streamSepolia.network.settings.title")}
        head={[
          t(locale, "streamSepolia.network.col.contract"),
          t(locale, "streamSepolia.network.col.setting"),
          t(locale, "streamSepolia.network.col.now"),
          t(locale, "streamSepolia.network.col.atGenesis"),
        ]}
      >
        {state.settings.map((setting) => (
          <tr key={`${setting.contract}:${setting.getter}`}>
            <td className={TD}>
              <ContractLink address={setting.address} name={setting.contract} />
            </td>
            <th scope="row" className={`${TD} tw-font-normal`}>
              <span className={MONO}>{setting.getter}</span>
            </th>
            <td className={TD}>
              <span className="tw-flex tw-flex-col tw-gap-1">
                <span>{setting.now === null ? t(locale, "streamSepolia.network.unreadable") : waitText(setting.now, locale)}</span>
                {setting.changed ? <span className={WARN}>{t(locale, "streamSepolia.network.changedSinceGenesis")}</span> : null}
              </span>
            </td>
            <td className={TD}>{waitText(setting.atGenesis, locale)}</td>
          </tr>
        ))}
      </Table>
    </Section>
  );
}

function Scheduled({ state }: { readonly state: NetworkState }) {
  const locale = useBrowserLocale();
  return (
    <Section id="network-scheduled" title={t(locale, "streamSepolia.network.scheduled.title")} lead={t(locale, "streamSepolia.network.scheduled.lead")}>
      {state.scheduled.length === 0 ? (
        <p className="tw-m-0 tw-text-sm tw-text-iron-300">{t(locale, "streamSepolia.network.scheduled.empty")}</p>
      ) : (
        <Table
          caption={t(locale, "streamSepolia.network.scheduled.title")}
          head={[
            t(locale, "streamSepolia.network.col.call"),
            t(locale, "streamSepolia.network.col.target"),
            t(locale, "streamSepolia.network.col.caller"),
            t(locale, "streamSepolia.network.col.executable"),
          ]}
        >
          {state.scheduled.map((call) => (
            <tr key={call.operationId}>
              <th scope="row" className={`${TD} tw-font-normal`}>
                <span className={MONO} title={call.data}>
                  {call.what ?? t(locale, "streamSepolia.network.scheduled.unknownCall", { selector: call.data.slice(0, 10) })}
                </span>
              </th>
              <td className={TD}>
                <ContractLink address={call.target} />
              </td>
              <td className={TD}>
                <StreamIdentity address={call.caller} />
              </td>
              <td className={TD}>
                <span className="tw-flex tw-flex-col tw-gap-1">
                  <span>{dateText(call.executableAt, locale)}</span>
                  <span className={call.ready ? WARN : "tw-text-iron-400"}>
                    {t(locale, call.ready ? "streamSepolia.network.readyNow" : "streamSepolia.network.waiting")}
                  </span>
                </span>
              </td>
            </tr>
          ))}
        </Table>
      )}
    </Section>
  );
}

function holderName(holder: { readonly account: string; readonly label: string }, network: string, locale: SupportedLocale): string {
  if (sameAddress(holder.account, network)) return t(locale, "streamSepolia.network.roles.theNetwork");
  if (sameAddress(holder.account, getStreamInstance().addresses.openGate)) return t(locale, "streamSepolia.network.roles.openGate");
  return holder.label || t(locale, "streamSepolia.network.roles.grantedLater");
}

function Roles({ state }: { readonly state: NetworkState }) {
  const locale = useBrowserLocale();
  return (
    <Section id="network-roles" title={t(locale, "streamSepolia.network.roles.title")} lead={t(locale, "streamSepolia.network.roles.lead")}>
      <Table
        caption={t(locale, "streamSepolia.network.roles.title")}
        head={[
          t(locale, "streamSepolia.network.col.role"),
          t(locale, "streamSepolia.network.col.wait"),
          t(locale, "streamSepolia.network.col.holders"),
        ]}
      >
        {state.roles.map((role) => (
          <tr key={role.id.toString()}>
            <th scope="row" className={`${TD} tw-font-normal`}>
              <span className={MONO}>{role.name}</span>{" "}
              <span className="tw-text-xs tw-text-iron-500">{t(locale, "streamSepolia.network.roles.id", { id: role.id.toString() })}</span>
            </th>
            <td className={TD}>{waitText(role.executionDelay, locale)}</td>
            <td className={TD}>
              {role.holders.length === 0 ? (
                <span className="tw-text-iron-400">{t(locale, "streamSepolia.network.roles.noHolders")}</span>
              ) : (
                <ul className="tw-m-0 tw-flex tw-list-none tw-flex-col tw-gap-1 tw-p-0">
                  {role.holders.map((holder) => (
                    <li key={holder.account} className="tw-flex tw-flex-wrap tw-items-center tw-gap-2">
                      <StreamIdentity address={holder.account} />
                      <span className="tw-text-xs tw-text-iron-400">{holderName(holder, state.network, locale)}</span>
                      {holder.executionDelay !== role.executionDelay ? (
                        <span className="tw-text-xs tw-text-iron-400">
                          {t(locale, "streamSepolia.network.roles.ownWait", { wait: waitText(holder.executionDelay, locale) })}
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </td>
          </tr>
        ))}
      </Table>
    </Section>
  );
}

function roleNowText(fn: GovernedFunction, state: NetworkState, locale: SupportedLocale): string {
  if (fn.roleIdNow === PUBLIC_ROLE) return t(locale, "streamSepolia.network.functions.anyone");
  const role = state.roles.find((entry) => entry.id === fn.roleIdNow);
  return role ? role.name : t(locale, "streamSepolia.network.roles.id", { id: fn.roleIdNow.toString() });
}

function Functions({ state }: { readonly state: NetworkState }) {
  const locale = useBrowserLocale();
  const groups = new Map<string, GovernedFunction[]>();
  for (const fn of state.functions) groups.set(fn.contract, [...(groups.get(fn.contract) ?? []), fn]);
  const changed = state.functions.filter((fn) => !fn.unchanged).length;
  return (
    <Section id="network-functions" title={t(locale, "streamSepolia.network.functions.title")} lead={t(locale, "streamSepolia.network.functions.lead")}>
      <p className={`tw-m-0 tw-text-sm ${changed === 0 ? GOOD : WARN}`}>
        {changed === 0
          ? t(locale, "streamSepolia.network.functions.allUnchanged", { count: formatCount(state.functions.length, locale) })
          : t(locale, "streamSepolia.network.functions.someChanged", { count: formatCount(changed, locale) })}
      </p>
      <div className="tw-flex tw-flex-col tw-gap-2">
        {[...groups.entries()].map(([contract, fns]) => (
          <details key={contract} className="tw-rounded-lg tw-border tw-border-solid tw-border-white/[0.07] tw-px-3 tw-py-2">
            <summary className="tw-cursor-pointer tw-text-sm tw-text-iron-100">
              {t(locale, "streamSepolia.network.functions.group", { contract, count: formatCount(fns.length, locale) })}
            </summary>
            <div className="tw-mt-2 tw-flex tw-flex-col tw-gap-2">
              <ContractLink address={fns[0]?.address ?? ""} name={contract} />
              <Table
                caption={t(locale, "streamSepolia.network.functions.caption", { contract })}
                head={[
                  t(locale, "streamSepolia.network.col.function"),
                  t(locale, "streamSepolia.network.col.role"),
                  t(locale, "streamSepolia.network.col.wait"),
                ]}
              >
                {fns.map((fn) => (
                  <tr key={fn.signature}>
                    <th scope="row" className={`${TD} tw-font-normal`}>
                      <span className={MONO}>{fn.signature}</span>
                      {fn.note ? <span className="tw-mt-1 tw-block tw-text-xs tw-text-iron-400">{fn.note}</span> : null}
                    </th>
                    <td className={TD}>
                      <span className="tw-flex tw-flex-col tw-gap-1">
                        <span className={MONO}>{roleNowText(fn, state, locale)}</span>
                        {fn.unchanged ? null : (
                          <span className={`tw-text-xs ${WARN}`}>{t(locale, "streamSepolia.network.functions.wasRole", { role: fn.role })}</span>
                        )}
                      </span>
                    </td>
                    <td className={TD}>{waitText(fn.delay, locale)}</td>
                  </tr>
                ))}
              </Table>
            </div>
          </details>
        ))}
      </div>
    </Section>
  );
}

/**
 * The network view: how the current test instance is governed, read live from
 * Sepolia. It only reads; nothing on it sends a transaction.
 */
export function NetworkView() {
  const locale = useBrowserLocale();
  const instance = getStreamInstance();
  const supported = instance.name === NETWORK_VIEW_INSTANCE;
  const network = useQuery({
    queryKey: [QueryKey.STREAM_SEPOLIA, instance.name, "network"],
    queryFn: () => readNetwork(),
    enabled: supported,
    refetchInterval: 60_000,
  });
  let body: ReactNode;
  if (!supported) {
    body = <p className="tw-m-0 tw-text-sm tw-text-iron-300">{t(locale, "streamSepolia.network.otherInstance", { name: NETWORK_VIEW_INSTANCE })}</p>;
  } else if (network.data) {
    const state = network.data;
    body = (
      <div className="tw-flex tw-min-w-0 tw-flex-col tw-gap-6">
        <Overview state={state} />
        <Scheduled state={state} />
        <Sales state={state} />
        <Economics state={state} />
        <Modules state={state} />
        <Settings state={state} />
        <Roles state={state} />
        <Functions state={state} />
      </div>
    );
  } else if (network.isError) {
    body = (
      <div className="tw-flex tw-flex-col tw-items-start tw-gap-3">
        <p role="alert" className="tw-m-0 tw-text-sm tw-text-iron-300">
          {t(locale, "streamSepolia.loadError")}
        </p>
        <button
          type="button"
          onClick={() => void network.refetch()}
          className="tw-rounded-lg tw-border tw-border-solid tw-border-white/10 tw-bg-iron-900 tw-px-3 tw-py-2 tw-text-sm tw-text-iron-100 hover:tw-bg-iron-800"
        >
          {t(locale, "streamSepolia.retry")}
        </button>
      </div>
    );
  } else {
    body = <StreamLoading onRetry={() => void network.refetch()} />;
  }
  return (
    <div className="tw-flex tw-min-w-0 tw-flex-col tw-gap-8">
      <header className="tw-flex tw-flex-col tw-gap-3">
        <h1 className="tw-m-0 tw-text-3xl tw-font-semibold tw-text-iron-50">{t(locale, "streamSepolia.network.title")}</h1>
        <p className="tw-m-0 tw-max-w-3xl tw-text-base tw-leading-7 tw-text-iron-300">
          {t(locale, "streamSepolia.network.lead", { name: NETWORK_VIEW_INSTANCE })}
        </p>
      </header>
      {body}
    </div>
  );
}
