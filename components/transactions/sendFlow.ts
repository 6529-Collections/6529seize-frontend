"use client";

import { useQuery } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import type { Hex } from "viem";
import type { Config } from "wagmi";

import { formatFake6529 } from "@/components/chain-identity/chainAmount";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import { readWalletBalance } from "@/lib/chain-identity/state";
import {
  checkRequest,
  decodeAsk,
  type PayAsk,
  type RequestCheck,
} from "@/lib/chain-transactions/ask";
import {
  draftChecked,
  quote,
  signAndSubmit,
  type Quote,
} from "@/lib/chain-transactions/flow";
import {
  pickCover,
  readAccountKind,
  readCovers,
  readIdentityByHandle,
  readWalletRules,
  type OpsFacts,
} from "@/lib/chain-transactions/reads";
import {
  addressFacts,
  checkRecipient,
  handleOf,
  signedCheck,
  transferAsk,
  walletCheck,
  type Hold,
  type Recipient,
  type WalletCheck,
} from "@/lib/chain-transactions/send";
import {
  keepRecord,
  markReplaced,
  placeGone,
  signedRecord,
} from "@/lib/chain-transactions/status";

import { signErrorText, unanswered } from "./txErrors";
import { txKey, useHeld } from "./useTxBase";

/**
 * What Send reads and does, apart from its screen: the request a link
 * carries, the balances, the recipient, the fee, and the signing.
 */

export type SendPhase =
  | { readonly kind: "idle" }
  | { readonly kind: "confirm" }
  /** The wallet is open; `check` is what to compare in its request. */
  | { readonly kind: "signing"; readonly check: WalletCheck }
  | { readonly kind: "sending" }
  | { readonly kind: "error"; readonly text: string };

export const SEND_IDLE: SendPhase = { kind: "idle" };

const TRANSFER = "0x0901";

/** A read as the checks take it: undefined while asked, "unknown" if it failed. */
export function answerOf<T>(read: {
  readonly isPending: boolean;
  readonly isError: boolean;
  readonly data: T | undefined;
}): T | "unknown" | undefined {
  if (read.isPending) {
    return undefined;
  }
  return read.isError ? "unknown" : read.data;
}

/** The first of `wanted` that holds some, else the first wallet that does. */
export function pickFrom(
  holding: readonly Hex[],
  wanted: readonly (Hex | null)[]
): Hex | null {
  const found = wanted.find((w) => w !== null && holding.includes(w));
  return found ?? holding[0] ?? null;
}

/** Told when the page drops the link's request; "hashchange" tells the rest. */
const HASH_DROPPED = "6529:transactions-hash";

function subscribeHash(onChange: () => void): () => void {
  globalThis.addEventListener("hashchange", onChange);
  globalThis.addEventListener(HASH_DROPPED, onChange);
  return () => {
    globalThis.removeEventListener("hashchange", onChange);
    globalThis.removeEventListener(HASH_DROPPED, onChange);
  };
}

