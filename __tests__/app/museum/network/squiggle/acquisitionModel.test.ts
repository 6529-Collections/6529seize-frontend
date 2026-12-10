/**
 * @jest-environment node
 */
import {
  acquisitionRoomModel,
  chronologyHref,
  MUSEUM_SQUIGGLE_WORK_ID,
  transferWhen,
  voteTdh,
} from "@/app/museum/network/series/_squiggle/acquisition/acquisitionModel";
import type {
  Catalogue,
  CatalogueAcquisition,
  CatalogueDecision,
  CatalogueRecordLine,
  CatalogueWork,
  RecordProof,
} from "@/lib/museum/catalogue/types";
import type { OnchainMuseumRecord } from "@/lib/museum/onchain/museum";

type Hex = `0x${string}`;

const subject = (n: number): Hex => `0x${n.toString(16).padStart(64, "0")}`;

const proof = (n: number): RecordProof => ({
  subjectId: subject(n),
  recordType: null,
  kind: null,
  versionCount: 1,
  version: 1,
  sequence: n,
  releaseId: null,
  digest: null,
  cid: null,
  transactionHash: null,
  blockNumber: null,
});

/** A verified record with just the parts the model reads. */
function record(
  n: number,
  body: Record<string, unknown>,
  evidence: unknown[] = []
): OnchainMuseumRecord {
  return {
    subjectId: subject(n),
    profile: { body, lang: "en", about: [] },
    content: { kind: "json", payload: { evidence } },
  } as unknown as OnchainMuseumRecord;
}

const ACQ_HREF = "/museum/network/acquisitions/the-purchase";
const VOTE_HREF = "/museum/network/decisions/1400081";

const line = (
  n: number,
  kind: CatalogueRecordLine["kind"],
  date: string | null,
  path: string | null = null
): CatalogueRecordLine => ({
  label: "Record",
  kind,
  date,
  proof: proof(n),
  text:
    path === null
      ? null
      : ({ title: "Sources", path } as CatalogueRecordLine["text"]),
});

const decision = {
  id: "1400081",
  href: VOTE_HREF,
  decidedBy: "network",
  date: "2026-09-16T16:00:00.000Z",
  voters: 81,
  proof: proof(1),
} as unknown as CatalogueDecision;

const records = new Map<string, OnchainMuseumRecord>([
  [
    subject(1),
    record(1, {}, [
      { supports: "wave_status", ref: { local_id: "GOV-1.API-01" } },
    ]),
  ],
  [subject(2), record(2, { result: { rating: 60979208, raters_count: 81 } })],
  [
    subject(10),
    record(10, {
      when: "2026-09-21T08:56:23Z",
      participants: [
        { agent: "eip155:1:0xaaa", role: "meme_card_proceeds" },
        { agent: "eip155:1:0xsafe", role: "museum_safe" },
      ],
      summary: { en: "2.513665 ETH transferred" },
    }),
  ],
  [
    subject(11),
    record(11, {
      when: "2026-10-14T15:25:23Z",
      participants: [
        { agent: "eip155:1:0xsafe", role: "museum_safe" },
        { agent: "eip155:1:0xagent", role: "purchasing_agent" },
      ],
      summary: { en: "2.513665 ETH transferred" },
    }),
  ],
  [
    subject(12),
    record(12, {
      when: "2026-10-16T19:25:47Z",
      participants: [
        { agent: "eip155:1:0xmada", role: "contributor" },
        { agent: "eip155:1:0xagent", role: "purchasing_agent" },
      ],
      summary: { en: "0.5 ETH transferred" },
    }),
  ],
  [
    subject(13),
    record(13, {
      participants: [
        { agent: "eip155:1:0xHOLDER", role: "sender" },
        { agent: { local_id: "6529NM-I-0001" }, role: "recipient" },
      ],
    }),
  ],
  [
    subject(14),
    record(14, {
      participants: [{ agent: "eip155:1:0xholder", role: "first_holder" }],
    }),
  ],
]);

const view = {
  find: (id: Hex) => records.get(id) ?? null,
  recordForRef: (ref: unknown) =>
    (ref as { local_id?: string })?.local_id === "GOV-1.API-01"
      ? (records.get(subject(2)) ?? null)
      : null,
} as unknown as Catalogue["view"];

