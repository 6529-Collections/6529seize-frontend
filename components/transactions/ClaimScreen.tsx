"use client";

import {
  useQueries,
  useQuery,
  type UseQueryResult,
} from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useId, useMemo, useState, type ReactNode } from "react";
import type { Hex } from "viem";
import { useConfig, type Config } from "wagmi";

import { formatFake6529 } from "@/components/chain-identity/chainAmount";
import {
  CHAIN_HINT_CLASS,
  shortHex,
} from "@/components/chain-identity/chainIdentityUi";
import Button from "@/components/utils/button/Button";
import { useSetTitle } from "@/contexts/TitleContext";
import { useMinuteClock } from "@/hooks/device-signing/useMinuteClock";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatUtcDateTime } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t, tRich, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";
import { chainGateway } from "@/lib/chain-identity/gateway";
import {
  claimable,
  claimAsk,
  claimAskProblem,
  claimCheck,
  claimSignedCheck,
  claimWalletCheck,
  defaultPick,
  senderAddress,
  soonestFirst,
  type ClaimCheck,
  type ClaimWalletCheck,
} from "@/lib/chain-transactions/claim";
import {
  draftChecked,
  quote,
  signAndSubmit,
  type Quote,
} from "@/lib/chain-transactions/flow";
import type { HeldItem, OpsFacts } from "@/lib/chain-transactions/reads";
import type { Say } from "@/lib/chain-transactions/send";
import {
  keepRecord,
  markReplaced,
  placeGone,
  signedRecord,
} from "@/lib/chain-transactions/status";

import { signErrorText, unanswered } from "./txErrors";
import {
  SayLine,
  TX_CARD,
  TxConnectLine,
  TxFrame,
  TxSignIn,
  TxStatus,
  WalletCheckFrame,
  WalletField,
} from "./txUi";
import { txKey, useEarlierWaiting, useHeld, useTxBase } from "./useTxBase";

type Phase =
  | { readonly kind: "idle" }
  /** The wallet is open; `check` is what to compare in its request. */
  | { readonly kind: "signing"; readonly check: ClaimWalletCheck }
  | { readonly kind: "sending" }
  | { readonly kind: "error"; readonly text: string };

const IDLE: Phase = { kind: "idle" };

const BUTTON: Readonly<Record<Phase["kind"], MessageKey>> = {
  idle: "transactions.claim.sign",
  signing: "transactions.signing",
  sending: "transactions.sending",
  error: "transactions.claim.sign",
};

/** Each sender by its handle, where its wallet is in an identity. */
function useSenderName(items: readonly HeldItem[]) {
  const senders = useMemo(
    () => [
      ...new Set(
        items.flatMap((i) => {
          const address = senderAddress(i.other);
          return address === null ? [] : [address];
        })
      ),
    ],
    [items]
  );
  const reads = useQueries({
    queries: senders.map((address) => ({
      queryKey: txKey("by-wallet", address),
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        chainGateway.getIdentityByWallet(address, signal),
      staleTime: 60_000,
    })),
  });
  return (other: string): string => {
    const address = senderAddress(other);
    const handle =
      address === null ? null : reads[senders.indexOf(address)]?.data?.handle;
    return handle ? `@${handle}` : shortHex(address ?? other);
  };
}

/**
 * The transfers chosen: the soonest to go back at first, up to a claim's
 * most, until the person changes them. A new list starts again.
 */
function useClaimPick(items: readonly HeldItem[], max: number) {
  const listKey = `${max}:${items.map((i) => i.pendingId).join(",")}`;
  const [pick, setPick] = useState<{
    readonly listKey: string;
    readonly ids: ReadonlySet<Hex>;
  } | null>(null);
  const first = useMemo(() => new Set(defaultPick(items, max)), [items, max]);
  const chosen: ReadonlySet<Hex> = pick?.listKey === listKey ? pick.ids : first;
  const toggle = (id: Hex) => {
    const next = new Set(chosen);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setPick({ listKey, ids: next });
  };
  return { chosen, toggle };
}

/** What a claim needs before the wallet signs it. */
interface ClaimPlan {
  readonly wallet: Hex;
  readonly ids: readonly Hex[];
  /** What each chosen transfer holds, by its id, from the held read. */
  readonly amounts: ReadonlyMap<Hex, bigint>;
  readonly shown: Quote;
  readonly ops: OpsFacts;
  readonly networkId: Hex;
  /** Each chosen transfer, for the card that says what to compare. */
  readonly picked: readonly HeldItem[];
}

/** What to compare in the wallet for `plan`, before its draft is back. */
const planCheck = (plan: ClaimPlan): ClaimWalletCheck =>
  claimWalletCheck(plan.ids, plan.picked);

