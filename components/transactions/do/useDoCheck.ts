"use client";

import { useQuery } from "@tanstack/react-query";

import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import "@/i18n/namespaces/transactions";
import type {
  DoBody,
  DoContext,
  DoEntry,
  DoFound,
  DoSay,
} from "@/lib/chain-transactions/do/entry";
import { pickKey } from "@/lib/chain-transactions/do/picks";
import { reviewCheck } from "@/lib/chain-transactions/do/reviewCheck";

import { txKey } from "../useTxBase";

/**
 * Where the entry's check of the body shown stands (reviewCheck.ts):
 * - waiting: the form isn't filled in yet, or the guard has words;
 * - checking: the check runs for the body shown;
 * - clear: nothing to refuse, or the entry has no check;
 * - refused: the entry's words, and nothing is signed;
 * - unchecked: the check couldn't read what it needed; the words say so,
 *   nothing is signed, and the person can try again.
 */
export type DoCheck =
  | { readonly kind: "waiting" | "checking" | "clear" }
  | { readonly kind: "refused"; readonly say: DoSay }
  | {
      readonly kind: "unchecked";
      readonly say: DoSay;
      readonly retry: () => void;
    };

/** reviewCheck's own words for a check that couldn't read what it needed. */
const UNCHECKED = {
  kind: "unchecked",
  say: { words: "transactions.doCheck.unchecked" },
} as const;

/**
 * The entry's check at review, run under the body it checks: the query's
 * key is the body, what the picks found and what the screen read, so a
 * change to any of them drops the run under way (its signal stops it) and
 * starts one for what is shown now, and an answer shows only for what it
 * was about. No draft is asked for until it comes back clear.
 */
export function useDoCheck(input: {
  readonly entry: DoEntry;
  readonly body: DoBody;
  readonly reads: unknown;
  readonly ctx: DoContext;
  readonly found: DoFound;
  /** Whether the form is filled in and the guard has nothing to say. */
  readonly ready: boolean;
}): DoCheck {
  const { entry, body, reads, ctx, found, ready } = input;
  const checks = entry.check !== undefined;
  const key = ready && checks ? pickKey([body, found, reads]) : null;
  const settled = useDebouncedValue(key, 400);
  const asked = useQuery({
    queryKey: txKey(
      "do-check",
      entry.slug,
      ctx.wallet,
      ctx.identity?.id ?? null,
      ctx.params,
      key
    ),
    queryFn: ({ signal }) =>
      reviewCheck(entry, body, reads, { ...ctx, signal }, found),
    enabled: key !== null && settled === key,
    staleTime: 15_000,
    retry: false,
  });
  if (!ready) {
    return { kind: "waiting" };
  }
  if (!checks) {
    return { kind: "clear" };
  }
  const answer = asked.isError ? UNCHECKED : asked.data;
  // A stopped answer is about a body no longer shown, and never shows.
  if (answer === undefined || answer.kind === "stopped") {
    return { kind: "checking" };
  }
  if (answer.kind === "unchecked") {
    return { ...answer, retry: () => void asked.refetch() };
  }
  return answer;
}
