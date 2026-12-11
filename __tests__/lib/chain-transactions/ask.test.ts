/**
 * @jest-environment node
 */
import { keccak256, stringToBytes, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";

import {
  checkRequest,
  decodeAsk,
  encodeAsk,
  linkNote,
  newRequestId,
  payAsk,
  payAskOf,
  requestBody,
  requestDigest,
  type PayRequest,
} from "@/lib/chain-transactions/ask";

/**
 * Payment requests (the validator app's wallet.js, Part C 3.4): the digest
 * over the request's fields in the validator's order, the link's encoding,
 * and the payer's check: a request, still open, signed by the wallet it
 * names or one of its members.
 */

// Made-up keys for these tests only.
const OWNER = privateKeyToAccount(`0x${"11".repeat(32)}`);
const STRANGER = privateKeyToAccount(`0x${"22".repeat(32)}`);
const ASSET: Hex = `0x${"ab".repeat(32)}`;
const NOW = 1_765_000_000_000;

const request = (
  over: Partial<Omit<PayRequest, "v">> = {}
): Omit<PayRequest, "v"> => ({
  wallet: OWNER.address,
  asset: ASSET,
  amount: "2500000000000000000",
  until: NOW + 24 * 3_600_000,
  id: `0x${"0f".repeat(16)}`,
  note: "Lunch on Friday",
  ...over,
});

const signed = async (o = request(), by = OWNER) =>
  payAsk(o, await by.signMessage({ message: { raw: requestDigest(o) } }));

const noRules = () => Promise.resolve(null);

describe("the request's digest", () => {
  it("is keccak256 of the tag and the body's JSON, in the validator's field order", () => {
    const o = request();
    const json =
      `{"v":1,"wallet":"${OWNER.address.toLowerCase()}","asset":"${ASSET}",` +
      `"amount":"2500000000000000000","until":${NOW + 24 * 3_600_000},` +
      `"id":"0x${"0f".repeat(16)}","note":"Lunch on Friday"}`;
    expect(JSON.stringify(requestBody(o))).toBe(json);
    expect(requestDigest(o)).toBe(
      keccak256(stringToBytes(`6529.PayRequest.v1${json}`))
    );
  });

  it("reads the wallet, asset and id in lowercase, as the validator does", () => {
    const upper = request({
      wallet: OWNER.address.toUpperCase().replace("0X", "0x") as Hex,
    });
    expect(requestDigest(upper)).toBe(requestDigest(request()));
  });

  it("changes with every field", () => {
    const base = requestDigest(request());
    for (const over of [
      { amount: "2500000000000000001" },
      { until: NOW + 1 },
      { id: `0x${"0e".repeat(16)}` as Hex },
      { note: "Lunch on Saturday" },
      { asset: `0x${"cd".repeat(32)}` as Hex },
    ]) {
      expect(requestDigest(request(over))).not.toBe(base);
    }
  });

  it("takes 16 random bytes as the id", () => {
    expect(newRequestId((n) => new Uint8Array(n).fill(0xa5))).toBe(
      `0x${"a5".repeat(16)}`
    );
  });
});

describe("the link", () => {
  it("carries the validator's fields without v, and the key type", async () => {
    const ask = await signed();
    expect(Object.keys(ask)).toEqual([
      "ask",
      "wallet",
      "asset",
      "amount",
      "until",
      "id",
      "note",
      "kt",
      "sig",
    ]);
    expect(
      decodeAsk(`https://6529.io/transactions/send#${encodeAsk(ask)}`)
    ).toEqual(ask);
    expect(payAskOf(decodeAsk(encodeAsk(ask)))).toEqual(ask);
  });

  it("is base64url, with no + / or =", async () => {
    const ask = await signed(request({ note: "??>>>~~~ é" }));
    expect(encodeAsk(ask)).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(payAskOf(decodeAsk(encodeAsk(ask)))?.note).toBe("??>>>~~~ é");
  });

  it("gives back the note the link carries, for the result to show", async () => {
    const ask = await signed(request());
    expect(
      linkNote(`https://6529.io/transactions/send#${encodeAsk(ask)}`)
    ).toBe("Lunch on Friday");
    const quiet = await signed(request({ note: "" }));
    expect(
      linkNote(`https://6529.io/transactions/send#${encodeAsk(quiet)}`)
    ).toBe("");
    expect(linkNote("https://6529.io/transactions/send#%%%")).toBe("");
  });

  it.each([
    ["not JSON", "%%%"],
    ["another kind of link", encodeAsk({ ask: "other" } as never)],
  ])("is no request when %s", (_name, hash) => {
    expect(payAskOf(decodeAsk(hash))).toBeNull();
  });

  it("is no request with a note over 80 characters or a zero amount", async () => {
    const ask = await signed();
    expect(payAskOf({ ...ask, note: "x".repeat(81) })).toBeNull();
    expect(payAskOf({ ...ask, amount: "0" })).toBeNull();
    expect(payAskOf({ ...ask, kt: 6 })).toBeNull();
  });
});

describe("the payer's check", () => {
  it("takes a request signed by the wallet it names", async () => {
    expect(await checkRequest(await signed(), NOW, noRules)).toEqual({
      ok: true,
      signer: OWNER.address.toLowerCase(),
    });
  });

  it("says a link that isn't a request isn't one", async () => {
    expect(await checkRequest({ ask: "pay" }, NOW, noRules)).toEqual({
      ok: false,
      key: "transactions.ask.check.notRequest",
    });
  });

  it("says a request past its end ended", async () => {
    const ask = await signed();
    expect(await checkRequest(ask, ask.until, noRules)).toEqual({
      ok: false,
      key: "transactions.ask.check.ended",
    });
  });

  it("refuses a request signed by another wallet", async () => {
    const ask = await signed(request(), STRANGER);
    expect(await checkRequest(ask, NOW, noRules)).toEqual({
      ok: false,
      key: "transactions.ask.check.notSigned",
    });
  });

  it("refuses a request changed after signing", async () => {
    const ask = { ...(await signed()), amount: "9500000000000000000" };
    expect((await checkRequest(ask, NOW, noRules)).ok).toBe(false);
  });

  it("refuses a signature that can't be read", async () => {
    const ask = { ...(await signed()), sig: `0x${"00".repeat(65)}` as Hex };
    expect(await checkRequest(ask, NOW, noRules)).toEqual({
      ok: false,
      key: "transactions.ask.check.notByWallet",
    });
  });

  it("for a wallet with rules, takes a member's signature and refuses the wallet's own", async () => {
    const members = () => Promise.resolve([STRANGER.address]);
    expect(
      (await checkRequest(await signed(request(), STRANGER), NOW, members)).ok
    ).toBe(true);
    expect(await checkRequest(await signed(), NOW, members)).toEqual({
      ok: false,
      key: "transactions.ask.check.notSigned",
    });
  });
});
