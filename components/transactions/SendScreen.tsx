"use client";

import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import Link from "next/link";
import "@/i18n/namespaces/chain-identity";
import { useRouter } from "next/navigation";
import { useId, useMemo, useState, type ReactNode } from "react";
import type { Hex } from "viem";
import { useConfig } from "wagmi";

import {
  fake6529Input,
  formatFake6529,
} from "@/components/chain-identity/chainAmount";
import {
  CHAIN_HINT_CLASS,
  CHAIN_INPUT_CLASS,
  CHAIN_LABEL_CLASS,
  shortHex,
} from "@/components/chain-identity/chainIdentityUi";
import { useSetTitle } from "@/contexts/TitleContext";
import { useMinuteClock } from "@/hooks/device-signing/useMinuteClock";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatUtcDateTime } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";
import type { ChainIdentity } from "@/lib/chain-identity/gateway";
import type { PayAsk } from "@/lib/chain-transactions/ask";
import type { Quote } from "@/lib/chain-transactions/flow";
import {
  readWalletRules,
  type HeldFacts,
  type OpsFacts,
} from "@/lib/chain-transactions/reads";
import {
  checkAmount,
  holdOf,
  mostToSend,
  noteSaysBalance,
  sendingWallets,
  signWhy,
  walletRulesLine,
  type Hold,
  type Recipient,
  type Say,
} from "@/lib/chain-transactions/send";

import {
  ConfirmBox,
  FeeChangeNotice,
  HoldNote,
  RequestSection,
  SendFee,
  SignButton,
  TotalLine,
  WalletCheckCard,
} from "./SendParts";
import {
  pickFrom,
  planCheck,
  SEND_IDLE,
  signTransfer,
  useBalances,
  useRecipient,
  useRequest,
  useTransferFee,
  type SendPhase,
  type SendPlan,
} from "./sendFlow";
import {
  SayLine,
  TX_CARD,
  TX_LINK,
  TxConnectLine,
  TxFrame,
  TxSignIn,
  TxStatus,
} from "./txUi";
import {
  answerOf,
  txKey,
  useEarlierWaiting,
  useHeld,
  useTxBase,
} from "./useTxBase";

type HeldRead = UseQueryResult<HeldFacts | "unknown" | null>;

/** What happens at the recipient, once there is one and an amount. */
function holdFor(input: {
  readonly to: Hex | null;
  readonly units: bigint | null;
  readonly toHeld: HeldRead;
  readonly fromHeld: HeldRead;
  readonly claimRuns: boolean;
  readonly now: number;
  readonly locale: SupportedLocale;
}): Hold | null {
  const { to, units, locale } = input;
  if (to === null || units === null) {
    return null;
  }
  return holdOf({
    amount: units,
    toHeld: answerOf(input.toHeld),
    fromHeld: answerOf(input.fromHeld),
    claimRuns: input.claimRuns,
    to,
    now: input.now,
    date: (ms) => formatUtcDateTime(locale, ms),
  });
}

/** The plan once every check passes and the right wallet is connected. */
function sendPlan(input: {
  readonly from: Hex | null;
  readonly connected: Hex | null;
  readonly to: Hex | null;
  readonly units: bigint | null;
  readonly hold: Hold | null;
  readonly rulesSay: Say | null;
  readonly earlier: Say | null;
  readonly shown: Quote | null;
  readonly facts: OpsFacts;
  readonly networkId: Hex | null;
}): SendPlan | null {
  const { from, to, units, hold, shown, networkId } = input;
  if (
    from === null ||
    from !== input.connected ||
    to === null ||
    units === null ||
    hold === null ||
    hold.block ||
    input.rulesSay !== null ||
    input.earlier !== null ||
    shown === null ||
    networkId === null
  ) {
    return null;
  }
  return {
    from,
    to,
    amount: units,
    hold,
    shown,
    facts: input.facts,
    networkId,
  };
}

/** A request fills in the recipient and the amount, and keeps them. */
const filledIn = (asked: PayAsk | null, to: string, amount: string) =>
  asked === null
    ? { to, amount }
    : { to: asked.wallet, amount: fake6529Input(BigInt(asked.amount)) };