/**
 * What to compare in the wallet's request for a claim, as the 6529
 * validator app's Claim table says it: each pendingId's end, with its
 * transfer, in the wallet's order, and, once the draft is back, the fee
 * limit with its plain reading.
 */
function ClaimCheckCard({
  locale,
  check,
  senderName,
}: {
  readonly locale: SupportedLocale;
  readonly check: ClaimWalletCheck;
  readonly senderName: (other: string) => string;
}) {
  return (
    <WalletCheckFrame locale={locale}>
      <li>
        {tRich(
          locale,
          check.ids.length === 1
            ? "transactions.check.pendingIdsOne"
            : "transactions.check.pendingIdsMany",
          {
            field: <WalletField key="field">pendingIds</WalletField>,
            count: check.ids.length,
          }
        )}
        <ul className="tw-mb-0 tw-mt-1 tw-list-none tw-pl-0">
          {check.ids.map((id) => (
            <li key={id.end} data-check-id="">
              {tRich(locale, "transactions.check.pendingId", {
                end: <WalletField key="end">{id.end}</WalletField>,
                what:
                  id.item === null
                    ? ""
                    : t(locale, "transactions.claim.item", {
                        amount: formatFake6529(locale, id.item.amount),
                        sender: senderName(id.item.other),
                      }),
              })}
            </li>
          ))}
        </ul>
      </li>
      {check.maxFeeRaw !== null && check.maxFee !== null && (
        <li>
          {tRich(locale, "transactions.check.maxFee", {
            field: <WalletField key="field">maxFee</WalletField>,
            raw: <WalletField key="raw">{check.maxFeeRaw}</WalletField>,
            amount: check.maxFee,
          })}
        </li>
      )}
    </WalletCheckFrame>
  );
}

/** Drafts, checks, signs and sends the claim; goes to its record. */
async function signClaim(
  plan: ClaimPlan,
  deps: {
    readonly config: Config;
    readonly locale: SupportedLocale;
    readonly setPhase: (phase: Phase) => void;
    readonly go: (href: string) => void;
  }
): Promise<void> {
  const { config, locale, setPhase, go } = deps;
  const ask = claimAsk(plan.wallet, plan.ids);
  const problem = claimAskProblem(ask);
  if (problem !== null) {
    setPhase({
      kind: "error",
      text: t(locale, problem.key, problem.values ?? {}),
    });
    return;
  }
  setPhase({ kind: "signing", check: planCheck(plan) });
  let txId: Hex | null = null;
  try {
    const checked = await draftChecked(ask, {
      networkId: plan.networkId,
      ruleVersion: plan.ops.ruleVersion,
      maxValidityMs: plan.ops.maxValidityMs,
      mostFee: plan.shown.most,
      mostWork: plan.shown.maxWork,
      clock: Date.now(),
      schemas: plan.ops.schemas,
    });
    txId = checked.txId;
    // The card now reads the message the wallet is given, its fee limit too.
    setPhase({
      kind: "signing",
      check:
        claimSignedCheck(checked.typedData.message, plan.picked) ??
        planCheck(plan),
    });
    await signAndSubmit(config, plan.wallet, checked, () => {
      setPhase({ kind: "sending" });
      // What was signed, from the wallet's checked copy of the draft.
      const record = signedRecord("claim", checked, {
        claimAmounts: plan.amounts,
        signedAt: Date.now(),
      });
      if (record !== null) {
        keepRecord(record);
      }
    });
    go(`/transactions/${checked.txId}`);
  } catch (error) {
    if (txId !== null && placeGone(error)) {
      markReplaced(txId);
      go(`/transactions/${txId}`);
      return;
    }
    if (txId !== null && unanswered(error)) {
      go(`/transactions/${txId}`);
      return;
    }
    setPhase({ kind: "error", text: signErrorText(locale, error, "claim") });
  }
}

/** The fee: about and at most, from a draft of this claim. */
function ClaimFee({
  locale,
  count,
  max,
  shown,
  failed,
}: {
  readonly locale: SupportedLocale;
  readonly count: number;
  readonly max: number;
  readonly shown: Quote | null;
  readonly failed: boolean;
}) {
  const note = (
    <p className={CHAIN_HINT_CLASS}>
      {t(locale, "transactions.claim.fee.note")}
    </p>
  );
  if (count === 0 || count > max) {
    return note;
  }
  if (shown === null) {
    return failed ? null : (
      <p role="status" className="tw-m-0 tw-text-sm tw-text-iron-400">
        {t(locale, "transactions.send.fee.reading")}
      </p>
    );
  }
  return (
    <>
      <p className="tw-m-0 tw-text-sm tw-text-iron-100" data-fee="">
        {t(locale, "transactions.fee.value", {
          about: formatFake6529(locale, shown.about, true),
          most: formatFake6529(locale, shown.most, true),
        })}
      </p>
      {note}
    </>
  );
}

