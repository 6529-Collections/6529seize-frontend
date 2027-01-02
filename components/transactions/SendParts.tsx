"use client";

import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { displayHandle } from "@/helpers/chainHandle";

import { formatFake6529 } from "@/components/chain-identity/chainAmount";
import {
  CHAIN_HINT_CLASS,
  shortHex,
} from "@/components/chain-identity/chainIdentityUi";
import Button from "@/components/utils/button/Button";
import { formatUtcDateTime } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t, tRich, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import "@/i18n/namespaces/transactions";
import { chainGateway } from "@/lib/chain-identity/gateway";
import type { PayAsk } from "@/lib/chain-transactions/ask";
import type { Quote } from "@/lib/chain-transactions/flow";
import {
  fullAddress,
  type Hold,
  type WalletCheck,
} from "@/lib/chain-transactions/send";

import {
  SayLine,
  TX_CARD,
  TX_LINK,
  TX_MONO,
  WalletCheckFrame,
  WalletField,
} from "./txUi";
import { txKey } from "./useTxBase";
import type { RequestRead, SendPhase } from "./sendFlow";

/** The parts of the Send screen that only show what it has worked out. */

/**
 * A quoted fee: about and at most, then who pays it: a sponsorship, or the
 * signer, in `own`'s words (a transfer's, by default).
 */
export function FeeLines({
  locale,
  shown,
  own = "transactions.send.fee.own",
}: {
  readonly locale: SupportedLocale;
  readonly shown: Quote;
  readonly own?: MessageKey | undefined;
}) {
  return (
    <>
      <p className="tw-m-0 tw-text-sm tw-text-iron-100" data-fee="">
        {t(locale, "transactions.fee.value", {
          about: formatFake6529(locale, shown.about, true),
          most: formatFake6529(locale, shown.most, true),
        })}
      </p>
      <p className={CHAIN_HINT_CLASS}>
        {shown.cover === null
          ? t(locale, own)
          : t(locale, "transactions.send.fee.sponsored", {
              sponsor: shortHex(shown.cover.sponsor),
            })}
      </p>
    </>
  );
}

export function FeeChangeNotice({
  locale,
  most,
}: {
  readonly locale: SupportedLocale;
  readonly most: bigint | undefined;
}) {
  if (most === undefined) {
    return t(locale, "transactions.send.fee.unread");
  }
  return (
    <>
      {t(locale, "chainIdentity.error.FEE_UNCOVERED_LIMIT")}{" "}
      <span className="tw-flex tw-flex-wrap tw-gap-x-2">
        <span>{t(locale, "transactions.record.fee")}</span>{" "}
        <span>
          {t(locale, "transactions.record.feeMost", {
            most: formatFake6529(locale, most, true),
          })}
        </span>
      </span>
    </>
  );
}

/** The fee: who pays, about and at most, once there is a recipient. */
export function SendFee({
  locale,
  hasRecipient,
  failed,
  shown,
}: {
  readonly locale: SupportedLocale;
  readonly hasRecipient: boolean;
  readonly failed: boolean;
  readonly shown: Quote | null;
}) {
  if (!hasRecipient) {
    return (
      <p className={CHAIN_HINT_CLASS}>
        {t(locale, "transactions.send.fee.own")}
      </p>
    );
  }
  if (failed) {
    return (
      <SayLine
        locale={locale}
        say={{ tone: "dim", key: "transactions.send.fee.unread" }}
      />
    );
  }
  if (shown === null) {
    return (
      <p role="status" className="tw-m-0 tw-text-sm tw-text-iron-400">
        {t(locale, "transactions.send.fee.reading")}
      </p>
    );
  }
  return <FeeLines locale={locale} shown={shown} />;
}

