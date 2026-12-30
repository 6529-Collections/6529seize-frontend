import type { Hex } from "viem";
import { RATER, TARGET } from "./chainDraftFixture";
import { echoDraft } from "./echoDraftFixture";
import { chainErrorMessage } from "@/components/chain-identity/chainErrorMessage";
import {
  chainGateway,
  ChainGatewayError,
  type ChainDraft,
  type ChainDraftRequest,
} from "@/lib/chain-identity/gateway";
import { ratingSet, type ChainActor } from "@/lib/chain-identity/identityOps";
import {
  ChainNonceGoneError,
  ChainOperationError,
  draftOperation,
  runOperation,
  submitSigned,
  withNonceRedraft,
  type ChainSigner,
} from "@/lib/chain-identity/operation";
import { runChainWrite } from "@/lib/chain-waves/signing";
import { voteSet } from "@/lib/chain-waves/ops";

jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGateway: {
    // The node is ready (set again after each reset): runChainWrite's
    // backstop reads that first.
    getReadiness: jest.fn(async () => ({ ready: true })),
    draft: jest.fn(),
    submit: jest.fn(),
    getTx: jest.fn(),
  },
}));
jest.mock("@/lib/chain-waves/followWrite", () => ({
  followWrite: jest.fn(async (draft: unknown) => draft),
  followRefusedNotFinal: jest.fn(async () => undefined),
}));

const gateway = chainGateway as unknown as Record<string, jest.Mock>;
const STORAGE_KEY = "6529.chainIdentity.sentNonces.v1";
const NOW = 1_764_000_100_000;
/** The window the gateway gives each draft. */
const EXPIRES = NOW + 3_600_000;
const SIG = `0x${"12".repeat(65)}` as Hex;
const IN_BLOCK = { status: "in_block", final: false, height: 12 };
const NONCE_GONE = "0x0301 NONCE, detail 7";
const NONCE_SENTENCE = "Another change from this wallet went first. Try again.";

/** A wallet of its own per test, so each test writes in its own namespace. */
const walletOf = (digit: string): Hex => `0x${digit.repeat(40)}`;
const keyIdOf = (wallet: Hex): Hex => `0x${"00".repeat(12)}${wallet.slice(2)}`;
const namespace = (wallet: Hex) => `${RATER}:${keyIdOf(wallet)}:0`;

const rating = (actor: ChainActor) =>
  ratingSet(RATER, actor, {
    matter: "REP",
    target: TARGET,
    category: "Art",
    value: 5n,
    priorVersion: 0,
  });
const byWallet = (wallet: Hex) => rating({ kind: "wallet", address: wallet });

const walletSigner = () => ({
  keyType: 1 as const,
  sign: jest.fn(async () => SIG),
});

/** Every draft the gateway made, in order. */
let drafted: ChainDraft[] = [];

/**
 * The gateway: it drafts at its head's next nonce, `headNonce`, unless the
 * request asks for one, and takes every submit.
 */
function gatewayAt(headNonce: bigint, expiresAt: number = EXPIRES): void {
  gateway["draft"]!.mockImplementation(async (request: ChainDraftRequest) => {
    const primaryType = request.opType === "VOTE_SET" ? "VoteSet" : "RatingSet";
    const draft = echoDraft(request, primaryType, headNonce, { expiresAt });
    drafted.push(draft);
    return draft;
  });
  gateway["submit"]!.mockResolvedValue({ accepted: true });
}

/**
 * Where the gateway has each drafted write, by the order it was drafted:
 * a status name, or null for nowhere (404). Two drafts of one nonce in one
 * window have one txId here: the later one's answer counts.
 */
function txs(...where: (string | null)[]): void {
  gateway["getTx"]!.mockImplementation(async (txId: Hex) => {
    const status = where[drafted.findLastIndex((draft) => draft.txId === txId)];
    return status === null || status === undefined
      ? null
      : { status, final: false, height: 12 };
  });
}

/** The nonce each draft request asked for, undefined where it asked none. */
const askedNonces = () =>
  gateway["draft"]!.mock.calls.map(
    ([request]) => (request as ChainDraftRequest).nonce
  );

