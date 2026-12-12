"use client";

import type { Hex } from "viem";

import {
  CHAIN_LABEL_CLASS,
  shortHex,
} from "@/components/chain-identity/chainIdentityUi";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";
import { amountText, msText } from "@/lib/chain-transactions/records/format";
import type { KeyGrant } from "@/lib/chain-transactions/wallet/grants";

/** A fee limit's kind in a grant (rule set `budget_kinds`). */
const FEE_BUDGET = 4;

/** Who a grant lets sign: one of the wallets, or an app's or device's key. */
function whoText(locale: SupportedLocale, row: KeyGrant): string {
  return row.keyType === 1
    ? t(locale, "transactions.do.permitEnd.pick.wallet", {
        wallet: shortHex(`0x${row.keyId.slice(26)}`),
      })
    : t(locale, "transactions.do.permitEnd.pick.key", {
        key: shortHex(row.keyId),
      });
}

/** How much the grant covers, and when it runs, in a few words each. */
function detailTexts(
  locale: SupportedLocale,
  row: KeyGrant,
  currencyAsset: Hex,
  nowMs: number
): string[] {
  const { grant } = row;
  const count = grant.ops.length;
  const parts = [
    count === 1
      ? t(locale, "transactions.records.words.kinds.one")
      : t(locale, "transactions.records.words.kinds", { count }),
  ];
  if (grant.notBefore > nowMs) {
    parts.push(
      t(locale, "transactions.do.permitEnd.pick.starts", {
        time: msText(locale, BigInt(grant.notBefore)),
      })
    );
  }
  parts.push(
    t(
      locale,
      grant.expiresAt > nowMs
        ? "transactions.do.permitEnd.pick.ends"
        : "transactions.do.permitEnd.pick.ended",
      { time: msText(locale, BigInt(grant.expiresAt)) }
    )
  );
  const currency = currencyAsset.toLowerCase();
  const fees = grant.budgets.find(
    (b) => b.kind === FEE_BUDGET && b.assetId === currency
  );
  if (fees !== undefined) {
    parts.push(
      t(locale, "transactions.do.permitEnd.pick.fees", {
        left: amountText(locale, fees.left),
        limit: amountText(locale, fees.limit),
      })
    );
  }
  return parts;
}

/**
 * Picks one of the permissions an identity gave, to take it back. Each row
 * says who the permission lets sign, how many kinds of transaction it
 * covers, when it starts and ends, and what is left of its fee limit.
 */
export default function GrantPicker({
  locale,
  name,
  grants,
  value,
  onChange,
  currencyAsset,
  nowMs,
  describedBy,
}: {
  readonly locale: SupportedLocale;
  /** The radio group's name, unique on the page. */
  readonly name: string;
  readonly grants: readonly KeyGrant[];
  /** The picked grant's id, or null. */
  readonly value: Hex | null;
  readonly onChange: (row: KeyGrant) => void;
  readonly currencyAsset: Hex;
  readonly nowMs: number;
  readonly describedBy?: string | undefined;
}) {
  const picked = value?.toLowerCase() ?? null;
  return (
    <fieldset
      className="tw-m-0 tw-min-w-0 tw-border-0 tw-p-0"
      aria-describedby={describedBy}
    >
      <legend className={CHAIN_LABEL_CLASS}>
        {t(locale, "transactions.do.permitEnd.pick.label")}
      </legend>
      {grants.length === 0 ? (
        <p className="tw-mb-0 tw-mt-1 tw-text-sm tw-leading-6 tw-text-iron-400">
          {t(locale, "transactions.do.permitEnd.pick.empty")}
        </p>
      ) : (
        <ul className="tw-m-0 tw-mt-1 tw-grid tw-list-none tw-gap-2 tw-p-0">
          {grants.map((row) => {
            const id = row.grant.grantId;
            const checked = picked === id;
            return (
              <li key={id}>
                <label
                  className={`tw-flex tw-cursor-pointer tw-items-start tw-gap-3 tw-rounded-lg tw-border tw-border-solid tw-p-3 ${
                    checked
                      ? "tw-border-primary-400/60 tw-bg-primary-500/10"
                      : "tw-border-white/[0.07] tw-bg-iron-950/40 hover:tw-border-white/20"
                  }`}
                >
                  <input
                    type="radio"
                    name={name}
                    value={id}
                    checked={checked}
                    onChange={() => onChange(row)}
                    className="tw-mt-1.5 tw-shrink-0"
                  />
                  <span className="tw-min-w-0">
                    <span className="tw-block tw-break-words tw-text-sm tw-font-medium tw-text-iron-100">
                      {whoText(locale, row)}
                    </span>
                    <span className="tw-block tw-break-words tw-text-sm tw-leading-6 tw-text-iron-400">
                      {detailTexts(locale, row, currencyAsset, nowMs).join(
                        " · "
                      )}
                    </span>
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      )}
    </fieldset>
  );
}