function RequestFacts({
  locale,
  ask,
}: {
  readonly locale: SupportedLocale;
  readonly ask: PayAsk;
}) {
  const named = useQuery({
    queryKey: txKey("by-wallet", ask.wallet.toLowerCase()),
    queryFn: ({ signal }) =>
      chainGateway.getIdentityByWallet(ask.wallet, signal),
    staleTime: 60_000,
  });
  const who = named.data?.handle
    ? `@${displayHandle(named.data.handle)}`
    : shortHex(ask.wallet.toLowerCase());
  return (
    <>
      <p className="tw-mb-0 tw-mt-1.5 tw-text-sm tw-leading-6 tw-text-iron-100">
        {t(locale, "transactions.send.request.asks", {
          who,
          amount: formatFake6529(locale, BigInt(ask.amount)),
        })}
      </p>
      {ask.note !== "" && (
        <p className="tw-mb-0 tw-mt-1 tw-break-words tw-text-sm tw-leading-6 tw-text-iron-300">
          {t(locale, "transactions.send.request.note", { note: ask.note })}
        </p>
      )}
      <p className="tw-mb-0 tw-mt-1 tw-text-xs tw-text-iron-400">
        {t(locale, "transactions.send.request.until", {
          date: formatUtcDateTime(locale, ask.until),
        })}
      </p>
    </>
  );
}

function RequestBody({
  locale,
  check,
}: {
  readonly locale: SupportedLocale;
  readonly check: UseQueryResult<RequestRead>;
}) {
  if (check.isPending) {
    return (
      <p
        role="status"
        className="tw-mb-0 tw-mt-1.5 tw-text-sm tw-text-iron-400"
      >
        {t(locale, "transactions.send.request.checking")}
      </p>
    );
  }
  if (check.data?.ok === true) {
    return <RequestFacts locale={locale} ask={check.data.ask} />;
  }
  const key: MessageKey =
    check.data?.ok === false
      ? check.data.key
      : "transactions.ask.check.notRequest";
  return <SayLine locale={locale} say={{ tone: "bad", key }} />;
}

/** The payment request a link carries: who asks, how much, until when. */
export function RequestSection({
  locale,
  id,
  check,
  onOther,
}: {
  readonly locale: SupportedLocale;
  readonly id: string;
  readonly check: UseQueryResult<RequestRead>;
  readonly onOther: () => void;
}) {
  return (
    <section className={TX_CARD} data-request="" aria-labelledby={id}>
      <h2
        id={id}
        className="tw-m-0 tw-text-base tw-font-semibold tw-text-iron-100"
      >
        {t(locale, "transactions.send.request.head")}
      </h2>
      <RequestBody locale={locale} check={check} />
      <button
        type="button"
        onClick={onOther}
        className={`${TX_LINK} tw-mt-2 tw-border-0 tw-bg-transparent tw-p-0 tw-text-sm`}
      >
        {t(locale, "transactions.send.request.other")}
      </button>
    </section>
  );
}

/** What happens to the transfer at its recipient. */
export function HoldNote({
  locale,
  hold,
}: {
  readonly locale: SupportedLocale;
  readonly hold: Hold | null;
}) {
  if (hold === null) {
    return null;
  }
  if (hold.state !== "waits" || hold.note === null) {
    return (
      <div data-hold={hold.state}>
        <SayLine locale={locale} say={hold.note} />
      </div>
    );
  }
  return (
    <div
      className="tw-mt-3 tw-rounded-lg tw-border tw-border-solid tw-border-amber-300/30 tw-bg-amber-300/[0.06] tw-p-3"
      data-hold="waits"
    >
      <p className="tw-m-0 tw-text-sm tw-font-semibold tw-text-amber-100">
        {t(locale, "transactions.send.hold.waitsHead")}
      </p>
      <p className="tw-mb-0 tw-mt-1 tw-text-sm tw-leading-6 tw-text-amber-100/90">
        {t(locale, hold.note.key, hold.note.values ?? {})}
      </p>
    </div>
  );
}

/** The total: the amount and, where the wallet pays, about the fee. */
export function TotalLine({
  locale,
  units,
  shown,
}: {
  readonly locale: SupportedLocale;
  readonly units: bigint;
  readonly shown: Quote;
}) {
  return (
    <div className="tw-flex tw-items-baseline tw-justify-between tw-border-0 tw-border-t tw-border-solid tw-border-white/10 tw-pt-4">
      <span className="tw-text-sm tw-font-semibold tw-text-iron-200">
        {t(locale, "transactions.send.total.label")}
      </span>
      <span
        className="tw-text-base tw-font-semibold tw-text-iron-50"
        data-total=""
      >
        {shown.cover === null
          ? t(locale, "transactions.send.total.about", {
              amount: formatFake6529(locale, units + shown.about, true),
            })
          : t(locale, "transactions.amount", {
              amount: formatFake6529(locale, units),
            })}
      </span>
    </div>
  );
}

