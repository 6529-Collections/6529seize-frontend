/**
 * @jest-environment node
 */
// A withdrawn record stays readable but drives nothing a page says, as the
// toolkit's descriptive and rights mappings leave it out; artists merge by
// what identifies them, never by name; and a work's rights line comes from
// one rights record chosen by a fixed rule.
import { extendedSnapshot } from "@/__tests__/lib/museum/onchain/extendedFixture";
import { buildCatalogue } from "@/lib/museum/catalogue/build";
import { baseContext } from "@/lib/museum/catalogue/context";
import { eventsFor, recordLinesFor } from "@/lib/museum/catalogue/events";
import type { Catalogue } from "@/lib/museum/catalogue/types";
import type {
  OnchainMuseumRecord,
  OnchainMuseumSnapshot,
} from "@/lib/museum/onchain/museum";
import {
  buildOnchainMuseumView,
  type OnchainLabeler,
  type OnchainMuseumView,
} from "@/lib/museum/onchain/presentation";
import {
  profileSubjectId,
  readProfileCore,
} from "@/lib/museum/onchain/profile";
import {
  collectionOf,
  creatorsOf,
  liveGeneratorOf,
  rightsOf,
} from "@/lib/museum/onchain/works";

const NS = "6529networkmuseum";
const GENERATOR = "https://generator.artblocks.io/1/0xabc/9990001";

const labeler: OnchainLabeler = {
  entityGroup: (key) => `group:${key}`,
  entitySingular: (key) => `entity:${key}`,
  family: (recordType) => `family:${recordType}`,
  recordKind: (family, kind) => `${family}/${kind}`,
  recordKindPlural: (family, kind) => `${family}/${kind}s`,
  documentKind: (kind) => `document:${kind}`,
  relation: (kind, source, target) => `${source} [${kind}] ${target}`,
  dated: (kind, isoDate) => `${kind} ${isoDate.slice(0, 10)}`,
  textGroup: (kind) => `texts:${kind}`,
  unverifiedGroup: () => "unverified",
};

function ref(localId: string, recordType = "PRV_ENTITY") {
  return { local_id: localId, record_type: recordType };
}

interface Draft {
  readonly recordType: string;
  readonly kind: string;
  readonly localId: string;
  readonly body: Record<string, unknown>;
  readonly about?: readonly string[];
  readonly status?: string;
  readonly effectiveAt?: string;
  readonly ext?: Record<string, unknown>;
}

/** A verified record built from a profile payload, as the reader returns it. */
function maker(template: OnchainMuseumRecord) {
  return (draft: Draft): OnchainMuseumRecord => {
    const payload: Record<string, unknown> = {
      profile: "PRV_PROFILE_V1.1",
      record_type: draft.recordType,
      kind: draft.kind,
      subject: { ns: NS, local_id: draft.localId },
      effective_at: draft.effectiveAt ?? "2026-08-01T00:00:00Z",
      status: draft.status ?? "active",
      lang: "en",
      about: (draft.about ?? []).map((item) => ({
        ref: ref(item),
        role: "primary",
      })),
      body: draft.body,
      ...(draft.ext === undefined ? {} : { ext: { [NS]: draft.ext } }),
    };
    const profile = readProfileCore(payload);
    if (profile === null) throw new Error(draft.localId);
    return {
      ...template,
      subjectId: profileSubjectId(NS, draft.recordType, draft.localId),
      recordType: draft.recordType,
      state: "verified",
      content: { kind: "json", payload },
      profile,
      text: null,
      label: draft.localId,
    };
  };
}

type Make = ReturnType<typeof maker>;

function work(make: Make, localId: string, title: string, artist?: string) {
  return make({
    recordType: "PRV_ENTITY",
    kind: "work",
    localId,
    body: {
      label: { en: title },
      ...(artist === undefined
        ? {}
        : { created_by: [{ agent: ref(artist), role: "artist" }] }),
    },
  });
}

function agent(
  make: Make,
  localId: string,
  name: string,
  identifiers: readonly { scheme: string; value: string }[] = [],
  ext?: Record<string, unknown>
) {
  return make({
    recordType: "PRV_ENTITY",
    kind: "agent",
    localId,
    body: { label: { en: name }, identifiers },
    ...(ext === undefined ? {} : { ext }),
  });
}

function relation(
  make: Make,
  kind: string,
  localId: string,
  source: string,
  target: string,
  status = "active"
) {
  return make({
    recordType: "PRV_RELATION",
    kind,
    localId,
    status,
    body: { source: ref(source), target: ref(target) },
  });
}

function rights(
  make: Make,
  localId: string,
  about: string,
  licence: string,
  effectiveAt: string,
  status = "active"
) {
  return make({
    recordType: "PRV_RIGHTS",
    kind: "copyright",
    localId,
    status,
    effectiveAt,
    about: [about],
    body: { status: "licensed", licence: { name: licence } },
  });
}