function FromField({
  locale,
  id,
  from,
  holding,
  left,
  balances,
  connected,
  busy,
  rulesSay,
  onPick,
}: {
  readonly locale: SupportedLocale;
  readonly id: string;
  readonly from: Hex | null;
  readonly holding: readonly Hex[];
  readonly left: number;
  readonly balances: ReadonlyMap<Hex, bigint>;
  readonly connected: Hex | null;
  readonly busy: boolean;
  readonly rulesSay: Say | null;
  readonly onPick: (wallet: Hex) => void;
}) {
  return (
    <div>
      <label htmlFor={id} className={CHAIN_LABEL_CLASS}>
        {t(locale, "transactions.send.from.label")}
      </label>
      <select
        id={id}
        className={CHAIN_INPUT_CLASS}
        value={from ?? ""}
        disabled={busy}
        onChange={(event) => onPick(event.target.value as Hex)}
      >
        {holding.map((w) => (
          <option key={w} value={w}>
            {t(locale, "transactions.send.from.option", {
              wallet: shortHex(w),
              amount: formatFake6529(locale, balances.get(w) ?? 0n),
            })}
          </option>
        ))}
      </select>
      {left > 0 && (
        <p className={CHAIN_HINT_CLASS} data-from-left="">
          {left === 1
            ? t(locale, "transactions.send.from.leftOne")
            : t(locale, "transactions.send.from.leftMany", { count: left })}
        </p>
      )}
      <TxConnectLine locale={locale} wallet={from} connected={connected} />
      <SayLine locale={locale} say={rulesSay} />
    </div>
  );
}

function ToField({
  locale,
  id,
  value,
  locked,
  busy,
  recipient,
  addressNote,
  onType,
}: {
  readonly locale: SupportedLocale;
  readonly id: string;
  readonly value: string;
  readonly locked: boolean;
  readonly busy: boolean;
  readonly recipient: Recipient;
  readonly addressNote: Say | null;
  readonly onType: (value: string) => void;
}) {
  return (
    <div>
      <label htmlFor={id} className={CHAIN_LABEL_CLASS}>
        {t(locale, "transactions.send.to.label")}
      </label>
      <input
        id={id}
        className={`${CHAIN_INPUT_CLASS} tw-font-mono`}
        value={value}
        readOnly={locked}
        disabled={busy}
        autoComplete="off"
        spellCheck={false}
        aria-describedby={`${id}-note`}
        onChange={(event) => onType(event.target.value)}
      />
      <div id={`${id}-note`}>
        {value.trim() === "" ? (
          <p className={CHAIN_HINT_CLASS}>
            {t(locale, "transactions.send.to.hint")}
          </p>
        ) : (
          <SayLine locale={locale} say={recipient.note} />
        )}
        {recipient.lowerForm !== null && (
          <SayLine
            locale={locale}
            say={{
              tone: "dim",
              key: "transactions.send.to.lowerForm",
              values: { address: recipient.lowerForm },
            }}
          />
        )}
        <SayLine locale={locale} say={addressNote} />
      </div>
    </div>
  );
}

function AmountField({
  locale,
  id,
  value,
  locked,
  busy,
  balance,
  max,
  note,
  hold,
  onType,
}: {
  readonly locale: SupportedLocale;
  readonly id: string;
  readonly value: string;
  readonly locked: boolean;
  readonly busy: boolean;
  readonly balance: bigint | null;
  readonly max: bigint | null;
  readonly note: Say | null;
  readonly hold: Hold | null;
  readonly onType: (value: string) => void;
}) {
  return (
    <div>
      <div className="tw-flex tw-items-end tw-justify-between tw-gap-3">
        <label htmlFor={id} className={CHAIN_LABEL_CLASS}>
          {t(locale, "transactions.send.amount.label")}
        </label>
        {!locked && max !== null && max > 0n && (
          <button
            type="button"
            className={`${TX_LINK} tw-mb-1.5 tw-border-0 tw-bg-transparent tw-p-0 tw-text-sm`}
            disabled={busy}
            onClick={() => onType(fake6529Input(max))}
          >
            {t(locale, "transactions.send.amount.max")}
          </button>
        )}
      </div>
      <input
        id={id}
        className={CHAIN_INPUT_CLASS}
        inputMode="decimal"
        autoComplete="off"
        value={value}
        readOnly={locked}
        disabled={busy}
        aria-describedby={`${id}-note`}
        onChange={(event) => onType(event.target.value)}
      />
      <div id={`${id}-note`}>
        {balance !== null && max !== null && !noteSaysBalance(note) && (
          <p className={CHAIN_HINT_CLASS} data-in-wallet="">
            {t(locale, "transactions.send.amount.inWallet", {
              holds: formatFake6529(locale, balance),
              max: formatFake6529(locale, max),
            })}
          </p>
        )}
        <SayLine locale={locale} say={note} />
        <HoldNote locale={locale} hold={hold} />
      </div>
    </div>
  );
}

