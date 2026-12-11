import type { Hex } from "viem";
import { RATER, ratingDraft, TARGET } from "./chainDraftFixture";
import {
  chainGateway,
  ChainGatewayError,
  type ChainDraftRequest,
} from "@/lib/chain-identity/gateway";
import { ratingSet } from "@/lib/chain-identity/identityOps";
import {
  ChainOperationError,
  draftOperation,
  runOperation,
} from "@/lib/chain-identity/operation";

jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGateway: { draft: jest.fn(), submit: jest.fn(), getTx: jest.fn() },
}));

const gateway = chainGateway as unknown as Record<string, jest.Mock>;
const STORAGE_KEY = "6529.chainIdentity.lastNonce.v1";
/** Inside the fixture's window: notBefore 1764000000000, expiresAt 1764003600000. */
const NOW = 1_764_000_100_000;
const SIG = `0x${"12".repeat(65)}` as Hex;
const IN_BLOCK = { status: "in_block", final: false, height: 12 };

/** A wallet of its own per test, so each test writes in its own namespace. */
const walletOf = (digit: string): Hex => `0x${digit.repeat(40)}`;
const keyIdOf = (wallet: Hex): Hex => `0x${"00".repeat(12)}${wallet.slice(2)}`;

const rating = (wallet: Hex) =>
  ratingSet(
    RATER,
    { kind: "wallet", address: wallet },
    {
      matter: "REP",
      target: TARGET,
      category: "Art",
      value: 5n,
      priorVersion: 0,
    }
  );

const walletSigner = () => ({
  keyType: 1 as const,
  sign: jest.fn(async () => SIG),
});

/**
 * The gateway: it drafts at its head's next nonce, `headNonce`, unless the
 * request asks for one, and takes every submit.
 */
function gatewayAt(headNonce: bigint, expiresAt?: bigint): void {
  gateway["draft"]!.mockImplementation(async (request: ChainDraftRequest) =>
    ratingDraft({
      keyId: keyIdOf(request.signer as Hex),
      nonce: request.nonce === undefined ? headNonce : BigInt(request.nonce),
      ...(expiresAt === undefined ? {} : { expiresAt }),
    })
  );
  gateway["submit"]!.mockResolvedValue({ accepted: true });
}

/** The nonce each draft request asked for, undefined where it asked none. */
const askedNonces = () =>
  gateway["draft"]!.mock.calls.map(
    ([request]) => (request as ChainDraftRequest).nonce
  );