/** The records the tests add to the fixture release. */
function extraRecords(make: Make): OnchainMuseumRecord[] {
  return [
    // A work whose every link and statement is withdrawn.
    work(make, "6529NM-W-0990", "Withdrawn Links"),
    agent(make, "6529NM-ART-0990", "Ada Withdrawn"),
    relation(
      make,
      "created_by",
      "6529NM-REL-0990",
      "6529NM-W-0990",
      "6529NM-ART-0990",
      "withdrawn"
    ),
    relation(
      make,
      "member_of",
      "6529NM-REL-0991",
      "6529NM-W-0990",
      "6529NM-C-0001",
      "withdrawn"
    ),
    make({
      recordType: "PRV_ENTITY",
      kind: "digital_object",
      localId: "6529NM-MED-0990",
      body: { label: { en: "Withdrawn generator" } },
      ext: {
        profile: {
          media: {
            media_type: "text/html",
            source_locator: { uri: GENERATOR },
          },
        },
      },
    }),
    relation(
      make,
      "documents",
      "6529NM-REL-0992",
      "6529NM-MED-0990",
      "6529NM-W-0990",
      "withdrawn"
    ),
    rights(
      make,
      "6529NM-RIGHTS-0990",
      "6529NM-W-0990",
      "Withdrawn licence",
      "2026-11-01T00:00:00Z",
      "withdrawn"
    ),
    rights(
      make,
      "6529NM-RIGHTS-0991",
      "6529NM-W-0990",
      "CC BY 4.0",
      "2026-09-01T00:00:00Z"
    ),
    make({
      recordType: "PRV_EVENT",
      kind: "transfer",
      localId: "6529NM-EVT-0990",
      status: "withdrawn",
      about: ["6529NM-W-0990"],
      body: {
        participants: [{ agent: ref("6529NM-I-0001"), role: "recipient" }],
      },
    }),
    make({
      recordType: "PRV_EVENT",
      kind: "transfer",
      localId: "6529NM-EVT-0991",
      about: ["6529NM-W-0990"],
      body: {
        participants: [{ agent: ref("6529NM-I-0001"), role: "recipient" }],
      },
    }),
    // Wave votes no decision cites: one withdrawn, one standing.
    make({
      recordType: "PRV_OBSERVATION",
      kind: "api_status",
      localId: "6529NM-OBS-0990",
      status: "withdrawn",
      body: { result: { wave_serial: 99001, source_status: "WINNER" } },
    }),
    make({
      recordType: "PRV_OBSERVATION",
      kind: "api_status",
      localId: "6529NM-OBS-0991",
      body: { result: { wave_serial: 99002, source_status: "WINNER" } },
    }),
    // Its twin with every link standing.
    work(make, "6529NM-W-0991", "Standing Links"),
    agent(make, "6529NM-ART-0991", "Ada Standing"),
    relation(
      make,
      "created_by",
      "6529NM-REL-0993",
      "6529NM-W-0991",
      "6529NM-ART-0991"
    ),
    relation(
      make,
      "member_of",
      "6529NM-REL-0994",
      "6529NM-W-0991",
      "6529NM-C-0001"
    ),
    // Two rights records, the newer listed first and the older last.
    rights(
      make,
      "6529NM-RIGHTS-0993",
      "6529NM-W-0991",
      "Newer licence",
      "2026-11-01T00:00:00Z"
    ),
    rights(
      make,
      "6529NM-RIGHTS-0992",
      "6529NM-W-0991",
      "Older licence",
      "2026-10-01T00:00:00Z"
    ),
    // Two people with one name, and no identifier in common.
    agent(make, "6529NM-ART-0960", "Jordan Lee", [
      { scheme: "ulan", value: "500000001" },
    ]),
    agent(make, "6529NM-ART-0961", "Jordan Lee", [
      { scheme: "ulan", value: "500000002" },
    ]),
    work(make, "6529NM-W-0960", "First Jordan", "6529NM-ART-0960"),
    work(make, "6529NM-W-0961", "Second Jordan", "6529NM-ART-0961"),
    // One person in two current records that share a Wikidata ID.
    agent(make, "6529NM-ART-0962", "Mira Sol", [
      { scheme: "wikidata", value: "Q900001" },
    ]),
    agent(make, "6529NM-AGT-0962", "Mira Sol", [
      { scheme: "wikidata", value: "q900001" },
    ]),
    work(make, "6529NM-W-0962", "Mira One", "6529NM-ART-0962"),
    work(make, "6529NM-W-0963", "Mira Two", "6529NM-AGT-0962"),
    // One person in two records that an authority record ID links.
    agent(make, "6529NM-ART-0964", "Rui Costa", [], {
      profile: { authority: { authority_record_ids: ["6529NM-AGT-0964"] } },
    }),
    agent(make, "6529NM-AGT-0964", "Rui Costa"),
    work(make, "6529NM-W-0964", "Rui One", "6529NM-ART-0964"),
    work(make, "6529NM-W-0965", "Rui Two", "6529NM-AGT-0964"),
  ];
}

let snapshot: OnchainMuseumSnapshot;
let view: OnchainMuseumView;
let catalogue: Catalogue;

function viewOf(records: readonly OnchainMuseumRecord[]): OnchainMuseumView {
  return buildOnchainMuseumView(
    { ...snapshot, records },
    {
      labeler,
      compare: (left, right) => left.localeCompare(right, "en-US"),
    }
  );
}