/** The form, once the identity's wallets and their balances are read. */
function SendForm({
  locale,
  wallet,
  connected,
  facts,
  me,
  wallets,
  balances,
  holding,
  left,
  networkId,
}: {
  readonly locale: SupportedLocale;
  readonly wallet: Hex;
  readonly connected: Hex | null;
  readonly facts: OpsFacts;
  readonly me: ChainIdentity;
  readonly wallets: readonly Hex[];
  readonly balances: ReadonlyMap<Hex, bigint>;
  readonly holding: readonly Hex[];
  readonly left: number;
  readonly networkId: Hex | null;
}) {
  const router = useRouter();
  const config = useConfig();
  const ids = useId();
  const now = useMinuteClock();
  const request = useRequest(facts.currencyAsset);
  const [picked, setPicked] = useState<Hex | null>(null);
  const [toTyped, setToTyped] = useState("");
  const [amountTyped, setAmountTyped] = useState("");
  const [phase, setPhase] = useState<SendPhase>(SEND_IDLE);
  const [setAside, setSetAside] = useState<ReadonlySet<string>>(new Set());
  const typed = filledIn(request.asked, toTyped, amountTyped);
  const locked = request.asked !== null;

  // The wallet picked; else the connected one when it holds some, else the
  // signed-in one, else the first that does.
  const from = pickFrom(holding, [picked, connected, wallet]);
  const balance = from === null ? null : (balances.get(from) ?? null);
  const rules = useQuery({
    queryKey: txKey("rules", from),
    queryFn: ({ signal }) => readWalletRules(from as Hex, signal),
    enabled: from !== null,
    staleTime: 15_000,
  });
  const { recipient, to, toHeld, address } = useRecipient(
    typed.to,
    from,
    wallets
  );
  const fromHeld = useHeld(from);
  const fee = useTransferFee({
    from,
    to,
    currencyAsset: facts.currencyAsset,
    now,
    setAside,
  });
  // A failed refetch can still carry the previous fee limit.
  const shown = fee.isError ? null : (fee.data ?? null);
  const amount = checkAmount({ typed: typed.amount, balance, quote: shown });
  const hold = holdFor({
    to,
    units: amount.units,
    toHeld,
    fromHeld,
    claimRuns: facts.names.has("PENDING_CLAIM"),
    now,
    locale,
  });
  const rulesSay = walletRulesLine({
    rules: answerOf(rules),
    identityKind: me.kind,
    amount: amount.units,
  });
  const earlier = useEarlierWaiting(from, now);
  const busy = phase.kind === "signing" || phase.kind === "sending";
  const plan = busy
    ? null
    : sendPlan({
        from,
        connected,
        to,
        units: amount.units,
        hold,
        rulesSay,
        earlier,
        shown,
        facts,
        networkId,
      });
  const max = mostToSend(balance, shown);
  const why =
    plan === null && !busy
      ? signWhy({
          to: typed.to,
          amount: typed.amount,
          networkKnown: networkId !== null,
        })
      : null;

  const sign = (ready: SendPlan) =>
    void signTransfer(ready, {
      config,
      locale,
      setPhase,
      go: (href) => router.push(href),
      feeAgain: async () => {
        await fee.refetch();
      },
      setAsideCover: (id) => setSetAside((prev) => new Set([...prev, id])),
    });

  return (
    <div className="tw-flex tw-flex-col tw-gap-4">
      {request.present && (
        <RequestSection
          locale={locale}
          id={`${ids}-request`}
          check={request.check}
          onOther={() => {
            request.clear();
            setToTyped("");
            setAmountTyped("");
          }}
        />
      )}

      <form
        className={`${TX_CARD} tw-flex tw-flex-col tw-gap-5`}
        onSubmit={(event) => {
          event.preventDefault();
          if (plan !== null && address?.confirm === true) {
            setPhase({ kind: "confirm" });
          } else if (plan !== null) {
            sign(plan);
          }
        }}
      >
        <FromField
          locale={locale}
          id={`${ids}-from`}
          from={from}
          holding={holding}
          left={left}
          balances={balances}
          connected={connected}
          busy={busy}
          rulesSay={rulesSay}
          onPick={(w) => {
            setPicked(w);
            setPhase(SEND_IDLE);
          }}
        />
        <ToField
          locale={locale}
          id={`${ids}-to`}
          value={typed.to}
          locked={locked}
          busy={busy}
          recipient={recipient}
          addressNote={address?.note ?? null}
          onType={(value) => {
            setToTyped(value);
            setPhase(SEND_IDLE);
          }}
        />
        <AmountField
          locale={locale}
          id={`${ids}-amount`}
          value={typed.amount}
          locked={locked}
          busy={busy}
          balance={balance}
          max={max}
          note={amount.note}
          hold={hold}
          onType={(value) => {
            setAmountTyped(value);
            setPhase(SEND_IDLE);
          }}
        />

        <div>
          <p className={CHAIN_LABEL_CLASS}>
            {t(locale, "transactions.send.fee.label")}
          </p>
          <SendFee
            locale={locale}
            hasRecipient={to !== null}
            failed={fee.isError}
            shown={shown}
          />
        </div>

        {amount.units !== null && shown !== null && (
          <TotalLine locale={locale} units={amount.units} shown={shown} />
        )}

        {phase.kind === "signing" && (
          <WalletCheckCard locale={locale} check={phase.check} />
        )}
        {plan !== null &&
          (phase.kind === "idle" ||
            phase.kind === "error" ||
            phase.kind === "feeChanged") && (
            <WalletCheckCard locale={locale} check={planCheck(plan)} />
          )}
        <SayLine locale={locale} say={earlier} />
        {phase.kind === "confirm" && plan !== null ? (
          <ConfirmBox
            locale={locale}
            id={`${ids}-confirm`}
            to={plan.to}
            onYes={() => sign(plan)}
            onNo={() => setPhase(SEND_IDLE)}
          />
        ) : (
          <SignButton locale={locale} phase={phase} ready={plan !== null} />
        )}
        <SayLine locale={locale} say={why} />
        {(phase.kind === "error" || phase.kind === "feeChanged") && (
          <p
            role="alert"
            className="tw-m-0 tw-text-sm tw-leading-6 tw-text-rose-300"
            data-error=""
          >
            {phase.kind === "feeChanged" ? (
              <FeeChangeNotice locale={locale} most={shown?.most} />
            ) : (
              phase.text
            )}
          </p>
        )}
      </form>
    </div>
  );
}

