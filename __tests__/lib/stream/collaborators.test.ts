import { itemProblems } from "@6529-collections/stream-sdk";
import { zeroAddress, type Address } from "viem";

import { parseShare, splitDraft, splitOf } from "@/lib/stream/collaborators";
import { buildItem } from "@/lib/stream/item";

const LEAD = "0x1e6078F7d688591823f77B0c1104D66aE1A442B5" as Address;
const ALICE = "0x625a35f75aB095D331b189B0DF59C46717fA1EA2" as Address;
const BOB = "0x8ad6488f23176914FA2B43ccfd4FA99B07d50fa7" as Address;
const LEAD_ID = BigInt(LEAD);

describe("parseShare", () => {
  it("reads percents with up to three decimals", () => {
    expect(parseShare("25")).toBe(25_000);
    expect(parseShare("12.5")).toBe(12_500);
    expect(parseShare("0,001")).toBe(1);
    expect(parseShare("0")).toBeNull();
    expect(parseShare("100")).toBeNull();
    expect(parseShare("1.2345")).toBeNull();
    expect(parseShare("1e1")).toBeNull();
  });
});

describe("splitOf", () => {
  it("pays collaborators at their address and the lead the rest through its account", () => {
    const split = splitOf({
      lead: LEAD,
      leadArtistId: LEAD_ID,
      collaborators: [
        { address: ALICE.toLowerCase(), percent: "30" },
        { address: BOB, percent: "10" },
      ],
    });
    expect(split?.collaborators).toEqual([ALICE, BOB]);
    expect(split?.payees).toContainEqual({ artistId: LEAD_ID, account: zeroAddress, share: 60_000 });
    expect(split?.payees).toContainEqual({ artistId: 0n, account: ALICE, share: 30_000 });
  });

  it("refuses the lead as a collaborator, repeats, bad input, and shares that leave the lead nothing", () => {
    const base = { lead: LEAD, leadArtistId: LEAD_ID };
    expect(splitOf({ ...base, collaborators: [{ address: LEAD, percent: "10" }] })).toBeNull();
    expect(splitOf({ ...base, collaborators: [{ address: ALICE, percent: "10" }, { address: ALICE, percent: "5" }] })).toBeNull();
    expect(splitOf({ ...base, collaborators: [{ address: "0x123", percent: "10" }] })).toBeNull();
    expect(splitOf({ ...base, collaborators: [{ address: ALICE, percent: "60" }, { address: BOB, percent: "40" }] })).toBeNull();
  });
});

describe("itemProblems", () => {
  const draft = {
    artist: LEAD,
    artistId: LEAD_ID,
    collectionId: 1n,
    contentHash: `0x${"11".repeat(32)}`,
    primaryFileId: `0x${"22".repeat(32)}`,
    recordFileId: `0x${"33".repeat(32)}`,
    cc0TextFileId: `0x${"44".repeat(32)}`,
  } as const;

  it("accepts a built item with collaborators (payees put in canonical order)", () => {
    const split = splitOf({ lead: LEAD, leadArtistId: LEAD_ID, collaborators: [{ address: BOB, percent: "20" }, { address: ALICE, percent: "20" }] })!;
    const item = buildItem({ ...draft, ...split });
    expect(itemProblems(item)).toEqual([]);
    expect(item.parties.map((party) => party.role)).toEqual([0, 1, 1]);
  });

  it("names a payee that is not a party, and shares that do not add up", () => {
    const item = buildItem(draft);
    const outsider = { ...item, payees: [...item.payees, { artistId: 0n, account: ALICE, share: 1 }] };
    expect(itemProblems(outsider).map((problem) => problem.rule)).toEqual(expect.arrayContaining(["PAYEE_NOT_A_PARTY", "SHARES_TOTAL", "PAYEE_COUNT"]));
  });
});

describe("splitDraft", () => {
  it("is empty for a work by one artist", () => {
    expect(splitDraft(LEAD_ID, undefined)).toEqual({});
    expect(splitDraft(LEAD_ID, [])).toEqual({});
  });

  it("pays each collaborator at its address and the lead the rest through its account, collaborators first", () => {
    expect(
      splitDraft(LEAD_ID, [
        { account: ALICE, share: 30_000 },
        { account: BOB, share: 10_000 },
      ])
    ).toEqual({
      collaborators: [ALICE, BOB],
      payees: [
        { artistId: 0n, account: ALICE, share: 30_000 },
        { artistId: 0n, account: BOB, share: 10_000 },
        { artistId: LEAD_ID, account: zeroAddress, share: 60_000 },
      ],
    });
  });

  it("refuses shares that leave the lead nothing", () => {
    expect(() => splitDraft(LEAD_ID, [{ account: ALICE, share: 100_000 }])).toThrow(expect.objectContaining({ errorName: "invalidSplit" }));
  });
});
