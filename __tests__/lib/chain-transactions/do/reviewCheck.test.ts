/**
 * @jest-environment node
 */
import type {
  DoBody,
  DoContext,
  DoEntry,
  DoSay,
} from "@/lib/chain-transactions/do/entry";
import { reviewCheck } from "@/lib/chain-transactions/do/reviewCheck";

/**
 * An entry's check at review (lib/chain-transactions/do/reviewCheck.ts):
 * nothing is signed unless it comes back clear, and an answer about a body
 * no longer shown never shows. Made-up data.
 */

const TAKEN: DoSay = { words: "transactions.groups.assets" };
const UNCHECKED = {
  kind: "unchecked",
  say: { words: "transactions.doCheck.unchecked" },
};

const ctxFor = (signal: AbortSignal): DoContext => ({
  wallet: null,
  identity: null,
  params: {},
  signal,
});

const running = () => ctxFor(new AbortController().signal);

/** A check whose answers the test gives, one per body, by its `id`. */
function heldCheck() {
  const answers = new Map<unknown, (say: DoSay | null) => void>();
  const failures = new Map<unknown, (error: Error) => void>();
  const entry: Pick<DoEntry, "check"> = {
    check: (body: DoBody) =>
      new Promise((resolve, reject) => {
        answers.set(body["id"], resolve);
        failures.set(body["id"], reject);
      }),
  };
  return { entry, answers, failures };
}

describe("an entry's check at review", () => {
  it("is clear for an entry with none, and for a check that finds nothing", async () => {
    await expect(reviewCheck({}, {}, null, running(), {})).resolves.toEqual({
      kind: "clear",
    });
    const nothing = { check: () => Promise.resolve(null) };
    await expect(
      reviewCheck(nothing, {}, null, running(), {})
    ).resolves.toEqual({ kind: "clear" });
  });

  it("gives its refusal in its own words", async () => {
    const taken = { check: () => Promise.resolve(TAKEN) };
    await expect(reviewCheck(taken, {}, null, running(), {})).resolves.toEqual({
      kind: "refused",
      say: TAKEN,
    });
  });

  it("says it couldn't check when its read fails, so nothing is signed", async () => {
    const failing = {
      check: () => Promise.reject(new Error("the node didn't answer")),
    };
    await expect(
      reviewCheck(failing, {}, null, running(), {})
    ).resolves.toEqual(UNCHECKED);
  });

  it("says it couldn't check when it gives neither null nor words, so nothing is signed", async () => {
    // What a check written around its types could give: none of these is
    // clear, and none is a refusal in words. The last writes an asset's
    // amount with no places, which no screen could write right.
    const noPlaces = {
      words: "transactions.clock",
      values: {
        amount: { kind: "amount", units: 1234n, asset: `0x${"cd".repeat(32)}` },
      },
    };
    for (const answer of [undefined, {}, { words: 5 }, "taken", 0, noPlaces]) {
      const odd = {
        check: () => Promise.resolve(answer as unknown as DoSay | null),
      };
      await expect(reviewCheck(odd, {}, null, running(), {})).resolves.toEqual(
        UNCHECKED
      );
    }
  });

  it("never shows an answer about a body the person has since changed", async () => {
    const { entry, answers, failures } = heldCheck();
    const first = new AbortController();
    const older = reviewCheck(entry, { id: 1 }, null, ctxFor(first.signal), {});
    // The body changes: the screen stops the first check and runs it again.
    first.abort();
    const newer = reviewCheck(entry, { id: 2 }, null, running(), {});
    answers.get(1)?.(TAKEN);
    answers.get(2)?.(null);
    await expect(older).resolves.toEqual({ kind: "stopped" });
    await expect(newer).resolves.toEqual({ kind: "clear" });

    const third = new AbortController();
    const failed = reviewCheck(
      entry,
      { id: 3 },
      null,
      ctxFor(third.signal),
      {}
    );
    third.abort();
    failures.get(3)?.(new Error("aborted"));
    await expect(failed).resolves.toEqual({ kind: "stopped" });
  });

  it("doesn't run for a body already changed", async () => {
    const check = jest.fn(() => Promise.resolve(null));
    const gone = new AbortController();
    gone.abort();
    await expect(
      reviewCheck({ check }, {}, null, ctxFor(gone.signal), {})
    ).resolves.toEqual({ kind: "stopped" });
    expect(check).not.toHaveBeenCalled();
  });

  it("stops for a body already changed when the entry has no check, too", async () => {
    const gone = new AbortController();
    gone.abort();
    expect(await reviewCheck({}, {}, null, ctxFor(gone.signal), {})).toEqual({
      kind: "stopped",
    });
    // A body still shown, with no check, is clear.
    expect(await reviewCheck({}, {}, null, running(), {})).toEqual({
      kind: "clear",
    });
  });

  it("says it couldn't check when reading its answer throws", async () => {
    const unreadable = {
      get words(): string {
        throw new Error("no words to read");
      },
    };
    const odd = {
      check: () => Promise.resolve(unreadable as unknown as DoSay),
    };
    const outcome: unknown = await reviewCheck(
      odd,
      {},
      null,
      running(),
      {}
    ).catch((error: unknown) => ({ threw: String(error) }));
    expect(outcome).toEqual(UNCHECKED);

    // A body changed while it ran stops, as before.
    const gone = new AbortController();
    const changing = {
      check: () => {
        gone.abort();
        return Promise.resolve(unreadable as unknown as DoSay);
      },
    };
    expect(
      await reviewCheck(changing, {}, null, ctxFor(gone.signal), {})
    ).toEqual({ kind: "stopped" });
  });
});
