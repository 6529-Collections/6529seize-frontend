"use client";

import { RecordSentence } from "@/components/transactions/TxRecordWhat";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useChainIdentityActive } from "@/hooks/useIdentityMovePhase";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/chain-sign-check";
import type { ChainDraft } from "@/lib/chain-identity/gateway";
import { sessionFeeCap } from "@/lib/chain-identity/sessionFeeCap";
import {
  draftSource,
  signedMaxFee,
  walletRows,
  type WalletRow,
} from "@/lib/chain-identity/signCheck";
import { recordModel } from "@/lib/chain-transactions/recordModel";
import { formatFake6529 } from "./chainAmount";

const LINE = "tw-m-0 tw-text-sm tw-text-iron-200";

/** One line of the wallet's request, as the person will see it there. */
function rowText(locale: SupportedLocale, row: WalletRow): string {
  if (row.kind === "value") {
    return t(locale, "chainSignCheck.wallet.value", {
      field: row.field,
      raw: row.raw,
    });
  }
  if (row.count === 0) {
    return t(locale, "chainSignCheck.wallet.listNone", { field: row.field });
  }
  return row.count === 1
    ? t(locale, "chainSignCheck.wallet.listOne", { field: row.field })
    : t(locale, "chainSignCheck.wallet.listMany", {
        field: row.field,
        count: String(row.count),
      });
}

/**
 * The check before signing, beside the fee and Sign: what the change does,
 * in the words its record will use; what the wallet will ask to sign, line
 * by line, or that this browser's key signs it with no wallet prompt; and
 * where the fee limit comes from. The fee itself stays on the line with
 * Sign. A confirm step built without its draft shows nothing here.
 */
export default function ChainSignCheck({
  draft,
  keyType,
}: {
  readonly draft: ChainDraft | undefined;
  readonly keyType: 1 | 2;
}) {
  const locale = useBrowserLocale();
  const open = useChainIdentityActive();

  if (draft === undefined) {
    return null;
  }
  const source = draftSource(draft);
  const model =
    source === null
      ? null
      : recordModel({
          source,
          state: null,
          // The sentence needs only the draft's type and body; the field
          // lists are for a record's details, which this check doesn't show.
          schemas: [],
          locale,
        });
  const rows = walletRows(draft);
  const maxFee = signedMaxFee(draft);

  return (
    <section
      aria-labelledby="chain-sign-check-head"
      className="tw-mt-3 tw-space-y-2 tw-rounded-lg tw-border tw-border-solid tw-border-white/10 tw-bg-iron-950/60 tw-p-3"
    >
      <h3
        id="chain-sign-check-head"
        className="tw-m-0 tw-text-sm tw-font-semibold tw-text-iron-50"
      >
        {t(locale, "chainSignCheck.head")}
      </h3>
      {model !== null && (
        <RecordSentence locale={locale} model={model} open={open} />
      )}
      {keyType === 1 ? (
        <>
          {rows.length === 0 ? (
            <p className={LINE}>{t(locale, "chainSignCheck.wallet.none")}</p>
          ) : (
            <>
              <p className={LINE}>{t(locale, "chainSignCheck.wallet.head")}</p>
              <ul className="tw-m-0 tw-list-none tw-space-y-1 tw-p-0">
                {rows.map((row) => (
                  <li
                    key={row.field}
                    className="tw-break-all tw-font-mono tw-text-xs tw-text-iron-200"
                  >
                    {rowText(locale, row)}
                  </li>
                ))}
              </ul>
            </>
          )}
          {maxFee !== null && (
            <p className={LINE}>
              {t(locale, "chainSignCheck.wallet.maxFee", { raw: maxFee })}
            </p>
          )}
        </>
      ) : (
        <>
          <p className="tw-m-0 tw-text-sm tw-font-medium tw-text-iron-100">
            {t(locale, "chainSignCheck.session.head")}
          </p>
          <p className={LINE}>
            {t(locale, "chainSignCheck.session.body", {
              cap: formatFake6529(locale, sessionFeeCap(draft)),
            })}
          </p>
        </>
      )}
      <p className={LINE}>{t(locale, "chainSignCheck.feeSource")}</p>
    </section>
  );
}
