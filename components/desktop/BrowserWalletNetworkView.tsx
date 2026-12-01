"use client";

import { formatFake6529 } from "@/components/chain-identity/chainAmount";
import type { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatDate, formatDecimalString, formatList } from "@/i18n/format";
import "@/i18n/namespaces/browser-wallet-network";
import { t } from "@/i18n/messages";
import type { NetworkSignature } from "@/lib/desktop/wallet-network/check";

type Locale = ReturnType<typeof useBrowserLocale>;

interface Detail {
  readonly label: string;
  readonly value: string;
}

const DATE_TIME: Intl.DateTimeFormatOptions = {
  dateStyle: "medium",
  timeStyle: "short",
};

/** A 32-byte id in the short form the sentence uses; details show it whole. */
const shortId = (value: string): string =>
  /^0x[0-9a-f]{64}$/.test(value)
    ? `${value.slice(0, 6)}…${value.slice(-4)}`
    : value;

/**
 * What the signature can cost: nothing for a profile document; the fee for a
 * change; and for a session-key grant, the fee plus the key's fee budget.
 */
function safetyKey(network: NetworkSignature) {
  if (network.maxFee === null) return "browserConnector.wallet.safety";
  return network.grant === null
    ? "browserConnector.network.safety"
    : "browserConnector.network.safetyGrant";
}

/** Operation codes a session key's grant may list, and their names. */
const GRANT_OP_KEYS = {
  258: "browserConnector.network.grantOp.profile",
  1542: "browserConnector.network.grantOp.vote",
  1544: "browserConnector.network.grantOp.poll",
  1793: "browserConnector.network.grantOp.rating",
} as const;

function grantOpNames(locale: Locale, ops: readonly number[]): string {
  return formatList(
    locale,
    ops.map((op) =>
      op in GRANT_OP_KEYS
        ? t(locale, GRANT_OP_KEYS[op as keyof typeof GRANT_OP_KEYS])
        : String(op)
    )
  );
}

/** The sentence's values, with ids shortened and numbers localized. */
function sentenceValues(
  locale: Locale,
  summary: Readonly<Record<string, string>>
): Record<string, string> {
  const values: Record<string, string> = {};
  for (const [key, value] of Object.entries(summary)) {
    if (key === "value" || key === "amount" || key === "version") {
      values[key] = formatDecimalString(locale, value);
    } else if (key === "options") {
      values[key] = formatList(locale, value.split(", "));
    } else {
      values[key] = shortId(value);
    }
  }
  return values;
}

/**
 * A 6529 Network change for the browser page: what it does in one sentence,
 * the identity, the most fee it allows and how long it is valid, a notice
 * for a session-key grant, and every signed field.
 */
export default function BrowserWalletNetworkView({
  locale,
  network,
  details,
}: {
  readonly locale: Locale;
  readonly network: NetworkSignature;
  readonly details: readonly Detail[];
}) {
  const { grant } = network;
  return (
    <>
      <p className="tw-m-0 tw-text-lg tw-font-semibold">
        {t(
          locale,
          `browserConnector.network.title.${network.title}`,
          sentenceValues(locale, network.summary)
        )}
      </p>
      <dl className="tw-m-0 tw-flex tw-flex-col tw-gap-2 tw-text-sm">
        <div>
          <dt className="tw-text-iron-400">
            {t(locale, "browserConnector.network.identity")}
          </dt>
          <dd className="tw-m-0 tw-break-all tw-font-mono tw-text-iron-100">
            {network.principal ??
              t(locale, "browserConnector.network.newIdentity")}
          </dd>
        </div>
        {network.maxFee !== null && (
          <div>
            <dt className="tw-text-iron-400">
              {t(locale, "browserConnector.network.fee")}
            </dt>
            <dd className="tw-m-0 tw-text-iron-100">
              {t(locale, "browserConnector.network.feeValue", {
                fee: formatFake6529(locale, network.maxFee, true),
              })}
            </dd>
          </div>
        )}
        {network.expiresAtMs !== null && (
          <div>
            <dt className="tw-text-iron-400">
              {t(locale, "browserConnector.network.validUntil")}
            </dt>
            <dd className="tw-m-0 tw-text-iron-100">
              {formatDate(locale, Number(network.expiresAtMs), DATE_TIME)}
            </dd>
          </div>
        )}
      </dl>
      {grant !== null && (
        <p className="tw-m-0 tw-rounded-lg tw-border tw-border-solid tw-border-amber-500 tw-p-3 tw-text-amber-100">
          {t(locale, "browserConnector.network.grant", {
            key: network.summary["key"] ?? "",
            ops: grantOpNames(locale, grant.ops),
            date: formatDate(locale, Number(grant.expiresAtMs), DATE_TIME),
            budget: formatFake6529(locale, grant.feeBudget, true),
          })}
        </p>
      )}
      <details className="tw-rounded-lg tw-bg-iron-900 tw-p-3">
        <summary className="tw-cursor-pointer tw-font-semibold focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400">
          {t(locale, "browserConnector.wallet.details")}
        </summary>
        <dl className="tw-m-0 tw-mt-3 tw-flex tw-flex-col tw-gap-2 tw-text-sm">
          {details.map((detail) => (
            <div key={detail.label}>
              <dt className="tw-font-mono tw-text-iron-400">{detail.label}</dt>
              <dd className="tw-m-0 tw-break-all tw-font-mono tw-text-iron-100">
                {detail.value}
              </dd>
            </div>
          ))}
        </dl>
      </details>
      <p className="tw-m-0 tw-text-sm tw-text-iron-300">
        {t(locale, safetyKey(network))}
      </p>
    </>
  );
}
