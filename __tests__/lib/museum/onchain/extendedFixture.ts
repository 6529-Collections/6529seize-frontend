// The fixture release plus a few records shaped like the live release's
// accessions, lots, live generators and texts, for the index and texts page
// tests. Not a test file itself.
import {
  fixtureStore,
  profileFixture,
  storeFetcher,
} from "@/__tests__/fixtures/museum-onchain-profile";
import { fixtureRegistrySnapshot } from "@/lib/museum/onchain/fixture";
import type { OnchainWorkImage } from "@/lib/museum/onchain/media";
import {
  buildOnchainMuseum,
  type OnchainMuseumRecord,
  type OnchainMuseumSnapshot,
} from "@/lib/museum/onchain/museum";
import {
  profileSubjectId,
  readProfileCore,
} from "@/lib/museum/onchain/profile";

const NS = "6529networkmuseum";
export const GENERATOR =
  "https://generator.artblocks.io/1/0xa7d8d9ef8d8ce8992df33d8b8cf4aebabd5bd270/100000031";
const TAKE_THE_KEY_SHA256 =
  "d28e89b7ca58647ce0b7a0979ca8138d4213c3c0b4080d76b7f154b522612b04";
const PROPOSAL = "records/proposed-gifts/6529NM-PG-2026-001/public/scholarship";

function ref(localId: string, recordType = "PRV_ENTITY") {
  return { local_id: localId, record_type: recordType };
}

interface Draft {
  readonly recordType: string;
  readonly kind: string;
  readonly localId: string;
  readonly body: Record<string, unknown>;
  readonly about?: readonly unknown[];
  readonly ext?: Record<string, unknown>;
}

type Make = (draft: Draft) => OnchainMuseumRecord;