const write = (wallet: Hex, signer = walletSigner()) => {
  const { request, primaryType } = rating(wallet);
  return runOperation(request, primaryType, signer, undefined, "included");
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

beforeEach(() => {
  // Reset, not clear: an answer one test queued and didn't use stays out
  // of the next.
  jest.resetAllMocks();
  jest.useFakeTimers({ now: NOW });
  localStorage.clear();
});
afterEach(() => jest.useRealTimers());

it("drafts a second write after the first while the first is still held", async () => {
  const wallet = walletOf("a");
  gatewayAt(7n);
  gateway["getTx"]!.mockResolvedValue({ status: "pending" });
  const held = await settle(write(wallet)).catch((error: unknown) => error);
  expect(held).toBeInstanceOf(ChainOperationError);
  expect(held).toMatchObject({
    reason: "timeout",
    resultName: "NOT_IN_BLOCK",
    message:
      "The change was sent but isn't in a block yet. Check again in a few minutes.",
  });
  // The head still says 7, so without the record both would be nonce 7.
  const { request, primaryType } = rating(wallet);
  const second = await draftOperation(request, primaryType);
  expect(askedNonces()).toEqual([undefined, "8"]);
  expect(second.typedData.message["header"]).toMatchObject({ nonce: "8" });
  // The record is shared with this browser's other tabs.
  const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
  expect(stored[`${RATER}:${keyIdOf(wallet)}:0`]).toMatchObject({
    nonce: "7",
    expiresAt: 1_764_003_600_000,
  });
});

it("asks for the next nonce after one a block holds, from a backend a block behind", async () => {
  const wallet = walletOf("b");
  // The node that drafts lags: its head's next nonce is still 7.
  gatewayAt(7n);
  gateway["getTx"]!.mockResolvedValue(IN_BLOCK);
  await expect(write(wallet)).resolves.toMatchObject({ status: IN_BLOCK });
  await expect(write(wallet)).resolves.toMatchObject({ status: IN_BLOCK });
  expect(askedNonces()).toEqual([undefined, "8"]);
  expect(gateway["submit"]).toHaveBeenCalledTimes(2);
});

it("drafts and signs once more with the gateway's nonce when another device went first", async () => {
  const wallet = walletOf("c");
  gatewayAt(7n);
  gateway["getTx"]!.mockResolvedValue(IN_BLOCK);
  await write(wallet);
  // Another device sent nonce 8 meanwhile: the head's next is 9.
  gatewayAt(9n);
  gateway["submit"]!.mockRejectedValueOnce(
    new ChainGatewayError(
      422,
      "inadmissible",
      `0x0301 NONCE, detail 7 (txId 0x${"ab".repeat(32)})`
    )
  );
  const signer = walletSigner();
  await expect(write(wallet, signer)).resolves.toMatchObject({
    status: IN_BLOCK,
  });
  expect(askedNonces()).toEqual([undefined, "8", undefined]);
  expect(signer.sign).toHaveBeenCalledTimes(2);
  // The write that went in is the record now.
  await write(wallet);
  expect(askedNonces()).toEqual([undefined, "8", undefined, "10"]);
});

it("redrafts only once: a second refusal of the nonce stands", async () => {
  const wallet = walletOf("9");
  gatewayAt(7n);
  gateway["getTx"]!.mockResolvedValue(IN_BLOCK);
  await write(wallet);
  const refusal = () =>
    new ChainGatewayError(422, "inadmissible", "0x0301 NONCE, detail 7");
  gateway["submit"]!.mockRejectedValueOnce(refusal()).mockRejectedValueOnce(
    refusal()
  );
  await expect(write(wallet)).rejects.toThrow("0x0301 NONCE");
  expect(askedNonces()).toEqual([undefined, "8", undefined]);
});

it("lets the gateway pick once the last write's window has closed", async () => {
  const wallet = walletOf("d");
  gatewayAt(7n, BigInt(NOW + 60_000));
  gateway["getTx"]!.mockResolvedValue(IN_BLOCK);
  await write(wallet);
  jest.setSystemTime(NOW + 60_001);
  gatewayAt(8n);
  const { request, primaryType } = rating(wallet);
  await draftOperation(request, primaryType);
  expect(askedNonces()).toEqual([undefined, undefined]);
});

it("lets the gateway pick when it holds the last write nowhere", async () => {
  const wallet = walletOf("e");
  gatewayAt(7n);
  gateway["getTx"]!.mockResolvedValue(IN_BLOCK);
  await write(wallet);
  // Neither a block nor the pool holds it: a nonce after it would wait on a gap.
  gateway["getTx"]!.mockResolvedValue(null);
  const { request, primaryType } = rating(wallet);
  await draftOperation(request, primaryType);
  await draftOperation(request, primaryType);
  expect(askedNonces()).toEqual([undefined, undefined, undefined]);
  expect(gateway["getTx"]).toHaveBeenLastCalledWith(
    expect.stringMatching(/^0x/),
    undefined
  );
});

it("keeps the record when the read of the last write fails", async () => {
  const wallet = walletOf("f");
  gatewayAt(7n);
  gateway["getTx"]!.mockResolvedValue(IN_BLOCK);
  await write(wallet);
  gateway["getTx"]!.mockRejectedValue(
    new ChainGatewayError(0, "network", "no answer")
  );
  const { request, primaryType } = rating(wallet);
  await draftOperation(request, primaryType);
  expect(askedNonces()).toEqual([undefined, "8"]);
});

it("drafts after a write another tab of this browser sent", async () => {
  const wallet = walletOf("5");
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      [`${RATER}:${keyIdOf(wallet)}:0`]: {
        nonce: "41",
        txId: `0x${"ee".repeat(32)}`,
        expiresAt: NOW + 60_000,
      },
    })
  );
  gatewayAt(40n);
  gateway["getTx"]!.mockResolvedValue({ status: "pending" });
  const { request, primaryType } = rating(wallet);
  await draftOperation(request, primaryType);
  expect(askedNonces()).toEqual(["42"]);
});

it("refuses a draft whose nonce isn't the one asked for", async () => {
  const wallet = walletOf("6");
  gatewayAt(7n);
  gateway["getTx"]!.mockResolvedValue(IN_BLOCK);
  await write(wallet);
  // A gateway that ignores the nonce asked for.
  gateway["draft"]!.mockImplementation(async () =>
    ratingDraft({ keyId: keyIdOf(wallet), nonce: 7n })
  );
  const { request, primaryType } = rating(wallet);
  await expect(draftOperation(request, primaryType)).rejects.toThrow(
    "The gateway's draft doesn't match this change. Nothing was signed."
  );
});