/** What arrives, or why the claim can't go. */
function ClaimCheckLine({
  locale,
  check,
  shown,
  feeError,
  wallet,
}: {
  readonly locale: SupportedLocale;
  readonly check: ClaimCheck;
  readonly shown: Quote | null;
  readonly feeError: unknown;
  readonly wallet: Hex;
}) {
  if (!check.ok) {
    return <SayLine locale={locale} say={check.why} />;
  }
  if (shown !== null) {
    return (
      <p className="tw-m-0 tw-text-sm tw-leading-6 tw-text-emerald-300">
        {t(locale, "transactions.claim.arrives", {
          amount: formatFake6529(
            locale,
            check.total > shown.about ? check.total - shown.about : 0n
          ),
          wallet: shortHex(wallet),
        })}
      </p>
    );
  }
  if (feeError === null) {
    return null;
  }
  return (
    <p role="alert" className="tw-m-0 tw-text-sm tw-leading-6 tw-text-rose-300">
      {signErrorText(locale, feeError, "claim")}
    </p>
  );
}

/** The held transfers, each with its box. */
function ClaimItems({
  locale,
  items,
  chosen,
  onToggle,
  senderName,
}: {
  readonly locale: SupportedLocale;
  readonly items: readonly HeldItem[];
  readonly chosen: ReadonlySet<Hex>;
  readonly onToggle: (id: Hex) => void;
  readonly senderName: (other: string) => string;
}) {
  const ids = useId();
  return (
    <ul className="tw-m-0 tw-list-none tw-p-0" data-claim="items">
      {items.map((item) => {
        const id = `${ids}-${item.pendingId}`;
        return (
          <li
            key={item.pendingId}
            className="tw-border-0 tw-border-b tw-border-solid tw-border-white/[0.06] last:tw-border-b-0"
          >
            <label
              htmlFor={id}
              className="tw-flex tw-cursor-pointer tw-items-start tw-gap-3 tw-py-3"
            >
              <input
                id={id}
                type="checkbox"
                className="tw-mt-1 tw-size-4 tw-shrink-0 tw-accent-primary-500"
                checked={chosen.has(item.pendingId)}
                onChange={() => onToggle(item.pendingId)}
              />
              <span className="tw-min-w-0 tw-flex-1">
                <span className="tw-block tw-text-sm tw-font-semibold tw-text-iron-50">
                  {t(locale, "transactions.claim.item", {
                    amount: formatFake6529(locale, item.amount),
                    sender: senderName(item.other),
                  })}
                </span>
                <span className="tw-block tw-text-xs tw-text-iron-400">
                  {t(locale, "transactions.claim.backOn", {
                    date: formatUtcDateTime(locale, item.expiresAt),
                  })}
                </span>
              </span>
            </label>
          </li>
        );
      })}
    </ul>
  );
}

/** The plan once everything a claim needs is read and checked; else null. */
function claimPlan(input: {
  readonly wallet: Hex | null;
  readonly connected: Hex | null;
  readonly picked: readonly HeldItem[];
  readonly check: ClaimCheck;
  readonly shown: Quote | null;
  readonly ops: OpsFacts | null | undefined;
  readonly networkId: Hex | null | undefined;
  readonly earlier: Say | null;
}): ClaimPlan | null {
  const { wallet, check, shown, ops, networkId } = input;
  if (
    wallet === null ||
    input.connected !== wallet ||
    input.earlier !== null ||
    !check.ok ||
    shown === null ||
    ops === null ||
    ops === undefined ||
    networkId === null ||
    networkId === undefined
  ) {
    return null;
  }
  return {
    wallet,
    ids: input.picked.map((i) => i.pendingId),
    amounts: new Map(input.picked.map((i) => [i.pendingId, i.amount])),
    shown,
    ops,
    networkId,
    picked: input.picked,
  };
}

/** The fee for the chosen transfers, from a draft of this claim. */
function useClaimFee(
  wallet: Hex | null,
  ids: readonly Hex[],
  max: number
): UseQueryResult<Quote> {
  return useQuery({
    queryKey: txKey("claim-quote", wallet, ids.join(",")),
    queryFn: ({ signal }) =>
      quote(() => claimAsk(wallet as Hex, ids), null, signal),
    enabled: wallet !== null && ids.length > 0 && ids.length <= max,
    staleTime: 30_000,
    retry: false,
  });
}