/** Builds verified records from payloads, as the reader would return them. */
function maker(template: OnchainMuseumRecord): Make {
  return (draft) => {
    const payload: Record<string, unknown> = {
      profile: "PRV_PROFILE_V1.1",
      record_type: draft.recordType,
      kind: draft.kind,
      subject: { ns: NS, local_id: draft.localId },
      effective_at: "2026-08-01T00:00:00Z",
      status: "active",
      lang: "en",
      about: (draft.about ?? []).map((item) => ({
        ref: item,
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

function image(key: string, sha256: string): OnchainWorkImage {
  return {
    key,
    mediaEntityId: null,
    altText: `Image of ${key}`,
    derivatives: [
      { width: 640, height: 480, cid: "bafkreitest", sha256, byteSize: 10 },
    ],
    rightsStatus: null,
    rightsTerms: [],
    displayStatus: "approved_by_reviewed_display_authority",
    manifestPath:
      "records/programs/6529NM-AP-01/public/presentation-manifest.json",
    animation: null,
    liveViewInstructions: null,
  };
}

function extraRecords(make: Make): OnchainMuseumRecord[] {
  const entity = (
    kind: string,
    localId: string,
    body: Record<string, unknown>,
    ext?: Record<string, unknown>
  ) =>
    make({
      recordType: "PRV_ENTITY",
      kind,
      localId,
      body,
      ...(ext === undefined ? {} : { ext }),
    });
  const relation = (
    kind: string,
    localId: string,
    source: string,
    target: string
  ) =>
    make({
      recordType: "PRV_RELATION",
      kind,
      localId,
      body: { source: ref(source), target: ref(target) },
    });
  const text = (
    localId: string,
    title: string,
    path: string,
    about: readonly string[] = [],
    kind = "report"
  ) =>
    make({
      recordType: "PRV_DOCUMENT",
      kind,
      localId,
      body: { title: { en: title } },
      about: about.map((item) => ref(item)),
      ext: { path },
    });
  const accession = (
    localId: string,
    label: string,
    number: string,
    members: readonly string[]
  ) =>
    entity("set", localId, {
      label: { en: label },
      identifiers: [{ scheme: "accession_number", value: number }],
      members: members.map((member) => ({ ref: ref(member) })),
    });
  return [
    // Casey Reas: the acquisition, an accession, its lot of one object and
    // the decision on it.
    entity("set", "6529NM-CA-2026-001", {
      label: { en: "The System in Seven States" },
      members: [{ ref: ref("6529NM-W-0001") }],
    }),
    accession(
      "6529NM-ACC-ENT-0001",
      "Casey Reas accession 6529NM.2026.001",
      "6529NM.2026.001",
      ["6529NM-W-0001"]
    ),
    entity("set", "6529NM.2026.001", {
      label: { en: "6529NM.2026.001" },
      identifiers: [{ scheme: "accession_number", value: "6529NM.2026.001" }],
      members: [ref("6529NM.2026.001.01")],
    }),
    make({
      recordType: "PRV_DECISION",
      kind: "accession",
      localId: "6529NM.2026.001.DECISION",
      body: { outcome: "accessioned" },
      about: [ref("6529NM.2026.001")],
    }),
    // CENTURY #31's live generator documents it.
    entity(
      "digital_object",
      "6529NM-MED-0010",
      { label: { en: "CENTURY #31 official Art Blocks live generator" } },
      {
        profile: {
          media: {
            media_type: "text/html",
            source_locator: { uri: GENERATOR },
          },
        },
      }
    ),
    relation(
      "documents",
      "6529NM-REL-9001",
      "6529NM-MED-0010",
      "6529NM-W-0001"
    ),
    // Take the Key! joins the collection through an accession with no lot.
    relation("member_of", "6529NM-REL-9002", "6529NM-W-0008", "6529NM-C-0001"),
    accession(
      "6529NM-ACC-ENT-0002",
      "Keys accession 6529NM.2026.002",
      "6529NM.2026.002",
      ["6529NM-W-0008"]
    ),
    // Two records that share a name, and the texts about them.
    entity("publication", "6529NM-PUB-0001", {
      label: { en: "Conflict at Its Edges" },
    }),
    entity("set", "6529NM-CA-2026-003", {
      label: { en: "Conflict at Its Edges" },
    }),
    text(
      "DOC-ESSAY-1",
      "Conflict at Its Edges",
      `${PROPOSAL}/essays/conflict-at-its-edges.md`,
      ["6529NM-PUB-0001"],
      "essay"
    ),
    text(
      "DOC-ESSAY-2",
      "Conflict at Its Edges",
      `${PROPOSAL}/entities/conflict-at-its-edges.md`,
      ["6529NM-CA-2026-003"],
      "essay"
    ),
    text(
      "DOC-ESSAY-3",
      "Conflict at Its Edges",
      `${PROPOSAL}/chronologies/conflict-at-its-edges.md`,
      ["6529NM-CA-2026-003"],
      "essay"
    ),
    // Release 2 links a proposal text to its accession through `about`.
    text("DOC-LINKED", "Acquisition narrative", `${PROPOSAL}/essays/a.md`, [
      "6529NM-ACC-ENT-0002",
    ]),
    // Working documents, wherever they sit.
    text("DOC-WP", "WP-3 source register", `${PROPOSAL}/sources/register.md`),
    text(
      "DOC-STATE",
      "Keys and Gates publication integration — current state",
      "records/programs/6529NM-AP-01/public/publication-integration.md"
    ),
    // One title in two accessions.
    text(
      "DOC-REVIEW-1",
      "Technical and condition review",
      "records/accessions/6529NM.2026.001/public/technical-review.md",
      ["6529NM-ACC-ENT-0001"]
    ),
    text(
      "DOC-REVIEW-2",
      "Technical and Condition Review",
      "records/accessions/6529NM.2026.002/public/technical-review.md",
      ["6529NM-ACC-ENT-0002"]
    ),
  ];
}

/** The fixture snapshot with the extra records and Take the Key!'s image. */
export async function extendedSnapshot(): Promise<OnchainMuseumSnapshot> {
  const base = await buildOnchainMuseum(
    fixtureRegistrySnapshot(profileFixture),
    storeFetcher(fixtureStore()),
    0,
    "fixture"
  );
  const template = base.records[0];
  if (template === undefined) throw new Error("empty fixture");
  return {
    ...base,
    records: [...base.records, ...extraRecords(maker(template))],
    media: {
      ...base.media,
      images: {
        "6529NM-AP-01-OUT-001": image(
          "6529NM-AP-01-OUT-001",
          TAKE_THE_KEY_SHA256
        ),
      },
    },
  };
}

/** A record of the snapshot by its local ID. */
export function byLocalId(
  snapshot: OnchainMuseumSnapshot,
  localId: string
): OnchainMuseumRecord {
  const found = snapshot.records.find(
    (item) => item.profile?.localId === localId
  );
  if (found === undefined) throw new Error(localId);
  return found;
}
