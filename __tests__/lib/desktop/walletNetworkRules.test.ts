import type { Hex } from "viem";
import { afterKey } from "@/components/desktop/networkAfterKey";
import {
  derivedId,
  ObjectKind,
  publicKeyId,
  repCategoryId,
} from "@/lib/chain/codec/ids";
import { ASSET_6529_ID } from "@/lib/chain/codec/rules";
import { NETWORK_FEE_ASSET } from "@/lib/desktop/wallet-network/table";
import { handleClaim } from "@/lib/desktop/wallet-network/checkIdentity";
import {
  LEADING_MARK_NAMES,
  MARKED_CATEGORY_SHAPES,
  NETWORK_ACCEPTS,
  NETWORK_REFUSES,
} from "@/__tests__/fixtures/repCategoryNames";
import {
  isHandle,
  isPhase1Cid,
  isRepCategoryName,
} from "@/lib/chain/codec/rules";
import {
  isNetworkCategoryName,
  isNetworkCid,
  isNetworkHandle,
  isNetworkClaimName,
  networkCategoryId,
  networkKeyId,
} from "@/lib/desktop/wallet-network/rules";

describe("6529 Network value rules for the browser wallet page", () => {
  it("pins $fake6529 as the fee token: DerivedId(0, 1, ASSET), not $6529", () => {
    expect(NETWORK_FEE_ASSET).toBe(
      derivedId(`0x${"00".repeat(32)}`, 1n, ObjectKind.ASSET)
    );
    expect(NETWORK_FEE_ASSET).not.toBe(ASSET_6529_ID);
  });

  it("accepts canonical testnet names only for claims from Rule 21", () => {
    expect(isNetworkClaimName("t-riverbot", 20n)).toBe(false);
    expect(isNetworkClaimName("t-riverbot", 21n)).toBe(true);
    expect(isNetworkClaimName("t-1234567890123", 21n)).toBe(true);
    for (const name of [
      "T-riverbot",
      "t-1234567",
      "t-12345678901234",
      "x-riverbot",
      "t-river-bot",
    ]) {
      expect(isNetworkClaimName(name, 21n)).toBe(false);
    }
  });

  it("uses the signed rule for the first claim wait and keeps the old-name reservation separate", () => {
    expect(
      afterKey({ title: "HandleClaim.first", handleRuleVersion: 20n })
    ).toBe("browserConnector.network.after.HandleClaimFirst");
    expect(
      afterKey({ title: "HandleClaim.first", handleRuleVersion: 21n })
    ).toBe("chainIdentity.onboarding.active");
    expect(afterKey({ title: "HandleClaim", handleRuleVersion: 21n })).toBe(
      "browserConnector.network.after.HandleClaim"
    );
  });

  it("formats test handles only after checking the signed claim", () => {
    const first = { handle: "t-riverbot", expectedCurrent: "" };
    expect(handleClaim(first, 21n)).toEqual({
      title: "HandleClaim.first",
      summary: { handle: "T-riverbot" },
    });
    expect(first.handle).toBe("t-riverbot");
    const change = { handle: "alice", expectedCurrent: first.handle };
    expect(handleClaim(change, 21n)).toEqual({
      title: "HandleClaim",
      summary: { handle: "alice", current: "T-riverbot" },
    });
    const mixedCase = { ...first, handle: "T-riverbot" };
    expect(() => handleClaim(first, 20n)).toThrow();
    expect(() => handleClaim(change, 20n)).toThrow();
    expect(() => handleClaim(mixedCase, 21n)).toThrow();
  });

  it("read handles as the chain codec does", () => {
    for (const value of [
      "punk6529",
      "abc",
      "a_b_c",
      "ab",
      "Punk",
      "a".repeat(16),
      "a b",
      "é12",
      "",
    ]) {
      expect(isNetworkHandle(value)).toBe(isHandle(value));
    }
  });

  it("read category names as the chain codec does", () => {
    for (const value of [
      "Art",
      "Art & Design",
      "Rock'n'Roll",
      "a.b-c_d",
      " Art",
      "Art ",
      "Art  x",
      "",
      "_x",
      "x".repeat(100),
      "x".repeat(101),
      "Ärt",
      "Art!",
      ...NETWORK_ACCEPTS,
      ...NETWORK_REFUSES,
      ...MARKED_CATEGORY_SHAPES,
      ...LEADING_MARK_NAMES.flatMap((it) => [
        it.refused,
        it.withoutLeadingMarks,
      ]),
    ]) {
      expect([value, isNetworkCategoryName(value)]).toEqual([
        value,
        isRepCategoryName(value),
      ]);
    }
  });

  it("read CIDs as the chain codec does", () => {
    const digest = "ab".repeat(32);
    for (const value of [
      `0x01551220${digest}`,
      `0x01701220${digest}`,
      `0x01a00e1220${digest}`,
      `0x0180001220${digest}`,
      `0x00551220${digest}`,
      `0x01551320${digest}`,
      `0x0155122000`,
      "0x",
    ] as Hex[]) {
      expect(isNetworkCid(value)).toBe(isPhase1Cid(value));
    }
  });

  it("derive category and key ids as the chain codec does", () => {
    for (const name of ["Art", "art", "Memes", "Art & Design"]) {
      expect(networkCategoryId(name)).toBe(repCategoryId(name));
    }
    for (const key of [
      `0x${"aa".repeat(32)}`,
      `0x${"01".repeat(32)}`,
    ] as Hex[]) {
      expect(networkKeyId(2, key)).toBe(publicKeyId(2, key));
      expect(networkKeyId(1, key)).toBe(publicKeyId(1, key));
    }
  });
});