/** /transactions/claim: the held transfers waiting for the connected wallet. */
export default function ClaimScreen() {
  const locale = useBrowserLocale();
  useSetTitle(t(locale, "transactions.claim.title"));
  const router = useRouter();
  const config = useConfig();
  const { ready, open, wallet, connected, ops, network } = useTxBase();
  const now = useMinuteClock();
  const held = useHeld(wallet, open);
  const facts =
    typeof held.data === "object" && held.data !== null ? held.data : null;
  const items = useMemo(
    () => (facts === null ? [] : soonestFirst(claimable(facts.waitingForYou))),
    [facts]
  );
  const senderName = useSenderName(items);
  const max = facts?.claimMax ?? 16;
  const { chosen, toggle } = useClaimPick(items, max);
  const [phase, setPhase] = useState<Phase>(IDLE);

  const picked = items.filter((i) => chosen.has(i.pendingId));
  const pickedIds = picked.map((i) => i.pendingId);
  const fee = useClaimFee(wallet, pickedIds, max);
  const shown = fee.data ?? null;
  const check = claimCheck(picked, shown?.most ?? null, max, (ms) =>
    formatUtcDateTime(locale, ms)
  );
  const earlier = useEarlierWaiting(wallet, now);
  const busy = phase.kind === "signing" || phase.kind === "sending";
  const plan = busy
    ? null
    : claimPlan({
        wallet,
        connected,
        picked,
        check,
        shown,
        ops: ops.data,
        networkId: network.data,
        earlier,
      });

  const frame = (body: ReactNode) => (
    <TxFrame
      locale={locale}
      title={t(locale, "transactions.claim.title")}
      lede={t(locale, "transactions.claim.lede")}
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
  if (held.isError || held.data === "unknown") {
    return frame(
      <SayLine
        locale={locale}
        say={{ tone: "dim", key: "transactions.claim.unread" }}
      />
    );
  }
  if (held.isPending) {
    return frame(<TxStatus locale={locale} kind="loading" />);
  }
  if (!facts?.holdsNow) {
    return frame(
      <p className="tw-m-0 tw-text-sm tw-text-iron-300" data-claim="off">
        {t(locale, "transactions.claim.off")}
      </p>
    );
  }
  if (items.length === 0) {
    return frame(
      <p
        className={`${TX_CARD} tw-m-0 tw-text-sm tw-text-iron-200`}
        data-claim="none"
      >
        {t(locale, "transactions.claim.none")}
      </p>
    );
  }

  return frame(
    <form
      className={`${TX_CARD} tw-flex tw-flex-col tw-gap-5`}
      onSubmit={(event) => {
        event.preventDefault();
        if (plan !== null) {
          void signClaim(plan, {
            config,
            locale,
            setPhase,
            go: (href) => router.push(href),
          });
        }
      }}
    >
      <fieldset
        className="tw-m-0 tw-min-w-0 tw-border-0 tw-p-0"
        disabled={busy}
      >
        <legend className="tw-mb-2 tw-p-0 tw-text-sm tw-font-medium tw-text-iron-300">
          {t(locale, "transactions.claim.wallet", { wallet: shortHex(wallet) })}
        </legend>
        <ClaimItems
          locale={locale}
          items={items}
          chosen={chosen}
          onToggle={(id) => {
            toggle(id);
            setPhase(IDLE);
          }}
          senderName={senderName}
        />
      </fieldset>
      {!facts.complete && (
        <SayLine
          locale={locale}
          say={{ tone: "dim", key: "transactions.claim.incomplete" }}
        />
      )}

      <div>
        <p className="tw-mb-1.5 tw-mt-0 tw-text-sm tw-font-medium tw-text-iron-300">
          {t(locale, "transactions.send.fee.label")}
        </p>
        <ClaimFee
          locale={locale}
          count={pickedIds.length}
          max={max}
          shown={shown}
          failed={fee.isError}
        />
      </div>

      <div data-claim="check">
        <ClaimCheckLine
          locale={locale}
          check={check}
          shown={shown}
          feeError={fee.error}
          wallet={wallet}
        />
      </div>

      {phase.kind === "signing" && (
        <ClaimCheckCard
          locale={locale}
          check={phase.check}
          senderName={senderName}
        />
      )}
      {plan !== null && (phase.kind === "idle" || phase.kind === "error") && (
        <ClaimCheckCard
          locale={locale}
          check={planCheck(plan)}
          senderName={senderName}
        />
      )}
      <SayLine locale={locale} say={earlier} />
      <TxConnectLine locale={locale} wallet={wallet} connected={connected} />
      <Button
        variant="primary"
        size="lg"
        type="submit"
        disabled={plan === null}
        loading={busy}
        fullWidth
      >
        {t(locale, BUTTON[phase.kind])}
      </Button>
      {phase.kind === "signing" && (
        <p role="status" className="tw-m-0 tw-text-sm tw-text-iron-300">
          {t(locale, "transactions.signingNote")}
        </p>
      )}
      {phase.kind === "error" && (
        <p
          role="alert"
          className="tw-m-0 tw-text-sm tw-leading-6 tw-text-rose-300"
          data-error=""
        >
          {phase.text}
        </p>
      )}
    </form>
  );
}