const acquisition = {
  href: ACQ_HREF,
  title: "The purchase",
  decisions: [{ label: "The purchase", href: VOTE_HREF }],
  steps: [
    {
      step: "voted",
      date: decision.date,
      evidence: { label: "The purchase", href: VOTE_HREF },
      transactionHash: null,
      work: null,
      amountWei: null,
    },
    {
      step: "paid",
      date: "2026-10-19T15:03:59Z",
      evidence: null,
      transactionHash: null,
      work: null,
      amountWei: "3010000000000000000",
    },
  ],
  funding: {
    contributors: null,
    totalWei: "2513665000000000000",
    priceWei: "3010000000000000000",
    funders: [],
    memeCard: { label: "The purchase", href: VOTE_HREF },
  },
  statements: [{}],
  records: [
    line(20, "other", null, "records/x/public/current-view.md"),
    line(21, "other", null, "records/x/public/source-and-chronology.md"),
    line(10, "transfer", "2026-09-21T08:56:23Z"),
    line(11, "transfer", "2026-10-14T15:25:23Z"),
    line(12, "transfer", "2026-10-16T19:25:47Z"),
    line(13, "transfer", "2026-10-19T13:54:11Z"),
    line(14, "mint", "2021-01-15T09:50:07Z"),
  ],
} as unknown as CatalogueAcquisition;

const work = {
  id: MUSEUM_SQUIGGLE_WORK_ID,
  href: `/museum/network/works/${MUSEUM_SQUIGGLE_WORK_ID}`,
  title: "Chromie Squiggle #6529",
  acquisition: { label: "The purchase", href: ACQ_HREF },
} as unknown as CatalogueWork;

function catalogue(withWork = true): Catalogue {
  return {
    view,
    workById: (id: string) =>
      withWork && id === MUSEUM_SQUIGGLE_WORK_ID ? work : null,
    acquisitions: [acquisition],
    decisions: [decision],
  } as unknown as Catalogue;
}

describe("acquisition room model", () => {
  it("anchors the lot's chronology at its place under Record", () => {
    expect(chronologyHref(acquisition)).toBe(`${ACQ_HREF}#record-2`);
    expect(chronologyHref({ href: ACQ_HREF, records: [] })).toBeNull();
  });

  it("reads the vote's TDH from the observation the decision cites", () => {
    expect(voteTdh({ view }, decision)).toBe(60979208);
    const uncited = { ...decision, proof: proof(99) };
    expect(voteTdh({ view }, uncited)).toBeNull();
  });

  it("is null when the catalogue holds no #6529", () => {
    expect(acquisitionRoomModel(catalogue(false))).toBeNull();
  });

  it("reads the funding, the vote and the custody from the catalogue", () => {
    const model = acquisitionRoomModel(catalogue());
    expect(model).not.toBeNull();
    expect(model?.vote).toMatchObject({ voters: 81, tdh: 60979208 });
    expect(model?.proceeds).toEqual({
      date: "2026-09-21T08:56:23Z",
      ether: "2.513665",
    });
    expect(model?.agentFunding?.date).toBe("2026-10-14T15:25:23Z");
    expect(model?.contribution).toEqual({
      date: "2026-10-16T19:25:47Z",
      ether: "0.5",
    });
    expect(model?.price).toBe("3.01");
    // The sender's address matches the minter's whatever its letter case.
    expect(model?.fromMinter).toBe(true);
    expect(model?.fundingHref).toBe(`${ACQ_HREF}#funding`);
    expect(model?.statementsHref).toBe(`${ACQ_HREF}#statements`);
    // The Meme Card link points at the vote itself, so it is not repeated.
    expect(model?.memeCard).toBeNull();
  });
});

describe("a transfer beside its chronology entry", () => {
  const entry = "2026-10-16T14:00:00Z";

  it("gives the time when the transfer fell on the entry's day", () => {
    expect(transferWhen("2026-10-16T19:25:47Z", entry)).toEqual({
      kind: "time",
      time: "19:25",
    });
  });

  it("says only the same day when the record gives no time", () => {
    expect(transferWhen("2026-10-16", entry)).toEqual({ kind: "sameDay" });
  });

  it("gives the transfer's own day when it fell on another", () => {
    expect(transferWhen("2026-10-15T09:00:00Z", entry)).toEqual({
      kind: "date",
      day: "2026-10-15",
    });
  });

  it("is null when the transfer has no ISO date", () => {
    expect(transferWhen("", entry)).toBeNull();
  });
});