/** Drafts, signs and submits a rating, and waits until a block holds it. */
const write = (wallet: Hex, signer: ChainSigner = walletSigner()) => {
  const { request, primaryType } = byWallet(wallet);
  return runOperation(request, primaryType, signer, undefined, "included");
};

/** Drafts and submits a rating, without waiting for a block. */
async function send(wallet: Hex): Promise<ChainDraft> {
  const { request, primaryType } = byWallet(wallet);
  const draft = await draftOperation(request, primaryType);
  await submitSigned(draft, [{ role: 0, keyType: 1, sig: SIG }]);
  return draft;
}

/** Drafts a rating, the way the next write would. */
const draftNext = (wallet: Hex) => {
  const { request, primaryType } = byWallet(wallet);
  return draftOperation(request, primaryType);
};

/** Runs a promise while the fake clock moves the polls along. */
async function settle<T>(promise: Promise<T>): Promise<T> {
  let outcome: { ok: true; value: T } | { ok: false; error: unknown } | null =
    null;
  void promise.then(
    (value) => {
      outcome = { ok: true, value };
    },
    (error: unknown) => {
      outcome = { ok: false, error };
    }
  );
  while (outcome === null) {
    await jest.advanceTimersByTimeAsync(3_000);
  }
  const settled = outcome as
    | { ok: true; value: T }
    | { ok: false; error: unknown };
  if (!settled.ok) {
    throw settled.error;
  }
  return settled.value;
}

/**
 * Moves the clock past the 5 s in which a read can miss a write the gateway
 * took, after which a 404 counts as gone at once.
 */
const pastFirstReads = () => jest.setSystemTime(Date.now() + 5_000);

const stored = () =>
  JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as Record<
    string,
    unknown
  >;

beforeEach(() => {
  // Reset, not clear: an answer one test queued and didn't use stays out
  // of the next.
  jest.resetAllMocks();
  gateway["getReadiness"]!.mockResolvedValue({ ready: true });
  jest.useFakeTimers({ now: NOW });
  localStorage.clear();
  drafted = [];
});
afterEach(() => jest.useRealTimers());