const hashSnapshot = (): string | null => {
  const value = globalThis.location.hash.replace(/^#/, "");
  return value === "" ? null : value;
};

const serverHash = (): null => null;

/** A link's request as checked: the request, or why it isn't one. */
export type RequestRead =
  | { readonly ok: true; readonly signer: Hex; readonly ask: PayAsk }
  | Extract<RequestCheck, { readonly ok: false }>;

/** The payment request a link carries, checked; null when there is none. */
export function useRequest(currencyAsset: Hex | null) {
  const hash = useSyncExternalStore(subscribeHash, hashSnapshot, serverHash);
  const check = useQuery({
    queryKey: txKey("request", hash, currencyAsset),
    queryFn: async (): Promise<RequestRead> => {
      const value = decodeAsk(hash ?? "");
      const result = await checkRequest(value, Date.now(), async (wallet) => {
        const rules = await readWalletRules(wallet);
        return typeof rules === "object" && rules !== null
          ? rules.members
          : null;
      });
      if (!result.ok) {
        return result;
      }
      const ask = value as PayAsk;
      return ask.asset.toLowerCase() === currencyAsset
        ? { ...result, ask }
        : { ok: false, key: "transactions.ask.check.notRequest" };
    },
    enabled: hash !== null && currencyAsset !== null,
    staleTime: Infinity,
  });
  const clear = () => {
    globalThis.history.replaceState(null, "", globalThis.location.pathname);
    globalThis.dispatchEvent(new Event(HASH_DROPPED));
  };
  const asked = check.data?.ok === true ? check.data.ask : null;
  return { present: hash !== null, check, asked, clear };
}

/** Each wallet's $fake6529, by wallet. */
export function useBalances(
  wallets: readonly Hex[],
  currencyAsset: Hex | null
) {
  return useQuery({
    queryKey: txKey("balances", wallets, currencyAsset),
    queryFn: async ({ signal }) =>
      new Map(
        await Promise.all(
          wallets.map(
            async (w) =>
              [
                w,
                await readWalletBalance(w, currencyAsset as Hex, signal),
              ] as const
          )
        )
      ),
    enabled: wallets.length > 0 && currencyAsset !== null,
    staleTime: 10_000,
  });
}

/**
 * The recipient as typed, checked: a handle or a 64-digit account is
 * asked about once typing stops.
 */
export function useRecipient(
  typed: string,
  from: Hex | null,
  ownWallets: readonly Hex[]
) {
  const settled = useDebouncedValue(typed.trim(), 300);
  const handle = /^0x/i.test(settled) ? null : handleOf(settled);
  const handleRead = useQuery({
    queryKey: txKey("handle", handle),
    queryFn: ({ signal }) => readIdentityByHandle(handle as string, signal),
    enabled: handle !== null,
    staleTime: 30_000,
  });
  const account = /^0x[0-9a-fA-F]{64}$/.test(settled)
    ? settled.toLowerCase()
    : null;
  const accountRead = useQuery({
    queryKey: txKey("account", account),
    queryFn: ({ signal }) => readAccountKind(account as string, signal),
    enabled: account !== null,
    staleTime: 30_000,
  });
  const typedHandle = /^0x/i.test(typed.trim()) ? null : handleOf(typed);
  const recipient: Recipient = checkRecipient(typed, from, {
    handle:
      typedHandle === null || typedHandle !== handle
        ? undefined
        : answerOf(handleRead),
    accountKind: accountRead.data,
  });
  const to = recipient.ok ? (recipient.to as Hex) : null;
  const toHeld = useHeld(to);
  const address =
    to === null ? null : addressFacts(to, ownWallets, toHeld.data);
  return { recipient, to, toHeld, address };
}

/**
 * The fee, from a draft of this transfer: sponsored where an allowance
 * covers it and the draft says it pays.
 */
export function useTransferFee(input: {
  readonly from: Hex | null;
  readonly to: Hex | null;
  readonly currencyAsset: Hex;
  readonly now: number;
  readonly setAside: ReadonlySet<string>;
}) {
  const { from, to, currencyAsset } = input;
  const covers = useQuery({
    queryKey: txKey("covers", from),
    queryFn: ({ signal }) => readCovers(from as Hex, signal),
    enabled: from !== null,
    staleTime: 30_000,
  });
  const cover = pickCover(
    covers.data ?? null,
    TRANSFER,
    input.now,
    input.setAside
  );
  return useQuery({
    queryKey: txKey("quote", from, to, cover?.allowanceId ?? null),
    queryFn: ({ signal }) =>
      quote(
        (c) =>
          transferAsk({
            from: from as Hex,
            to: to as Hex,
            amount: 1n,
            currencyAsset,
            cover: c,
          }),
        cover,
        signal
      ),
    enabled: from !== null && to !== null && !covers.isPending,
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
}

/** What a transfer needs before the wallet signs it. */
export interface SendPlan {
  readonly from: Hex;
  readonly to: Hex;
  readonly amount: bigint;
  readonly hold: Hold;
  readonly shown: Quote;
  readonly facts: OpsFacts;
  readonly networkId: Hex;
}

/** What signing needs from the screen. */
interface SendDeps {
  readonly config: Config;
  readonly locale: SupportedLocale;
  readonly setPhase: (phase: SendPhase) => void;
  readonly go: (href: string) => void;
  /** Reads the fee again; the new limit, if the read answers. */
  readonly feeAgain: () => Promise<bigint | null>;
  /** Sets a refused sponsorship aside. */
  readonly setAsideCover: (allowanceId: string) => void;
}

/** After a refusal: the fee again, a sponsorship set aside, or the words. */
async function afterRefusal(
  plan: SendPlan,
  deps: SendDeps,
  error: unknown
): Promise<void> {
  const { locale, setPhase } = deps;
  // A fee limit above the one shown: show the new one, then sign again.
  if (
    error instanceof ChainOperationError &&
    error.values["problems"]?.includes("higher than this page showed") === true
  ) {
    const most = (await deps.feeAgain()) ?? plan.shown.most;
    setPhase({
      kind: "error",
      text: t(locale, "transactions.send.feesRose", {
        most: formatFake6529(locale, most, true),
      }),
    });
    return;
  }
  // A sponsorship the node refused is set aside; the wallet's own fee shows.
  const message = error instanceof Error ? error.message : String(error);
  if (plan.shown.cover !== null && /0x030[678]/i.test(message)) {
    deps.setAsideCover(plan.shown.cover.allowanceId);
  }
  setPhase({ kind: "error", text: signErrorText(locale, error, "send") });
}

/** What to compare in the wallet for `plan`, before its draft is back. */
export const planCheck = (plan: SendPlan): WalletCheck =>
  walletCheck({
    amount: plan.amount,
    to: plan.to,
    cover: plan.shown.cover,
  });

/** Drafts, checks, signs and sends the transfer; goes to its record. */
export async function signTransfer(
  plan: SendPlan,
  deps: SendDeps
): Promise<void> {
  const { setPhase, go } = deps;
  const ask = transferAsk({
    from: plan.from,
    to: plan.to,
    amount: plan.amount,
    currencyAsset: plan.facts.currencyAsset,
    cover: plan.shown.cover,
  });
  setPhase({ kind: "signing", check: planCheck(plan) });
  let txId: Hex | null = null;
  try {
    const checked = await draftChecked(ask, {
      networkId: plan.networkId,
      ruleVersion: plan.facts.ruleVersion,
      maxValidityMs: plan.facts.maxValidityMs,
      mostFee: plan.shown.most,
      mostWork: plan.shown.maxWork,
      clock: Date.now(),
      schemas: plan.facts.schemas,
    });
    txId = checked.txId;
    // The card now reads the message the wallet is given, its fee limit too.
    setPhase({
      kind: "signing",
      check:
        signedCheck(checked.typedData.message, plan.shown.cover) ??
        planCheck(plan),
    });
    await signAndSubmit(deps.config, plan.from, checked, () => {
      setPhase({ kind: "sending" });
      // What was signed, from the wallet's checked copy of the draft.
      const record = signedRecord("send", checked, {
        heldUntil: plan.hold.state === "waits" ? plan.hold.until : null,
        sponsor: plan.shown.cover?.sponsor ?? null,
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
    await afterRefusal(plan, deps, error);
  }
}
