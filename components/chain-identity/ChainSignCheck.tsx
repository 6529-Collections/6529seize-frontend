"use client";

import { useId } from "react";
import { RecordSentence } from "@/components/transactions/TxRecordWhat";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useChainIdentityActive } from "@/hooks/useIdentityMovePhase";
import { formatDecimalString, formatUtcDateTime } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { getSourceMessage } from "@/i18n/messageRegistry";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/chain-sign-check";
import "@/i18n/namespaces/transactions";
import type { ChainDraft } from "@/lib/chain-identity/gateway";
import { sessionFeeCap } from "@/lib/chain-identity/sessionFeeCap";
import {
  draftSource,
  signedFeeLimit,
  walletLines,
  type WalletLine,
  type WalletStep,
  type WalletValue,
} from "@/lib/chain-identity/signCheck";
import type { Meaning } from "@/lib/chain-identity/signCodes";
import { recordModel } from "@/lib/chain-transactions/recordModel";
import { fake6529Input, formatFake6529 } from "./chainAmount";

const LINE = "tw-m-0 tw-text-sm tw-text-iron-200";
// A word or number moves whole to the next line; only a value too long for
// a line (a 64-digit hex ID or key) breaks.
const ITEM = "tw-break-words tw-font-mono tw-text-sm tw-text-iron-200";

/**
 * A field's plain name: this check's own where the records' word is
 * missing or means something else here, else the records' word for it,
 * else a plain stand-in. Never the field's name as the wallet spells it.
 */
function fieldName(locale: SupportedLocale, name: string): string {
  for (const key of [
    `chainSignCheck.field.${name}`,
    `transactions.fields.${name}`,
  ]) {
    if (getSourceMessage(key) !== undefined) {
      return t(locale, key as MessageKey);
    }
  }
  return t(locale, "chainSignCheck.field.other");
}

function stepName(locale: SupportedLocale, step: WalletStep): string {
  const name = fieldName(locale, step.name);
  return step.index === undefined
    ? name
    : t(locale, "chainSignCheck.wallet.item", {
        name,
        number: String(step.index + 1),
      });
}

/** $fake6529 in base units, exactly, in the units the amount fields take. */
const fake6529Text = (locale: SupportedLocale, amount: bigint): string =>
  formatDecimalString(locale, fake6529Input(amount));

/** A value's meaning in words; null where a word for it is missing. */
function meaningText(
  locale: SupportedLocale,
  meaning: readonly Meaning[]
): string | null {
  const parts: string[] = [];
  for (const part of meaning) {
    if ("text" in part) {
      parts.push(part.text);
    } else if ("fake6529" in part) {
      parts.push(
        t(locale, "chainSignCheck.code.fake6529", {
          amount: fake6529Text(locale, part.fake6529),
        })
      );
    } else if ("ms" in part) {
      parts.push(formatUtcDateTime(locale, Number(part.ms)));
    } else if (getSourceMessage(part.key) !== undefined) {
      parts.push(t(locale, part.key));
    } else {
      return null;
    }
  }
  return parts.length === 0 ? null : parts.join(", ");
}

/** The value as the wallet shows it, then what its code means. */
function valueText(locale: SupportedLocale, value: WalletValue): string {
  const text =
    value.text === "" ? t(locale, "chainSignCheck.wallet.empty") : value.text;
  const meaning = meaningText(locale, value.meaning);
  return meaning === null
    ? text
    : t(locale, "chainSignCheck.wallet.coded", { value: text, meaning });
}

/** A line's values: each with its meaning, none, or that one can't be shown. */
function valuesText(
  locale: SupportedLocale,
  values: WalletLine["values"]
): string {
  if (values === null) {
    return t(locale, "chainSignCheck.wallet.unshown");
  }
  if (values.length === 0) {
    return t(locale, "chainSignCheck.wallet.empty");
  }
  return values.map((item) => valueText(locale, item)).join(", ");
}

function lineText(locale: SupportedLocale, line: WalletLine): string {
  const value = valuesText(locale, line.values);
  return t(locale, "chainSignCheck.wallet.line", {
    name: line.path.map((step) => stepName(locale, step)).join(" › "),
    value,
  });
}

/**
 * The fee limit as the wallet shows it, then in $fake6529: exact, in the
 * units the amount fields take, never rounded.
 */