describe("the nonce a draft asks for", () => {
  it("is the one after a write still held, which the head doesn't count", async () => {
    const wallet = walletOf("a");
    gatewayAt(7n);
    txs("pending");
    const held = await settle(write(wallet)).catch((error: unknown) => error);
    expect(held).toBeInstanceOf(ChainOperationError);
    expect(held).toMatchObject({
      reason: "timeout",
      resultName: "NOT_IN_BLOCK",
      message:
        "The change was sent but isn't in a block yet. Check again in a few minutes.",
    });
    // The head still says 7, so without the record both would be nonce 7.
    const second = await draftNext(wallet);
    expect(askedNonces()).toEqual([undefined, "8"]);
    expect(second.typedData.message["header"]).toMatchObject({ nonce: "8" });
    // The record is shared with this browser's other tabs.
    expect(stored()[namespace(wallet)]).toEqual([
      {
        nonce: "7",
        txId: drafted[0]!.txId,
        expiresAt: EXPIRES,
        recordedAt: NOW,
        sentAt: NOW,
      },
    ]);
  });

  it("is the one after a write a block holds, from a backend a block behind", async () => {
    const wallet = walletOf("b");
    // The node that drafts lags: its head's next nonce is still 7.
    gatewayAt(7n);
    txs("in_block", "in_block");
    await expect(write(wallet)).resolves.toMatchObject({ status: IN_BLOCK });
    await expect(write(wallet)).resolves.toMatchObject({ status: IN_BLOCK });
    expect(askedNonces()).toEqual([undefined, "8"]);
    expect(gateway["submit"]).toHaveBeenCalledTimes(2);
  });

  it("takes one read when a block holds the newest write, and keeps only that one", async () => {
    const wallet = walletOf("1");
    gatewayAt(7n);
    txs("pending", "in_block");
    await send(wallet);
    await send(wallet);
    gateway["getTx"]!.mockClear();
    await draftNext(wallet);
    expect(gateway["getTx"]).toHaveBeenCalledTimes(1);
    expect(gateway["getTx"]).toHaveBeenCalledWith(drafted[1]!.txId, undefined);
    expect(askedNonces()).toEqual([undefined, "8", "9"]);
    expect(stored()[namespace(wallet)]).toEqual([
      expect.objectContaining({ nonce: "8" }),
    ]);
  });

  it("fills the gap a held write left when the gateway lost the one before it", async () => {
    const wallet = walletOf("2");
    gatewayAt(7n);
    txs("pending");
    await send(wallet);
    await send(wallet);
    pastFirstReads();
    // A left the pool unlanded; B waits behind it at 8.
    txs(null, "pending");
    await draftNext(wallet);
    expect(askedNonces()).toEqual([undefined, "8", "7"]);
  });

  it("asks again for the nonce of the newest write when the gateway lost it", async () => {
    const wallet = walletOf("3");
    gatewayAt(7n);
    txs("pending");
    await send(wallet);
    await send(wallet);
    pastFirstReads();
    // B never arrived, while A is still held.
    txs("pending", null);
    await draftNext(wallet);
    expect(askedNonces()).toEqual([undefined, "8", "8"]);
  });

  it("goes on after the highest once the gap is filled", async () => {
    const wallet = walletOf("4");
    gatewayAt(7n);
    txs("pending");
    await send(wallet);
    await send(wallet);
    pastFirstReads();
    txs(null, "pending", "pending");
    await send(wallet);
    await draftNext(wallet);
    expect(askedNonces()).toEqual([undefined, "8", "7", "9"]);
  });

  it("reads a write the gateway took moments ago again, 5 s after it was taken, before it counts as lost", async () => {
    const wallet = walletOf("g");
    gatewayAt(7n);
    txs("pending");
    await send(wallet);
    await send(wallet);
    // B was taken, then left the pool: no read finds it.
    txs("pending", null);
    jest.setSystemTime(NOW + 1_000);
    await settle(draftNext(wallet));
    const readsOfB = gateway["getTx"]!.mock.calls.filter(
      ([txId]) => txId === drafted[1]!.txId
    );
    // Two reads at once, and two once those 5 s are over.
    expect(readsOfB).toHaveLength(4);
    expect(askedNonces()).toEqual([undefined, "8", "8"]);
  });

  it("counts the write as held when one read after those 5 s still misses it and the next finds it", async () => {
    const wallet = walletOf("o");
    gatewayAt(7n);
    txs("pending");
    await send(wallet);
    await send(wallet);
    // The first three reads of B reach backends it hasn't reached yet.
    const held = { status: "pending", final: false, height: 12 };
    let readsOfB = 0;
    gateway["getTx"]!.mockImplementation(async (txId: Hex) => {
      if (txId !== drafted[1]!.txId) {
        return held;
      }
      readsOfB += 1;
      return readsOfB <= 3 ? null : held;
    });
    jest.setSystemTime(NOW + 1_000);
    await settle(draftNext(wallet));
    expect(readsOfB).toBe(4);
    expect(askedNonces()).toEqual([undefined, "8", "9"]);
  });

  it("waits at most 5 s to read the write again when the clock moved back since it was taken", async () => {
    const wallet = walletOf("p");
    gatewayAt(7n);
    txs("pending");
    await send(wallet);
    await send(wallet);
    txs("pending", null);
    // The clock moved back a minute after B was taken.
    jest.setSystemTime(NOW - 60_000);
    let done = false;
    void draftNext(wallet).then(() => {
      done = true;
    });
    await jest.advanceTimersByTimeAsync(5_000);
    expect(done).toBe(true);
    expect(askedNonces()).toEqual([undefined, "8", "8"]);
  });

  it("counts a write the gateway took moments ago as held when the read after those 5 s finds it", async () => {
    const wallet = walletOf("k");
    gatewayAt(7n);
    txs("pending");
    await send(wallet);
    await send(wallet);
    // For its first 2 s, the reads reach a backend B hasn't reached.
    const held = { status: "pending", final: false, height: 12 };
    gateway["getTx"]!.mockImplementation(async (txId: Hex) =>
      txId === drafted[1]!.txId && Date.now() < NOW + 2_000 ? null : held
    );
    jest.setSystemTime(NOW + 1_000);
    await settle(draftNext(wallet));
    expect(askedNonces()).toEqual([undefined, "8", "9"]);
  });

  it("stops when the page stops the draft during those 5 s", async () => {
    const wallet = walletOf("n");
    gatewayAt(7n);
    txs("pending");
    await send(wallet);
    await send(wallet);
    txs("pending", null);
    jest.setSystemTime(NOW + 1_000);
    const stop = new AbortController();
    const { request, primaryType } = byWallet(wallet);
    const stopped = draftOperation(request, primaryType, stop.signal).catch(
      (error: unknown) => error
    );
    // The reads find B nowhere, and the draft waits until 5 s after B.
    await jest.advanceTimersByTimeAsync(1_000);
    stop.abort();
    await jest.advanceTimersByTimeAsync(5_000);
    const error = await stopped;
    expect(error).toBeInstanceOf(ChainOperationError);
    expect(error).toMatchObject({
      reason: "timeout",
      message: "Stopped waiting.",
    });
    expect(askedNonces()).toEqual([undefined, "8"]);
  });

  it("reads a 404 once more before it counts the write as lost", async () => {
    const wallet = walletOf("5");
    gatewayAt(7n);
    txs("in_block");
    await send(wallet);
    pastFirstReads();
    // The first read reaches a backend gossip hasn't reached yet.
    gateway["getTx"]!.mockResolvedValueOnce(null);
    await draftNext(wallet);
    expect(askedNonces()).toEqual([undefined, "8"]);
  });

  it("is the gateway's own when the gateway knows none of this browser's writes", async () => {
    const wallet = walletOf("e");
    gatewayAt(7n);
    txs("pending");
    await send(wallet);
    await send(wallet);
    pastFirstReads();
    txs(null, null);
    await draftNext(wallet);
    await draftNext(wallet);
    expect(askedNonces()).toEqual([undefined, "8", undefined, undefined]);
    expect(stored()[namespace(wallet)]).toBeUndefined();
  });

  it("counts a write whose read fails as held", async () => {
    const wallet = walletOf("f");
    gatewayAt(7n);
    txs("in_block");
    await write(wallet);
    gateway["getTx"]!.mockRejectedValue(
      new ChainGatewayError(0, "network", "no answer")
    );
    await draftNext(wallet);
    expect(askedNonces()).toEqual([undefined, "8"]);
  });

  it("is the gateway's own once the last write's window has closed", async () => {
    const wallet = walletOf("d");
    gatewayAt(7n, NOW + 60_000);
    txs("in_block");
    await write(wallet);
    jest.setSystemTime(NOW + 60_001);
    gatewayAt(8n);
    await draftNext(wallet);
    expect(askedNonces()).toEqual([undefined, undefined]);
  });

  it("follows a write another tab of this browser sent", async () => {
    const wallet = walletOf("6");
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        [namespace(wallet)]: [
          { nonce: "41", txId: `0x${"ee".repeat(32)}`, expiresAt: EXPIRES },
        ],
      })
    );
    gatewayAt(40n);
    gateway["getTx"]!.mockResolvedValue({ status: "pending" });
    await draftNext(wallet);
    expect(askedNonces()).toEqual(["42"]);
  });

  it("is the one the draft carries, or nothing is signed", async () => {
    const wallet = walletOf("7");
    gatewayAt(7n);
    txs("in_block");
    await write(wallet);
    // A gateway that ignores the nonce asked for.
    gateway["draft"]!.mockImplementation(async (request: ChainDraftRequest) =>
      echoDraft({ ...request, nonce: "7" }, "RatingSet", 7n, {
        expiresAt: EXPIRES,
      })
    );
    await expect(draftNext(wallet)).rejects.toThrow(
      "The gateway's draft doesn't match this change. Nothing was signed."
    );
  });

  it("follows a submit that got no answer", async () => {
    const wallet = walletOf("8");
    gatewayAt(7n);
    txs("in_block");
    gateway["submit"]!.mockRejectedValueOnce(
      new ChainGatewayError(0, "network", "no answer")
    );
    await expect(write(wallet)).resolves.toMatchObject({ status: IN_BLOCK });
    await draftNext(wallet);
    expect(askedNonces()).toEqual([undefined, "8"]);
  });

  it("follows a session key's vote with the key's next rating", async () => {
    const key = {
      kind: "session" as const,
      keyId: `0x${"cc".repeat(32)}` as Hex,
      grantId: `0x${"dd".repeat(32)}` as Hex,
    };
    gatewayAt(7n);
    txs("in_block");
    const keySigner = { keyType: 2 as const, sign: jest.fn(async () => SIG) };
    await runChainWrite(
      (actor) =>
        voteSet(RATER, actor, {
          decisionId: `0x${"d1".repeat(32)}`,
          expectedConfigVersion: 2,
          entryId: `0x${"e1".repeat(32)}`,
          amount: 25n,
          priorVoteVersion: 0,
          budgetScope: 1,
        }),
      {
        actor: key,
        signer: keySigner,
        walletInstead: {
          actor: { kind: "wallet", address: walletOf("9") },
          signer: walletSigner(),
        },
      },
      "included"
    );
    expect(keySigner.sign).toHaveBeenCalledTimes(1);
    const { request, primaryType } = rating(key);
    await draftOperation(request, primaryType);
    expect(askedNonces()).toEqual([undefined, "8"]);
  });
});

