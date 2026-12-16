"use client";

import type { ReactNode } from "react";
import { getAddress } from "viem";
import type { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatDecimalString, formatList, formatUtcDate } from "@/i18n/format";
import "@/i18n/namespaces/browser-wallet-network";
import { t } from "@/i18n/messages";
import type {
  NetworkProxyTdh,
  NetworkProxyTdhHolder,
  NetworkProxyTdhScope,
} from "@/lib/desktop/wallet-network/checkValues";

type Locale = ReturnType<typeof useBrowserLocale>;

const DAY_MS = 86_400_000;
/** A TDH day is a UTC day, as the 6529 Network counts them. */
const UTC_DAY: Intl.DateTimeFormatOptions = { dateStyle: "long" };

/** GrantScope.flags, as the signed scope carries them. */
const SCOPE_FLAG = {
  UNLIMITED: 1,
  NIC: 2,
  REP: 4,
  DECISIONS: 8,
  WAVE_REP: 16,
} as const;

const shortId = (id: string): string => `${id.slice(0, 6)}…${id.slice(-4)}`;

/**
 * What a grant covers, one phrase per part, read only from the signed
 * scope: all votes and ratings; or votes in every wave decision, in listed
 * waves' decisions or in listed decisions; REP in any or listed categories;
 * NIC; wave REP in any or listed waves. Listed ids are shortened; every one
 * is in full among the signed fields.
 */
export function proxyTdhScopeParts(
  locale: Locale,
  scope: NetworkProxyTdhScope
): string[] {
  const has = (flag: number): boolean => (scope.flags & flag) !== 0;
  if (has(SCOPE_FLAG.UNLIMITED)) {
    return [t(locale, "browserConnector.network.ptdh.everything")];
  }
  const ids = (
    key:
      | "browserConnector.network.ptdh.wave"
      | "browserConnector.network.ptdh.decision"
      | "browserConnector.network.ptdh.category",
    list: readonly string[]
  ): string =>
    formatList(
      locale,
      list.map((id) => t(locale, key, { id: shortId(id) }))
    );
  const parts: string[] = [];
  if (has(SCOPE_FLAG.DECISIONS)) {
    parts.push(t(locale, "browserConnector.network.ptdh.allDecisions"));
  }
  if (scope.waves.length > 0) {
    parts.push(
      t(locale, "browserConnector.network.ptdh.waves", {
        waves: ids("browserConnector.network.ptdh.wave", scope.waves),
      })
    );
  }
  if (scope.decisions.length > 0) {
    parts.push(
      t(locale, "browserConnector.network.ptdh.decisions", {
        decisions: ids(
          "browserConnector.network.ptdh.decision",
          scope.decisions
        ),
      })
    );
  }
  if (has(SCOPE_FLAG.REP)) {
    parts.push(t(locale, "browserConnector.network.ptdh.repAny"));
  }
  if (scope.categories.length > 0) {
    parts.push(
      t(locale, "browserConnector.network.ptdh.categories", {
        categories: ids(
          "browserConnector.network.ptdh.category",
          scope.categories
        ),
      })
    );
  }
  if (has(SCOPE_FLAG.NIC)) {
    parts.push(t(locale, "browserConnector.network.ptdh.nic"));
  }
  if (has(SCOPE_FLAG.WAVE_REP)) {
    parts.push(t(locale, "browserConnector.network.ptdh.waveRepAny"));
  }
  if (scope.repWaves.length > 0) {
    parts.push(
      t(locale, "browserConnector.network.ptdh.repWaves", {
        waves: ids("browserConnector.network.ptdh.wave", scope.repWaves),
      })
    );
  }
  return parts;
}

/** A row of the page's list: a label and its value. */
function Row({
  label,
  children,
}: {
  readonly label: string;
  readonly children: ReactNode;
}) {
  return (
    <div>
      <dt className="tw-text-iron-400">{label}</dt>
      {children}
    </div>
  );
}

/** A holder in full (a wallet checksummed) and the TDH it holds. */
function holderLine(locale: Locale, holder: NetworkProxyTdhHolder): string {
  const amount = formatDecimalString(locale, holder.amount.toString());
  return holder.kind === "identity"
    ? t(locale, "browserConnector.network.ptdh.identityHolder", {
        id: holder.id,
        amount,
      })
    : t(locale, "browserConnector.network.ptdh.walletHolder", {
        wallet: getAddress(holder.id),
        amount,
      });
}

const VALUE_CLASS = "tw-m-0 tw-text-iron-100";
const ID_CLASS = "tw-m-0 tw-break-all tw-font-mono tw-text-iron-100";

/**
 * A proxy TDH change, for the browser page: a grant's holders in full with
 * the TDH each holds, what it covers and the day it ends; or every grant an
 * end names, in full. Read only from the signed message.
 */
export default function BrowserWalletProxyTdh({
  locale,
  proxyTdh,
}: {
  readonly locale: Locale;
  readonly proxyTdh: NetworkProxyTdh;
}) {
  if (proxyTdh.kind === "expiry" || proxyTdh.kind === "rate") {
    return (
      <>
        <Row label={t(locale, "browserConnector.network.ptdh.grant")}>
          <dd className={ID_CLASS}>{proxyTdh.grantId}</dd>
        </Row>
        {proxyTdh.kind === "expiry" ? (
          <Row label={t(locale, "browserConnector.network.ptdh.ends")}>
            <dd className={VALUE_CLASS}>
              {t(locale, "browserConnector.network.ptdh.endDay", {
                date: formatUtcDate(locale, proxyTdh.endDay * DAY_MS, UTC_DAY),
              })}
            </dd>
          </Row>
        ) : (
          <Row label={t(locale, "browserConnector.network.ptdh.target")}>
            <dd className={ID_CLASS}>{proxyTdh.target}</dd>
          </Row>
        )}
      </>
    );
  }
  if (proxyTdh.kind === "end") {
    return (
      <Row label={t(locale, "browserConnector.network.ptdh.grants")}>
        {proxyTdh.grantIds.map((grantId) => (
          <dd key={grantId} className={ID_CLASS}>
            {grantId}
          </dd>
        ))}
      </Row>
    );
  }
  return (
    <>
      <Row label={t(locale, "browserConnector.network.ptdh.holders")}>
        {proxyTdh.holders.map((holder) => (
          <dd key={`${holder.kind}:${holder.id}`} className={ID_CLASS}>
            {holderLine(locale, holder)}
          </dd>
        ))}
      </Row>
      <Row label={t(locale, "browserConnector.network.ptdh.covers")}>
        {proxyTdhScopeParts(locale, proxyTdh.scope).map((part) => (
          <dd key={part} className={VALUE_CLASS}>
            {part}
          </dd>
        ))}
      </Row>
      <Row label={t(locale, "browserConnector.network.ptdh.ends")}>
        <dd className={VALUE_CLASS}>
          {t(locale, "browserConnector.network.ptdh.endDay", {
            date: formatUtcDate(locale, proxyTdh.endDay * DAY_MS, UTC_DAY),
          })}
        </dd>
      </Row>
    </>
  );
}
