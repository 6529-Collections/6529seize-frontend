import type { Hex } from "viem";
import {
  draftOf,
  VOTER,
  WALLET,
  WAVE,
} from "@/__tests__/lib/chain-waves/wavesDraftFixture";
import { ZERO32 } from "@/lib/chain/codec/envelope";
import { repCategoryId } from "@/lib/chain/codec/ids";
import { PTDH_RATE } from "@/lib/chain/codec/ops";
import { verifyDraft } from "@/lib/chain-identity/operation";
import { ptdhRateRequest } from "@/lib/chain-ptdh/rate";

const grantId: Hex = `0x${"ab".repeat(32)}`;
const target: Hex = `0x${"cd".repeat(32)}`;
const actor = {
  principal: VOTER,
  signer: { kind: "wallet", address: WALLET },
} as const;
const session = { kind: "session", keyId: WAVE, grantId: target } as const;
const input = {
  grantId,
  matter: "rep",
  target,
  category: " Art ",
  value: -3n,
  priorVersion: (1n << 64n) - 1n,
} as const;

describe("ptdhRateRequest", () => {
  it("pins the grantee, category, signed value, exact version and grant to the typed draft", () => {
    const op = ptdhRateRequest(actor, input);
    const body = {
      matter: 1,
      targetKind: 1,
      target,
      category: repCategoryId("art"),
      categoryName: "Art",
      value: "-3",
      priorVersion: "18446744073709551615",
      grantId,
    };
    expect(op).toEqual({
      primaryType: "PtdhRate",
      request: {
        opType: "PTDH_RATE",
        principal: VOTER,
        keyType: 1,
        signer: WALLET,
        body,
      },
    });
    const draft = draftOf(
      PTDH_RATE,
      {},
      { ...body, value: -3n, priorVersion: input.priorVersion },
      body
    );
    expect(() => verifyDraft(draft, op.request, op.primaryType)).not.toThrow();
    const other = ptdhRateRequest(actor, { ...input, grantId: WAVE });
    expect(() =>
      verifyDraft(draft, other.request, other.primaryType)
    ).toThrow();
  });

  it("supports a wallet grantee clearing NIC with no principal or category", () => {
    const op = ptdhRateRequest(
      { ...actor, principal: null },
      { ...input, matter: "nic", category: "", value: 0n }
    );
    expect(op.request).toMatchObject({
      principal: null,
      keyType: 1,
      signer: WALLET,
      body: {
        matter: 2,
        targetKind: 1,
        category: ZERO32,
        categoryName: "",
        value: "0",
      },
    });
  });

  it.each(["", "Culture"])(
    "uses REP on the wire for wave REP category '%s'",
    (category) => {
      const op = ptdhRateRequest(
        { principal: VOTER, signer: session },
        {
          ...input,
          matter: "waveRep",
          category,
          target: WAVE,
          priorVersion: 0n,
        }
      );
      expect(op.request).toMatchObject({
        keyType: 2,
        keyId: session.keyId,
        authRef: session.grantId,
        body: {
          matter: 1,
          targetKind: 2,
          target: WAVE,
          grantId,
          priorVersion: "0",
          category: category ? repCategoryId(category) : ZERO32,
          categoryName: category,
        },
      });
    }
  );

  it.each([
    { grantId: ZERO32 },
    { grantId: "0xab" },
    { target: VOTER },
    { target: ZERO32 },
    { category: " " },
    { category: "art🌕" },
    { category: "a".repeat(101) },
    { matter: "nic" },
    { priorVersion: -1n },
    { priorVersion: 1n << 64n },
    { value: 1n << 53n },
    { value: -(1n << 53n) },
  ] as const)("refuses %o", (change) => {
    expect(() => ptdhRateRequest(actor, { ...input, ...change })).toThrow();
  });

  it("refuses an unbound session and zero signer", () => {
    expect(() =>
      ptdhRateRequest({ principal: null, signer: session }, input)
    ).toThrow();
    expect(() =>
      ptdhRateRequest(
        {
          principal: VOTER,
          signer: { kind: "wallet", address: `0x${"00".repeat(20)}` },
        },
        input
      )
    ).toThrow();
  });
});