describe("a nonce another device took", () => {
  const nonceGone = () =>
    new ChainGatewayError(422, "inadmissible", `${NONCE_GONE} (txId 0x01)`);

  it("ends a write with no redraft of its own: the record goes, and the page says why", async () => {
    const wallet = walletOf("a");
    gatewayAt(7n);
    txs("in_block");
    await write(wallet);
    gateway["submit"]!.mockRejectedValueOnce(nonceGone());
    const signer = walletSigner();
    const failure = await write(wallet, signer).catch(
      (error: unknown) => error
    );
    expect(failure).toBeInstanceOf(ChainNonceGoneError);
    expect(failure).toMatchObject({ reason: "rejected", resultName: "NONCE" });
    expect(chainErrorMessage("en-US", failure)).toBe(NONCE_SENTENCE);
    expect(signer.sign).toHaveBeenCalledTimes(1);
    await draftNext(wallet);
    expect(askedNonces()).toEqual([undefined, "8", undefined]);
  });

  it("is drafted and signed once more by a writer that reads again", async () => {
    const wallet = walletOf("c");
    gatewayAt(7n);
    txs("in_block", "in_block", "in_block", "in_block");
    await write(wallet);
    // Another device sent nonce 8 meanwhile: the head's next is 9.
    gatewayAt(9n);
    gateway["submit"]!.mockRejectedValueOnce(nonceGone());
    const signer = walletSigner();
    await expect(
      withNonceRedraft(() => write(wallet, signer))
    ).resolves.toMatchObject({ status: IN_BLOCK });
    expect(askedNonces()).toEqual([undefined, "8", undefined]);
    expect(signer.sign).toHaveBeenCalledTimes(2);
    // The write that went in is the record now.
    await write(wallet);
    expect(askedNonces()).toEqual([undefined, "8", undefined, "10"]);
  });

  it("is redrafted only once: a second refusal stands", async () => {
    const wallet = walletOf("9");
    gatewayAt(7n);
    txs("in_block");
    await write(wallet);
    gateway["submit"]!.mockRejectedValueOnce(nonceGone()).mockRejectedValueOnce(
      nonceGone()
    );
    await expect(withNonceRedraft(() => write(wallet))).rejects.toThrow(
      NONCE_GONE
    );
    expect(askedNonces()).toEqual([undefined, "8", undefined]);
  });

  it("keeps the writes held above a refused nonce it asked for", async () => {
    const wallet = walletOf("l");
    gatewayAt(7n);
    txs("pending");
    await send(wallet);
    await send(wallet);
    pastFirstReads();
    // A left the pool; the draft that fills its gap is refused all the same.
    txs(null, "pending");
    gateway["submit"]!.mockRejectedValueOnce(nonceGone());
    await expect(write(wallet)).rejects.toBeInstanceOf(ChainNonceGoneError);
    await draftNext(wallet);
    expect(askedNonces()).toEqual([undefined, "8", "7", "9"]);
  });

  it("isn't redrafted when the gateway picked the nonce: nothing this browser asked for was wrong", async () => {
    const wallet = walletOf("b");
    gatewayAt(7n);
    gateway["submit"]!.mockRejectedValueOnce(nonceGone());
    const signer = walletSigner();
    const failure = await withNonceRedraft(() => write(wallet, signer)).catch(
      (error: unknown) => error
    );
    expect(failure).toBeInstanceOf(ChainGatewayError);
    expect(chainErrorMessage("en-US", failure)).toBe(NONCE_SENTENCE);
    expect(askedNonces()).toEqual([undefined]);
    expect(signer.sign).toHaveBeenCalledTimes(1);
  });
});