/** The identity's wallets that hold some; the form once they're read. */
function SendWallets({
  locale,
  wallet,
  connected,
  facts,
  me,
  networkId,
}: {
  readonly locale: SupportedLocale;
  readonly wallet: Hex;
  readonly connected: Hex | null;
  readonly facts: OpsFacts;
  readonly me: ChainIdentity;
  readonly networkId: Hex | null;
}) {
  const wallets = useMemo(
    () => me.wallets.map((w) => w.toLowerCase() as Hex),
    [me]
  );
  const balances = useBalances(wallets, facts.currencyAsset);
  if (balances.isPending) {
    return (
      <p role="status" className="tw-text-sm tw-text-iron-400">
        {t(locale, "transactions.send.from.reading")}
      </p>
    );
  }
  if (balances.isError) {
    return (
      <TxStatus
        locale={locale}
        kind="error"
        onRetry={() => void balances.refetch()}
      />
    );
  }
  const { holding, left } = sendingWallets(wallets, balances.data);
  if (holding.length === 0) {
    return (
      <p
        className={`${TX_CARD} tw-m-0 tw-text-sm tw-text-iron-200`}
        data-empty=""
      >
        {t(locale, "transactions.send.from.empty")}
      </p>
    );
  }
  return (
    <SendForm
      locale={locale}
      wallet={wallet}
      connected={connected}
      facts={facts}
      me={me}
      wallets={wallets}
      balances={balances.data}
      holding={holding}
      left={left}
      networkId={networkId}
    />
  );
}

/** /transactions/send: $fake6529 from a wallet of your identity. */
export default function SendScreen() {
  const locale = useBrowserLocale();
  useSetTitle(t(locale, "transactions.send.title"));
  const { ready, open, wallet, connected, ops, network, identity } =
    useTxBase();

  const frame = (body: ReactNode) => (
    <TxFrame
      locale={locale}
      title={t(locale, "transactions.send.title")}
      lede={t(locale, "transactions.send.lede")}
    >
      {body}
    </TxFrame>
  );

  if (!ready) {
    return frame(<TxStatus locale={locale} kind="loading" />);
  }
  if (!open) {
    return frame(<TxStatus locale={locale} kind="closed" />);
  }
  if (wallet === null) {
    return frame(<TxSignIn locale={locale} />);
  }
  if (ops.isError || identity.isError || ops.data === null) {
    return frame(
      <TxStatus
        locale={locale}
        kind="error"
        onRetry={() => {
          void ops.refetch();
          void identity.refetch();
        }}
      />
    );
  }
  if (ops.isPending || identity.isPending) {
    return frame(<TxStatus locale={locale} kind="loading" />);
  }
  if (identity.data === null) {
    return frame(
      <p
        className={`${TX_CARD} tw-m-0 tw-text-sm tw-leading-6 tw-text-iron-200`}
        data-no-identity=""
      >
        {tRich(locale, "transactions.noIdentity.body", {
          link: (
            <Link key="link" href="/network/identity" className={TX_LINK}>
              {t(locale, "transactions.noIdentity.link")}
            </Link>
          ),
        })}
      </p>
    );
  }
  return frame(
    <SendWallets
      locale={locale}
      wallet={wallet}
      connected={connected}
      facts={ops.data}
      me={identity.data}
      networkId={network.data ?? null}
    />
  );
}
