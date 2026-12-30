import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";

import { useDoCheck } from "@/components/transactions/do/useDoCheck";
import type { MessageKey } from "@/i18n/messages";
import type {
  DoBody,
  DoContext,
  DoEntry,
  DoSay,
} from "@/lib/chain-transactions/do/entry";
import { DELEGATION_TEST_ENTRY } from "@/tests/support/doScreenEntries";

/**
 * The entry's check at review (useDoCheck.ts, on reviewCheck.ts): it runs
 * once the form is filled in and the guard has nothing to say, under the
 * body it checks. No draft is asked for until it is clear; a refusal shows
 * the entry's words; a check that couldn't read shows words and Try
 * again. A change to the body stops the run under way, and an answer
 * shows only for the body it was about.
 */

const CTX: DoContext = {
  wallet: null,
  identity: null,
  params: {},
  signal: new AbortController().signal,
};
const NO: DoSay = { words: "transactions.doScreen.cantFill" as MessageKey };
const BODY_A: DoBody = { useCase: 1 };
const BODY_B: DoBody = { useCase: 2 };

/** A check the test answers by hand, one call at a time. */
function handCheck() {
  const calls: {
    readonly body: DoBody;
    readonly signal: AbortSignal;
    readonly answer: (say: DoSay | null) => void;
    readonly fail: () => void;
  }[] = [];
  const check: NonNullable<DoEntry["check"]> = (body, _reads, ctx) =>
    new Promise((resolve, reject) => {
      calls.push({
        body,
        signal: ctx.signal,
        answer: resolve,
        fail: () => reject(new Error("read failed")),
      });
    });
  return { calls, check };
}

/** The props of the check's first render and of each rerender. */
type CheckProps = {
  readonly body: DoBody;
  readonly ready: boolean;
  readonly reads?: unknown;
};

function renderCheck(entry: DoEntry, body: DoBody = BODY_A, ready = true) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const wrapper = ({ children }: { readonly children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const initialProps: CheckProps = { body, ready };
  return renderHook(
    (props: CheckProps) =>
      useDoCheck({
        entry,
        body: props.body,
        reads: props.reads ?? null,
        ctx: CTX,
        found: {},
        ready: props.ready,
      }),
    { wrapper, initialProps }
  );
}

describe("useDoCheck", () => {
  it("is clear at once for an entry with no check, once the form is ready", () => {
    const view = renderCheck(DELEGATION_TEST_ENTRY, BODY_A, false);
    expect(view.result.current.kind).toBe("waiting");
    view.rerender({ body: BODY_A, ready: true });
    expect(view.result.current.kind).toBe("clear");
  });

  it("runs nothing while the form isn't ready", async () => {
    const { calls, check } = handCheck();
    renderCheck({ ...DELEGATION_TEST_ENTRY, check }, BODY_A, false);
    await new Promise((done) => setTimeout(done, 600));
    expect(calls).toHaveLength(0);
  });

  it("is checking until the check answers, then clear", async () => {
    const { calls, check } = handCheck();
    const view = renderCheck({ ...DELEGATION_TEST_ENTRY, check });
    expect(view.result.current.kind).toBe("checking");
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]?.body).toEqual(BODY_A);
    act(() => calls[0]?.answer(null));
    await waitFor(() => expect(view.result.current.kind).toBe("clear"));
  });

  it("shows the entry's own words when its check refuses", async () => {
    const { calls, check } = handCheck();
    const view = renderCheck({ ...DELEGATION_TEST_ENTRY, check });
    await waitFor(() => expect(calls).toHaveLength(1));
    act(() => calls[0]?.answer(NO));
    await waitFor(() =>
      expect(view.result.current).toEqual({ kind: "refused", say: NO })
    );
  });

  it("says it couldn't check when the check fails, and Try again runs it again", async () => {
    const { calls, check } = handCheck();
    const view = renderCheck({ ...DELEGATION_TEST_ENTRY, check });
    await waitFor(() => expect(calls).toHaveLength(1));
    act(() => calls[0]?.fail());
    await waitFor(() => expect(view.result.current.kind).toBe("unchecked"));
    const now = view.result.current;
    expect(now.kind === "unchecked" && now.say).toEqual({
      words: "transactions.doCheck.unchecked",
    });
    act(() => {
      if (now.kind === "unchecked") {
        now.retry();
      }
    });
    await waitFor(() => expect(calls).toHaveLength(2));
    act(() => calls[1]?.answer(null));
    await waitFor(() => expect(view.result.current.kind).toBe("clear"));
  });

  it("stops the run under way when the body changes, and checks the new body", async () => {
    const { calls, check } = handCheck();
    const view = renderCheck({ ...DELEGATION_TEST_ENTRY, check });
    await waitFor(() => expect(calls).toHaveLength(1));
    view.rerender({ body: BODY_B, ready: true });
    await waitFor(() => expect(calls[0]?.signal.aborted).toBe(true));
    await waitFor(() => expect(calls).toHaveLength(2));
    expect(calls[1]?.body).toEqual(BODY_B);
    // The old body's answer comes late: it never shows.
    act(() => calls[0]?.answer(NO));
    await new Promise((done) => setTimeout(done, 50));
    expect(view.result.current.kind).toBe("checking");
    act(() => calls[1]?.answer(null));
    await waitFor(() => expect(view.result.current.kind).toBe("clear"));
  });

  it("checks the same body again when what the screen read changes", async () => {
    const { calls, check } = handCheck();
    const view = renderCheck({ ...DELEGATION_TEST_ENTRY, check });
    await waitFor(() => expect(calls).toHaveLength(1));
    act(() => calls[0]?.answer(null));
    await waitFor(() => expect(view.result.current.kind).toBe("clear"));
    view.rerender({ body: BODY_A, ready: true, reads: { version: 2 } });
    await waitFor(() => expect(calls).toHaveLength(2));
    expect(calls[1]?.body).toEqual(BODY_A);
    act(() => calls[1]?.answer(NO));
    await waitFor(() => expect(view.result.current.kind).toBe("refused"));
  });

  it("shows an answer only for the body it was about", async () => {
    const { calls, check } = handCheck();
    const view = renderCheck({ ...DELEGATION_TEST_ENTRY, check });
    await waitFor(() => expect(calls).toHaveLength(1));
    act(() => calls[0]?.answer(null));
    await waitFor(() => expect(view.result.current.kind).toBe("clear"));
    view.rerender({ body: BODY_B, ready: true });
    expect(view.result.current.kind).toBe("checking");
    await waitFor(() => expect(calls).toHaveLength(2));
    act(() => calls[1]?.answer(NO));
    await waitFor(() => expect(view.result.current.kind).toBe("refused"));
  });
});