describe("writes in one namespace", () => {
  it("take turns from the draft to the submit's answer", async () => {
    const wallet = walletOf("a");
    gatewayAt(7n);
    txs("in_block", "in_block");
    await Promise.all([write(wallet), write(wallet)]);
    expect(askedNonces()).toEqual([undefined, "8"]);
    // The second draft starts once the first submit has answered.
    expect(gateway["submit"]!.mock.invocationCallOrder[0]).toBeLessThan(
      gateway["draft"]!.mock.invocationCallOrder[1]!
    );
  });

  it("don't wait on each other's block", async () => {
    const wallet = walletOf("b");
    gatewayAt(7n);
    txs("pending", "pending");
    const first = settle(write(wallet)).catch((error: unknown) => error);
    const second = settle(write(wallet)).catch((error: unknown) => error);
    await jest.advanceTimersByTimeAsync(0);
    // The first still waits for a block; the second is sent all the same.
    expect(gateway["submit"]).toHaveBeenCalledTimes(2);
    expect(askedNonces()).toEqual([undefined, "8"]);
    await Promise.all([first, second]);
  });

  it("wait at most a minute for a wallet that doesn't answer", async () => {
    const wallet = walletOf("c");
    gatewayAt(7n);
    // Both drafts take nonce 7: the first was never sent.
    txs("in_block", "in_block");
    const stuck = {
      keyType: 1 as const,
      sign: () => new Promise<Hex>(() => undefined),
    };
    void write(wallet, stuck);
    const next = write(wallet);
    await jest.advanceTimersByTimeAsync(59_000);
    expect(gateway["draft"]).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(1_000);
    await expect(next).resolves.toMatchObject({ status: IN_BLOCK });
    expect(gateway["draft"]).toHaveBeenCalledTimes(2);
  });

  it("end a turn a minute after it starts, so the writes queued behind a stuck one still go one at a time", async () => {
    const wallet = walletOf("e");
    gatewayAt(7n);
    // The stuck write and the second both take nonce 7: the first was
    // never sent.
    txs("in_block", "in_block", "in_block");
    const stuck = {
      keyType: 1 as const,
      sign: () => new Promise<Hex>(() => undefined),
    };
    const inTwoSeconds = () => ({
      keyType: 1 as const,
      sign: () =>
        new Promise<Hex>((resolve) => setTimeout(() => resolve(SIG), 2_000)),
    });
    void write(wallet, stuck);
    const second = write(wallet, inTwoSeconds());
    const third = write(wallet, inTwoSeconds());
    await jest.advanceTimersByTimeAsync(60_000);
    // The stuck write's minute is over: the second goes, the third waits.
    expect(gateway["draft"]).toHaveBeenCalledTimes(2);
    await jest.advanceTimersByTimeAsync(2_000);
    await expect(second).resolves.toMatchObject({ status: IN_BLOCK });
    await jest.advanceTimersByTimeAsync(2_000);
    await expect(third).resolves.toMatchObject({ status: IN_BLOCK });
    expect(askedNonces()).toEqual([undefined, undefined, "8"]);
    expect(gateway["submit"]!.mock.invocationCallOrder[0]).toBeLessThan(
      gateway["draft"]!.mock.invocationCallOrder[2]!
    );
  });

  it("take the browser's lock for the namespace across its tabs until the submit answers", async () => {
    const wallet = walletOf("d");
    const held: string[] = [];
    let release: Promise<unknown> = Promise.resolve();
    const request = jest.fn(
      async (
        name: string,
        _options: unknown,
        locked: () => Promise<unknown>
      ) => {
        held.push(name);
        release = locked();
        await release;
        held.splice(held.indexOf(name), 1);
      }
    );
    Object.defineProperty(navigator, "locks", {
      value: { request },
      configurable: true,
    });
    try {
      gatewayAt(7n);
      txs("in_block");
      let heldAtSign: string[] = [];
      const signer = {
        keyType: 1 as const,
        sign: jest.fn(async () => {
          heldAtSign = [...held];
          return SIG;
        }),
      };
      await write(wallet, signer);
      expect(heldAtSign).toEqual([`6529.chainNonce.${namespace(wallet)}`]);
      await release;
      expect(held).toEqual([]);
    } finally {
      Reflect.deleteProperty(navigator, "locks");
    }
  });
});

