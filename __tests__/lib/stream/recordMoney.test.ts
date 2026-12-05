import type { Address } from "viem";

import { canRelease } from "@/lib/stream/money";
import { editedRecordBytes } from "@/lib/stream/record";

jest.mock("@/lib/stream/clientSource", () => ({
  getStreamClient: () => ({}),
  getStreamLogClient: () => ({}),
  STREAM_CHAIN: { id: 11_155_111 },
}));

describe("editedRecordBytes", () => {
  it("replaces only the name and description and keeps every other field", () => {
    const raw = { name: "Old", description: "Old words", artists: ["Someone"], year: 2026, extra: { keep: true } };
    const edited = JSON.parse(new TextDecoder().decode(editedRecordBytes(raw, "New", "New words"))) as Record<string, unknown>;
    expect(edited).toEqual({ ...raw, name: "New", description: "New words" });
  });
});

describe("canRelease", () => {
  const PAYOUT = "0x1e6078F7d688591823f77B0c1104D66aE1A442B5" as Address;
  const OTHER = "0x625a35f75aB095D331b189B0DF59C46717fA1EA2" as Address;

  it("lets only the payout address release an artist payee's share", () => {
    expect(canRelease({ releasableBy: "payoutAddress", paidTo: PAYOUT }, PAYOUT)).toBe(true);
    expect(canRelease({ releasableBy: "payoutAddress", paidTo: PAYOUT }, OTHER)).toBe(false);
    expect(canRelease({ releasableBy: "payoutAddress", paidTo: null }, PAYOUT)).toBe(false);
  });

  it("lets anyone send an address payee's share on, and nobody without a wallet", () => {
    expect(canRelease({ releasableBy: "anyone", paidTo: PAYOUT }, OTHER)).toBe(true);
    expect(canRelease({ releasableBy: "anyone", paidTo: PAYOUT }, undefined)).toBe(false);
  });
});