function feeLimitText(locale: SupportedLocale, fee: bigint | null): string {
  return fee === null
    ? t(locale, "chainSignCheck.wallet.line", {
        name: t(locale, "chainSignCheck.field.maxFee"),
        value: t(locale, "chainSignCheck.wallet.unshown"),
      })
    : t(locale, "chainSignCheck.wallet.feeLimit", {
        raw: fee.toString(),
        amount: fake6529Text(locale, fee),
      });
}

/** What the wallet asks to sign: the fee limit, then the change's values. */
function WalletRequest({
  locale,
  lines,
  feeLimit,
}: {
  readonly locale: SupportedLocale;
  readonly lines: readonly WalletLine[];
  readonly feeLimit: bigint | null;
}) {
  if (lines.length === 0) {
    // With no values of the change to show, the wallet still shows its fee
    // limit.
    return (
      <>
        <p className={LINE}>{t(locale, "chainSignCheck.wallet.none")}</p>
        <p className={`tw-m-0 ${ITEM}`}>{feeLimitText(locale, feeLimit)}</p>
      </>
    );
  }
  return (
    <>
      <p className={LINE}>{t(locale, "chainSignCheck.wallet.head")}</p>
      <p className={LINE}>{t(locale, "chainSignCheck.wallet.order")}</p>
      <ul role="list" className="tw-m-0 tw-list-none tw-space-y-1 tw-p-0">
        {/* The wallet shows the fee limit among its own values, before
            the change's. */}
        <li className={ITEM}>{feeLimitText(locale, feeLimit)}</li>
        {lines.map((line) => (
          <li key={JSON.stringify(line.path)} className={ITEM}>
            {lineText(locale, line)}
          </li>
        ))}
      </ul>
    </>
  );
}

/**
 * The check before signing, beside the fee and Sign: what the change's
 * record will say; the fee limit and each value of the change the wallet
 * asks to sign, in the wallet's order under plain names, a code with its
 * meaning (the wallet shows them among its other technical values); or
 * that this browser's key signs it with no wallet prompt; and where the
 * fee limit comes from. All of it is read from the typed data the
 * wallet is given, never from the gateway's own types or names. The fee
 * line that names the payer stays beside Sign.
 *
 * `draft` may be missing only in a confirm state built by hand (a host's
 * test); then nothing shows here.
 */
export default function ChainSignCheck({
  draft,
  keyType,
}: {
  readonly draft: ChainDraft | undefined;
  readonly keyType: 1 | 2;
}) {
  const locale = useBrowserLocale();
  const headId = useId();
  // Once the chain identity is on, the sentence names identities by their
  // handles, read from the gateway (cached reads; signing doesn't wait).
  const open = useChainIdentityActive();

  if (draft === undefined) {
    return null;
  }
  const wallet = keyType === 1;
  const source = draftSource(draft);
  const model =
    source === null
      ? null
      : recordModel({
          source,
          state: null,
          // The sentence needs only the type and body; the field lists are
          // for a record's details, which this check doesn't show.
          schemas: [],
          locale,
        });
  const lines = walletLines(draft);
  const feeLimit = signedFeeLimit(draft);

  return (
    <section
      aria-labelledby={headId}
      className="tw-mt-3 tw-space-y-2 tw-rounded-lg tw-border tw-border-solid tw-border-white/10 tw-bg-iron-950/60 tw-p-3"
    >
      <h3
        id={headId}
        className="tw-m-0 tw-text-sm tw-font-semibold tw-text-iron-50"
      >
        {t(
          locale,
          wallet ? "chainSignCheck.head" : "chainSignCheck.headConfirm"
        )}
      </h3>
      {model !== null && (
        <div className="tw-space-y-1">
          <p className={LINE}>
            {t(
              locale,
              wallet ? "chainSignCheck.record" : "chainSignCheck.recordConfirm"
            )}
          </p>
          <RecordSentence locale={locale} model={model} open={open} />
        </div>
      )}
      {wallet ? (
        <WalletRequest locale={locale} lines={lines} feeLimit={feeLimit} />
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
      <p className={LINE}>
        {t(
          locale,
          wallet
            ? "chainSignCheck.feeSource"
            : "chainSignCheck.feeSourceConfirm"
        )}
      </p>
    </section>
  );
}
