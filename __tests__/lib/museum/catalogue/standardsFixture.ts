// A release 3 (profile V1.2) work and its neighbours as the standards
// exporters receive them: a photograph with Getty AAT terms and an EDTF
// date, its photographer with ULAN and Wikidata IDs, and a file that
// documents it. Not a test file itself.
import { profileSubjectId } from "@/lib/museum/onchain/profile";
import type {
  CatalogueStandards,
  StandardsInput,
  StandardsRecord,
} from "@/lib/museum/catalogue/types";

const NS = "6529networkmuseum";
const AAT = "http://vocab.getty.edu/aat/";
export const REGISTRY =
  "eip155:11155111:0x10e1c00d13c9281d9aed0c8581c41fea95c2bc03";
export const IMAGE_CID =
  "bafkreigsr2e3pssymr6obn5as6okqe4niij4hqfubagxnn7rks2seyjlaq";
export const WORK_HREF = "/museum/network/works/6529NM-W-0901";

function ref(localId: string) {
  return { local_id: localId, record_type: "PRV_ENTITY" };
}

function record(
  recordType: string,
  kind: string,
  localId: string,
  body: Record<string, unknown>
): StandardsRecord {
  return {
    subjectId: profileSubjectId(NS, recordType, localId),
    version: 1,
    payload: {
      profile: "PRV_PROFILE_V1.2",
      record_type: recordType,
      kind,
      subject: { ns: NS, local_id: localId },
      effective_at: "2026-11-29T14:00:00Z",
      status: "active",
      visibility: "public",
      lang: "en",
      body,
    },
    cid: null,
    contentHash: null,
    publisher: null,
    publishedAt: 1_795_959_240,
  };
}

const work = record("PRV_ENTITY", "work", "6529NM-W-0901", {
  label: { en: "Children of Europe" },
  classified_as: [`${AAT}300046300`],
  identifiers: [{ scheme: "accession_number", value: "6529NM.2026.009.01" }],
  created_by: [
    {
      agent: ref("6529NM-ART-0901"),
      role: "artist",
      role_classified_as: [`${AAT}300025687`],
    },
  ],
  date: "1948~",
});
export const artist = record("PRV_ENTITY", "agent", "6529NM-ART-0901", {
  label: { en: "David Seymour" },
  identifiers: [
    { scheme: "wikidata", value: "Q375282" },
    { scheme: "ulan", value: "500069009" },
  ],
});
const file = record("PRV_ENTITY", "digital_object", "6529NM-MED-0901", {
  label: { en: "Children of Europe presentation image" },
  media: [
    {
      role: "derivative",
      content: {
        cid: IMAGE_CID,
        sha256:
          "0xd28e89b7ca58647ce0b7a0979ca8138d4213c3c0b4080d76b7f154b522612b04",
        bytes: 510_514,
        media_type: "image/webp",
        canonicalization: "RAW_BYTES",
      },
    },
  ],
});
const documents = record("PRV_RELATION", "documents", "6529NM-REL-0901", {
  source: ref("6529NM-MED-0901"),
  target: ref("6529NM-W-0901"),
});

/** The work's exporter input; without images when `images` is false. */
export function workInput(images = true): StandardsInput {
  return {
    subjectId: work.subjectId,
    localId: "6529NM-W-0901",
    subjectKind: "work",
    registry: REGISTRY,
    href: WORK_HREF,
    records: images ? [work, artist, file, documents] : [work, artist],
    imageSizes: images ? [{ cid: IMAGE_CID, width: 1280, height: 1920 }] : [],
    iiifSubjects: images ? [work.subjectId, file.subjectId] : [],
  };
}

/** The artist's exporter input. */
export function artistInput(): StandardsInput {
  return {
    subjectId: artist.subjectId,
    localId: "6529NM-ART-0901",
    subjectKind: "other",
    registry: REGISTRY,
    href: "/museum/network/artists/david-seymour",
    records: [artist],
    imageSizes: [],
    iiifSubjects: [],
  };
}

/** The work's section data, as `Catalogue.standardsFor` gives it. */
export function workStandards(images = true): CatalogueStandards {
  return {
    rows: [
      {
        key: "objectType",
        terms: [
          {
            uri: `${AAT}300046300`,
            id: "300046300",
            label: "photographs",
            href: "https://vocab.getty.edu/page/aat/300046300",
          },
        ],
      },
      {
        key: "medium",
        terms: [
          {
            uri: `${AAT}300010900`,
            id: "300010900",
            label: null,
            href: "https://vocab.getty.edu/page/aat/300010900",
          },
        ],
      },
    ],
    date: "1948~",
    input: workInput(images),
  };
}