/** A first transfer to an address: the whole address, and yes or no. */
export function ConfirmBox({
  locale,
  id,
  to,
  onYes,
  onNo,
}: {
  readonly locale: SupportedLocale;
  readonly id: string;
  readonly to: string;
  readonly onYes: () => void;
  readonly onNo: () => void;
}) {
  return (
    <div
      role="group"
      aria-labelledby={id}
      data-confirm=""
      className="tw-rounded-lg tw-border tw-border-solid tw-border-amber-300/30 tw-bg-amber-300/[0.06] tw-p-4"
    >
      <p
        id={id}
        className="tw-m-0 tw-text-base tw-font-semibold tw-text-amber-100"
      >
        {t(locale, "transactions.send.confirm.head")}
      </p>
      <p className="tw-mb-0 tw-mt-1 tw-text-sm tw-leading-6 tw-text-iron-200">
        {t(locale, "transactions.send.confirm.body")}
      </p>
      <p className={`${TX_MONO} tw-mb-0 tw-mt-3 tw-text-iron-50`} data-full="">
        {fullAddress(to)}
      </p>
      <div className="tw-mt-4 tw-flex tw-flex-wrap tw-gap-3">
        <Button variant="primary" size="md" type="button" onClick={onYes}>
          {t(locale, "transactions.send.confirm.yes")}
        </Button>
        <Button variant="secondary" size="md" type="button" onClick={onNo}>
          {t(locale, "transactions.send.confirm.no")}
        </Button>
      </div>
    </div>
  );
}

/**
 * What to compare in the wallet's signature request before signing, as
 * the 6529 validator app's Send card says it: the amount as the wallet
 * writes it, the recipient's end, the sponsorship, and, once the draft is
 * back, the fee limit as the wallet writes it. Each raw figure has its
 * plain reading beside it.
 */
export function WalletCheckCard({
  locale,
  check,
}: {
  readonly locale: SupportedLocale;
  readonly check: WalletCheck;
}) {
  const line = (key: MessageKey, values: Record<string, string>) => (
    <li>
      {tRich(
        locale,
        key,
        Object.fromEntries(
          Object.entries(values).map(([name, value]) => [
            name,
            name === "field" || name === "raw" || name === "end" ? (
              <WalletField key={name}>{value}</WalletField>
            ) : (
              value
            ),
          ])
        )
      )}
    </li>
  );
  return (
    <WalletCheckFrame locale={locale}>
      {line("transactions.check.amount", {
        field: "amount",
        raw: check.amountRaw,
        amount: check.amount,
      })}
      {line("transactions.check.recipient", {
        field: "recipient",
        end: check.recipientEnd,
      })}
      {check.sponsor !== null &&
        line("transactions.check.feeMode", {
          field: "feeMode",
          end: "1",
          sponsor: shortHex(check.sponsor.address),
        })}
      {check.sponsor !== null &&
        line("transactions.check.sponsorRef", {
          field: "sponsorRef",
          end: check.sponsor.refEnd,
        })}
      {check.maxFeeRaw !== null &&
        check.maxFee !== null &&
        line("transactions.check.maxFee", {
          field: "maxFee",
          raw: check.maxFeeRaw,
          amount: check.maxFee,
        })}
    </WalletCheckFrame>
  );
}

const SIGN_WORDS: Readonly<Record<SendPhase["kind"], MessageKey>> = {
  idle: "transactions.send.sign",
  confirm: "transactions.send.sign",
  signing: "transactions.signing",
  sending: "transactions.sending",
  feeChanged: "transactions.send.sign",
  error: "transactions.send.sign",
};

/** Sign, and while it goes, what it is doing. */
export function SignButton({
  locale,
  phase,
  ready,
}: {
  readonly locale: SupportedLocale;
  readonly phase: SendPhase;
  readonly ready: boolean;
}) {
  return (
    <div>
      <Button
        variant="primary"
        size="lg"
        type="submit"
        disabled={!ready}
        loading={phase.kind === "signing" || phase.kind === "sending"}
        fullWidth
      >
        {t(locale, SIGN_WORDS[phase.kind])}
      </Button>
      {phase.kind === "signing" && (
        <p
          role="status"
          className="tw-mb-0 tw-mt-2 tw-text-sm tw-text-iron-300"
        >
          {t(locale, "transactions.signingNote")}
        </p>
      )}
    </div>
  );
}