describe("a write signed after a later write took its nonce", () => {
  it("isn't submitted, and the page says another change went first", async () => {
    const wallet = walletOf("h");
    gatewayAt(7n);
    txs("in_block", "in_block");
    // The gateway picks 7 for the first draft.
    const late = await draftNext(wallet);
    // While its wallet prompt is open, a second write takes nonce 7.
    jest.setSystemTime(NOW + 1_000);
    gatewayAt(7n, EXPIRES + 1_000);
    await write(wallet);
    const failure = await submitSigned(late, [
      { role: 0, keyType: 1, sig: SIG },
    ]).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(ChainNonceGoneError);
    expect(chainErrorMessage("en-US", failure)).toBe(NONCE_SENTENCE);
    expect(gateway["submit"]).toHaveBeenCalledTimes(1);
    // The write that took nonce 7 stays the record.
    expect(stored()[namespace(wallet)]).toEqual([
      expect.objectContaining({ nonce: "7", txId: drafted[1]!.txId }),
    ]);
  });

  it("isn't submitted when the later write's own submit got no answer", async () => {
    const wallet = walletOf("m");
    gatewayAt(7n);
    txs("in_block", "in_block");
    const late = await draftNext(wallet);
    jest.setSystemTime(NOW + 1_000);
    gatewayAt(7n, EXPIRES + 1_000);
    // The later write may have reached the gateway: a block takes it.
    gateway["submit"]!.mockRejectedValueOnce(
      new ChainGatewayError(0, "network", "no answer")
    );
    await expect(write(wallet)).resolves.toMatchObject({ status: IN_BLOCK });
    await expect(
      submitSigned(late, [{ role: 0, keyType: 1, sig: SIG }])
    ).rejects.toBeInstanceOf(ChainNonceGoneError);
    expect(gateway["submit"]).toHaveBeenCalledTimes(1);
  });

  it("is drafted once more, after that write, by a writer that reads again", async () => {
    const wallet = walletOf("i");
    gatewayAt(7n);
    txs("in_block", "in_block", "in_block");
    let runs = 0;
    const sent = await withNonceRedraft(async () => {
      runs += 1;
      const draft = await draftNext(wallet);
      if (runs === 1) {
        jest.setSystemTime(NOW + 1_000);
        gatewayAt(7n, EXPIRES + 1_000);
        await write(wallet);
      }
      await submitSigned(draft, [{ role: 0, keyType: 1, sig: SIG }]);
      return draft;
    });
    expect(askedNonces()).toEqual([undefined, undefined, "8"]);
    expect(sent.typedData.message["header"]).toMatchObject({ nonce: "8" });
    expect(gateway["submit"]).toHaveBeenCalledTimes(2);
  });

  it("is submitted when it fills a gap a write left before it was drafted", async () => {
    const wallet = walletOf("j");
    gatewayAt(7n);
    txs("pending");
    await send(wallet);
    await send(wallet);
    pastFirstReads();
    txs(null, "pending", "pending");
    await send(wallet);
    expect(askedNonces()).toEqual([undefined, "8", "7"]);
    expect(gateway["submit"]).toHaveBeenCalledTimes(3);
  });
});
