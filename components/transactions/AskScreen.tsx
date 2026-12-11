"use client";

import { toDataURL } from "qrcode";
import { useEffect, useId, useState, type ReactNode } from "react";
import { useConfig } from "wagmi";
import { getAccount, signMessage } from "wagmi/actions";

import { formatFake6529 } from "@/components/chain-identity/chainAmount";
import {
  CHAIN_HINT_CLASS,
  CHAIN_INPUT_CLASS,
  CHAIN_LABEL_CLASS,
  shortHex,
} from "@/components/chain-identity/chainIdentityUi";
import Button from "@/components/utils/button/Button";
import { useSetTitle } from "@/contexts/TitleContext";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatUtcDateTime } from "@/i18n/format";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";
import {
  encodeAsk,
  linkNote,
  newRequestId,
  NOTE_MAX,
  payAsk,
  REQUEST_LIFE_MS,
  REQUEST_PATH,
  requestDigest,
} from "@/lib/chain-transactions/ask";
import { parseAmount, type Say } from "@/lib/chain-transactions/send";
import { isUserRejection } from "@/lib/provenance-governance/wallet";

import {
  SayLine,
  TX_CARD,
  TX_MONO,
  TxConnectLine,
  TxFrame,
  TxSignIn,
  TxStatus,
} from "./txUi";
import { useTxBase } from "./useTxBase";

interface Made {
  readonly link: string;
  readonly amount: bigint;
  readonly until: number;
}