function record(localId: string): OnchainMuseumRecord {
  const found = view.snapshot.records.find(
    (item) => item.profile?.localId === localId
  );
  if (found === undefined) throw new Error(localId);
  return found;
}

function workOf(id: string) {
  const found = catalogue.workById(id);
  if (found === null) throw new Error(id);
  return found;
}

beforeAll(async () => {
  const base = await extendedSnapshot();
  const template = base.records[0];
  if (template === undefined) throw new Error("empty fixture");
  snapshot = {
    ...base,
    records: [...base.records, ...extraRecords(maker(template))],
  };
  view = viewOf(snapshot.records);
  catalogue = buildCatalogue(view);
});

describe("withdrawn records", () => {
  it("give a work no relation edge: no creator, collection or generator", () => {
    const withdrawn = record("6529NM-W-0990");
    expect(view.edgesOf(withdrawn)).toEqual([]);
    expect(creatorsOf(view, withdrawn)).toEqual([]);
    expect(collectionOf(view, withdrawn)).toBeNull();
    expect(liveGeneratorOf(view, withdrawn)).toBeNull();
    const standing = record("6529NM-W-0991");
    expect(creatorsOf(view, standing).map((item) => item.profile?.localId))
      .toEqual(["6529NM-ART-0991"]);
    expect(collectionOf(view, standing)?.profile?.localId).toBe(
      "6529NM-C-0001"
    );
  });

  it("leave the work page without the artist, and the agent without a page", () => {
    expect(workOf("6529NM-W-0990").artists).toEqual([]);
    expect(workOf("6529NM-W-0991").artists.map((link) => link.label)).toEqual(
      ["Ada Standing"]
    );
    expect(
      catalogue.artists.some((artist) => artist.name === "Ada Withdrawn")
    ).toBe(false);
  });

  it("give no rights line", () => {
    expect(
      rightsOf(view, record("6529NM-W-0990")).map((item) => item.licence)
    ).toEqual(["CC BY 4.0"]);
    expect(workOf("6529NM-W-0990").rights?.licence).toBe("CC BY 4.0");
  });

  it("give no event step and no Record block line", () => {
    const context = baseContext(view);
    expect(
      eventsFor(context, [record("6529NM-W-0990")], new Set()).map(
        (item) => item.profile?.localId
      )
    ).toEqual(["6529NM-EVT-0991"]);
    const lines = recordLinesFor(view, [record("6529NM-W-0990")]);
    const ids = new Set(lines.map((line) => line.proof.subjectId));
    for (const localId of ["6529NM-RIGHTS-0990", "6529NM-EVT-0990"]) {
      expect(ids.has(record(localId).subjectId)).toBe(false);
    }
    for (const localId of ["6529NM-RIGHTS-0991", "6529NM-EVT-0991"]) {
      expect(ids.has(record(localId).subjectId)).toBe(true);
    }
  });

  it("give no decision from a withdrawn Wave observation", () => {
    expect(catalogue.decisionById("99001")).toBeNull();
    expect(catalogue.decisionById("99002")?.outcome).toBe("adopted");
  });
});

describe("rights line", () => {
  it("comes from the newest rights record, whatever the record order", () => {
    expect(workOf("6529NM-W-0991").rights?.licence).toBe("Newer licence");
    // The same records with the two rights records in the other order.
    const newer = record("6529NM-RIGHTS-0993");
    const older = record("6529NM-RIGHTS-0992");
    const swapped = snapshot.records.map((item) => {
      if (item === newer) return older;
      if (item === older) return newer;
      return item;
    });
    expect(
      buildCatalogue(viewOf(swapped)).workById("6529NM-W-0991")?.rights
        ?.licence
    ).toBe("Newer licence");
  });
});

describe("artist identity", () => {
  it("gives two people with one name two pages", () => {
    const jordans = catalogue.artists.filter(
      (artist) => artist.name === "Jordan Lee"
    );
    expect(jordans.map((artist) => artist.href).sort()).toEqual([
      "/museum/network/artists/jordan-lee",
      "/museum/network/artists/jordan-lee-6529nm-art-0961",
    ]);
    expect(workOf("6529NM-W-0960").artists[0]?.href).not.toBe(
      workOf("6529NM-W-0961").artists[0]?.href
    );
  });

  it("merges records that share a Wikidata ID", () => {
    const mira = catalogue.artists.filter(
      (artist) => artist.name === "Mira Sol"
    );
    expect(mira).toHaveLength(1);
    expect(mira[0]?.works.map((item) => item.id).sort()).toEqual([
      "6529NM-W-0962",
      "6529NM-W-0963",
    ]);
  });

  it("merges a record with the authority record it names", () => {
    const rui = catalogue.artists.filter(
      (artist) => artist.name === "Rui Costa"
    );
    expect(rui).toHaveLength(1);
    expect(rui[0]?.href).toBe("/museum/network/artists/rui-costa");
    expect(catalogue.hrefForSubject(record("6529NM-AGT-0964").subjectId)).toBe(
      rui[0]?.href
    );
  });
});