function RequestResult({
  made,
  onAgain,
}: {
  readonly made: Made;
  readonly onAgain: () => void;
}) {
  const locale = useBrowserLocale();
  const [qr, setQr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const note = linkNote(made.link);
  useEffect(() => {
    let live = true;
    void toDataURL(made.link, {
      width: 320,
      margin: 2,
      color: { dark: "#000000", light: "#ffffff" },
    })
      .then((url) => {
        if (live) {
          setQr(url);
        }
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [made.link]);
  return (
    <section
      className={`${TX_CARD} tw-flex tw-flex-col tw-gap-4`}
      data-ask="result"
      aria-labelledby="tx-ask-result"
    >
      <div>
        <h2
          id="tx-ask-result"
          className="tw-m-0 tw-text-lg tw-font-semibold tw-text-iron-100"
        >
          {t(locale, "transactions.ask.result.title")}
        </h2>
        <p className="tw-mb-0 tw-mt-1.5 tw-text-sm tw-leading-6 tw-text-iron-300">
          {t(locale, "transactions.ask.result.body")}
        </p>
      </div>
      <p className="tw-m-0 tw-text-base tw-font-semibold tw-text-iron-50">
        {t(locale, "transactions.amount", {
          amount: formatFake6529(locale, made.amount),
        })}
      </p>
      {note !== "" && (
        <p
          className="tw-m-0 tw-text-sm tw-leading-6 tw-text-iron-200"
          data-ask-note=""
        >
          {t(locale, "transactions.ask.result.note", { note })}
        </p>
      )}
      {qr !== null && (
        // A data URL from the QR library; next/image has nothing to optimize.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={qr}
          alt={t(locale, "transactions.ask.result.qr")}
          width={220}
          height={220}
          className="tw-size-[220px] tw-rounded-lg tw-bg-white"
        />
      )}
      <input
        type="text"
        readOnly
        value={made.link}
        aria-label={t(locale, "transactions.ask.result.title")}
        onFocus={(event) => event.currentTarget.select()}
        className={`${CHAIN_INPUT_CLASS} ${TX_MONO}`}
      />
      <p className="tw-m-0 tw-text-xs tw-text-iron-400">
        {t(locale, "transactions.ask.result.until", {
          date: formatUtcDateTime(locale, made.until),
        })}
      </p>
      <div className="tw-flex tw-flex-wrap tw-gap-3">
        <Button
          variant="primary"
          size="md"
          type="button"
          onClick={() => {
            // A page without a clipboard keeps the link on the screen.
            void Promise.resolve()
              .then(() => navigator.clipboard.writeText(made.link))
              .then(() => setCopied(true))
              .catch(() => undefined);
          }}
        >
          {copied
            ? t(locale, "transactions.ask.result.copied")
            : t(locale, "transactions.ask.result.copy")}
        </Button>
        <Button variant="secondary" size="md" type="button" onClick={onAgain}>
          {t(locale, "transactions.ask.result.again")}
        </Button>
      </div>
    </section>
  );
}

/** /transactions/ask: a payment request link and QR code, signed by the wallet. */
export default function AskScreen() {
  const locale = useBrowserLocale();
  useSetTitle(t(locale, "transactions.ask.title"));
  const config = useConfig();
  const ids = useId();
  const { ready: hydrated, open, wallet, connected, ops } = useTxBase();
  const [amountTyped, setAmountTyped] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [made, setMade] = useState<Made | null>(null);

  const frame = (body: ReactNode) => (
    <TxFrame
      locale={locale}
      title={t(locale, "transactions.ask.title")}
      lede={t(locale, "transactions.ask.lede")}
    >
      {body}
    </TxFrame>
  );

  if (!hydrated) {
    return frame(<TxStatus locale={locale} kind="loading" />);
  }
  if (!open) {
    return frame(<TxStatus locale={locale} kind="closed" />);
  }
  if (wallet === null) {
    return frame(<TxSignIn locale={locale} />);
  }
  if (ops.isError || (ops.isSuccess && ops.data === null)) {
    return frame(
      <TxStatus
        locale={locale}
        kind="error"
        onRetry={() => void ops.refetch()}
      />
    );
  }
  if (!ops.isSuccess || ops.data === null) {
    return frame(<TxStatus locale={locale} kind="loading" />);
  }
  if (made !== null) {
    return frame(
      <RequestResult
        made={made}
        onAgain={() => {
          setMade(null);
          setAmountTyped("");
          setNote("");
        }}
      />
    );
  }

  const asset = ops.data.currencyAsset;
  const parsed = amountTyped.trim() === "" ? null : parseAmount(amountTyped);
  const amountSay: Say | null =
    parsed !== null && "problem" in parsed
      ? { tone: "bad", key: parsed.problem }
      : null;
  const noteSay: Say | null =
    note.length > NOTE_MAX
      ? { tone: "bad", key: "transactions.ask.note.long" }
      : null;
  const ready =
    parsed !== null &&
    "units" in parsed &&
    noteSay === null &&
    connected === wallet &&
    !busy;

  const approve = async () => {
    if (parsed === null || !("units" in parsed) || !ready) {
      return;
    }
    setBusy(true);
    setProblem(null);
    const request = {
      wallet,
      asset,
      amount: parsed.units.toString(),
      until: Date.now() + REQUEST_LIFE_MS,
      id: newRequestId((n) => crypto.getRandomValues(new Uint8Array(n))),
      note: note.trim(),
    };
    try {
      const account = getAccount(config).address?.toLowerCase();
      if (account !== wallet) {
        setProblem(
          t(locale, "transactions.switchWallet", { wallet: shortHex(wallet) })
        );
        return;
      }
      const sig = await signMessage(config, {
        account: wallet,
        message: { raw: requestDigest(request) },
      });
      setMade({
        link: `${window.location.origin}${REQUEST_PATH}#${encodeAsk(payAsk(request, sig))}`,
        amount: parsed.units,
        until: request.until,
      });
    } catch (error) {
      setProblem(
        isUserRejection(error)
          ? t(locale, "transactions.ask.declined")
          : t(locale, "transactions.error")
      );
    } finally {
      setBusy(false);
    }
  };

  return frame(
    <form
      className={`${TX_CARD} tw-flex tw-flex-col tw-gap-5`}
      data-ask="form"
      onSubmit={(event) => {
        event.preventDefault();
        void approve();
      }}
    >
      <p className="tw-m-0 tw-text-sm tw-text-iron-300">
        {t(locale, "transactions.ask.to", { wallet: shortHex(wallet) })}
      </p>
      <div>
        <label htmlFor={`${ids}-amount`} className={CHAIN_LABEL_CLASS}>
          {t(locale, "transactions.ask.amount.label")}
        </label>
        <input
          id={`${ids}-amount`}
          className={CHAIN_INPUT_CLASS}
          inputMode="decimal"
          autoComplete="off"
          value={amountTyped}
          disabled={busy}
          onChange={(event) => setAmountTyped(event.target.value)}
        />
        <SayLine locale={locale} say={amountSay} />
      </div>
      <div>
        <label htmlFor={`${ids}-note`} className={CHAIN_LABEL_CLASS}>
          {t(locale, "transactions.ask.note.label")}
        </label>
        <input
          id={`${ids}-note`}
          className={CHAIN_INPUT_CLASS}
          autoComplete="off"
          value={note}
          disabled={busy}
          aria-describedby={`${ids}-note-hint`}
          onChange={(event) => setNote(event.target.value)}
        />
        <p id={`${ids}-note-hint`} className={CHAIN_HINT_CLASS}>
          {t(locale, "transactions.ask.note.hint")}
        </p>
        <SayLine locale={locale} say={noteSay} />
      </div>
      <TxConnectLine locale={locale} wallet={wallet} connected={connected} />
      <Button
        variant="primary"
        size="lg"
        type="submit"
        disabled={!ready}
        loading={busy}
        fullWidth
      >
        {busy
          ? t(locale, "transactions.signing")
          : t(locale, "transactions.ask.sign")}
      </Button>
      {problem !== null && (
        <p
          role="alert"
          className="tw-m-0 tw-text-sm tw-text-rose-300"
          data-error=""
        >
          {problem}
        </p>
      )}
    </form>
  );
}
