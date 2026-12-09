/**
 * @jest-environment node
 */
// Museum release 3 (profile V1.2), read from the field map's example
// payloads (`__tests__/fixtures/museum-release3`) plus the few records that
// connect them: the works, objects and lots the examples name, and two
// curated acquisitions the examples imply (marked SCAFFOLD below).
import { getAddress } from "viem";
import examples from "@/__tests__/fixtures/museum-release3/field-map-examples.json";
import tallies from "@/__tests__/fixtures/museum-release3/wave-vote-tallies.json";
import deed from "@/__tests__/fixtures/museum-signed-statements/deed-of-gift.json";
import {
  fixtureStore,
  profileFixture,
  storeFetcher,
} from "@/__tests__/fixtures/museum-onchain-profile";
import { decisionName } from "@/components/museum/catalogue/decisionName";
import { pathLineText } from "@/components/museum/catalogue/PathLine";
import { buildCatalogue } from "@/lib/museum/catalogue/build";
import {
  exportStandard,
  STANDARD_KINDS,
} from "@/lib/museum/catalogue/standardsExport";
import type { Catalogue } from "@/lib/museum/catalogue/types";
import { fixtureRegistrySnapshot } from "@/lib/museum/onchain/fixture";
import {
  buildOnchainMuseum,
  type OnchainMuseumRecord,
} from "@/lib/museum/onchain/museum";
import {
  buildOnchainMuseumView,
  type OnchainLabeler,
} from "@/lib/museum/onchain/presentation";
import {
  profileSubjectId,
  readProfileCore,
} from "@/lib/museum/onchain/profile";

const NS = "6529networkmuseum";
const AAT_LOTS = "http://vocab.getty.edu/aat/300411308";
const AAT_GIFT = "http://vocab.getty.edu/aat/300417637";
const AAT_PURCHASE = "http://vocab.getty.edu/aat/300417642";
const DONOR = "0x6daa633c23615a29471deafae351727867e7dad1";
const CUSTODY = "eip155:1:0xd8da6bf26964af9d7eed9e03e53415d37aa96045";
const AAT = "http://vocab.getty.edu/aat/";
/** The image of a file that documents W-0024 (SCAFFOLD), with its derivative's size. */
const IMAGE = {
  cid: "bafkreigsr2e3pssymr6obn5as6okqe4niij4hqfubagxnn7rks2seyjlaq",
  sha256: "d28e89b7ca58647ce0b7a0979ca8138d4213c3c0b4080d76b7f154b522612b04",
  bytes: 510_514,
};
const HOLDING = {
  evidence_class: "D",
  label: "Example Museum of Photography, Paris: Children of Europe",
  notes: "Public collection holding, from the museum's online catalogue.",
  uri: "https://example.org/collection/seymour-children-of-europe",
};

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

type Payload = Record<string, unknown>;

function ref(localId: string, recordType = "PRV_ENTITY") {
  return { local_id: localId, record_type: recordType };
}

function payload(
  recordType: string,
  kind: string,
  localId: string,
  body: Payload,
  extra: Payload = {}
): Payload {
  return {
    profile: "PRV_PROFILE_V1.2",
    record_type: recordType,
    kind,
    subject: { ns: NS, local_id: localId },
    effective_at: "2026-11-29T14:00:00Z",
    status: "active",
    visibility: "public",
    lang: "en",
    revision: { reason: "initial" },
    body,
    ...extra,
  };
}

function entity(
  kind: string,
  localId: string,
  body: Payload,
  extra: Payload = {}
): Payload {
  return payload("PRV_ENTITY", kind, localId, body, extra);
}

function lot(accession: string, objects: readonly string[]): Payload {
  return entity("set", accession, {
    label: { en: accession },
    identifiers: [{ scheme: "accession_number", value: accession }],
    members: objects.map((item) => ref(item)),
  });
}

function workPayload(
  localId: string,
  title: string,
  objectNumber: string | null,
  extra: Payload = {}
): Payload {
  return entity("work", localId, {
    label: { en: title },
    identifiers:
      objectNumber === null
        ? []
        : [{ scheme: "accession_number", value: objectNumber }],
    ...extra,
  });
}

function object(objectNumber: string): Payload {
  return entity("object", objectNumber, {
    label: { en: objectNumber },
    identifiers: [{ scheme: "accession_number", value: objectNumber }],
  });
}

/** A Wave decision about an acquisition (SCAFFOLD). */
function vote(
  localId: string,
  kind: string,
  outcome: string,
  acquisitionId: string
): Payload {
  return payload(
    "PRV_DECISION",
    kind,
    localId,
    {
      decided_by: [
        {
          agent: "https://6529.io/waves/5f207393-5418-4a75-8738-e40edb44a94d",
          role: "tdh_vote",
        },
      ],
      outcome,
    },
    { about: [{ ref: ref(acquisitionId), role: "acquisition" }] }
  );
}

/** A Wave decision on collecting scope that names no acquisition (SCAFFOLD). */
function scope(localId: string, ext?: Payload): Payload {
  return payload(
    "PRV_DECISION",
    "governance",
    localId,
    {
      decided_by: [
        {
          agent: "https://6529.io/waves/5f207393-5418-4a75-8738-e40edb44a94d",
          role: "tdh_vote",
        },
      ],
      outcome: "adopted",
      text: { en: "The Network brought a collection within the scope." },
    },
    {
      about: [
        {
          ref: `https://6529.io/waves/5f207393-5418-4a75-8738-e40edb44a94d?drop=${localId}`,
          role: "primary",
        },
      ],
      ...(ext === undefined ? {} : { ext: { [NS]: ext } }),
    }
  );
}

/**
 * Current versions' on-chain labels; every other record's label is its
 * local ID. A release titles a decision through this label.
 */
const CHAIN_LABELS: Record<string, string> = {
  "6529NM-GOV-1400003": "Funding for the open call",
  "6529NM-GOV-1400005": "Preapproval of gifts of Autoglyphs",
  "6529NM-GOV-1400006": "Wave decision 1400006",
  "6529NM-GOV-1400007": "Wave decision 1400007",
  // Bytes that are not valid UTF-8 decode with U+FFFD: not a title.
  "6529NM-GOV-1400008": "Preapproval of gifts of original Rare Pepe \uFFFD",
  "6529NM-GOV-1400009": "Preapproval of gifts from a collection",
};

/** A text filed under About; null `documentClass` names none (SCAFFOLD). */
function aboutText(
  localId: string,
  title: string,
  path: string,
  documentClass: string | null
): Payload {
  return payload(
    "PRV_DOCUMENT",
    "report",
    localId,
    { title: { en: title } },
    {
      about: [{ ref: ref("6529NM-I-0001"), role: "about_museum" }],
      ext: {
        [NS]:
          documentClass === null
            ? { path }
            : { path, document_class: documentClass },
      },
    }
  );
}

function edited(
  localId: string,
  change: (source: Payload) => Payload
): Payload {
  const found = (examples as Payload[]).find(
    (item) => (item["subject"] as Payload)["local_id"] === localId
  );
  if (found === undefined) throw new Error(localId);
  return change(structuredClone(found));
}

/** The records that connect the examples to one another (SCAFFOLD). */
function scaffold(): Payload[] {
  return [
    // Two different names that fold to one address segment ("s-ren").
    entity("agent", "6529NM-ART-0901", { label: { en: "Søren" } }),
    entity("agent", "6529NM-ART-0902", { label: { en: "S. Ren" } }),
    // Works, objects and lots the examples name.
    workPayload("6529NM-W-0036", "MAX PAIN", "6529NM.2026.004.01"),
    workPayload(
      "6529NM-W-0037",
      "Chromie Squiggle #6529",
      "6529NM.2026.006.01"
    ),
    workPayload("6529NM-W-0001", "CENTURY #31", "6529NM.2026.001.01"),
    workPayload("6529NM-W-0030", "Amazônia, Yanomami", null),
    workPayload("6529NM-W-0024", "Picasso and Guernica", null, {
      created_by: [
        {
          agent: ref("6529NM-AGT-0018"),
          role: "artist",
          role_classified_as: [`${AAT}300025687`],
        },
      ],
      // V1.2 terms and an EDTF date; 300010900 has no label the site holds.
      classified_as: [`${AAT}300046300`],
      materials: [`${AAT}300010900`],
      date: "1937~",
    }),
    entity("digital_object", "6529NM-MED-0903", {
      label: { en: "Picasso and Guernica presentation image" },
      media: [
        {
          role: "derivative",
          content: {
            cid: IMAGE.cid,
            sha256: `0x${IMAGE.sha256}`,
            bytes: IMAGE.bytes,
            media_type: "image/webp",
            canonicalization: "RAW_BYTES",
          },
        },
      ],
    }),
    payload("PRV_RELATION", "documents", "6529NM-REL-0903", {
      source: ref("6529NM-MED-0903"),
      target: ref("6529NM-W-0024"),
      qualifier: { media_context: "documentation" },
    }),
    workPayload("6529NM-W-0050", "A proposed work", null),
    object("6529NM.2026.006.01"),
    object("6529NM.2026.001.01"),
    lot("6529NM.2026.006", ["6529NM.2026.006.01"]),
    lot("6529NM.2026.001", ["6529NM.2026.001.01"]),
    // Curated acquisitions for lots .001 and .006 (the field map has the CA
    // shape in CA-2026-006; .006's CA is not in the preview yet).
    entity("set", "6529NM-CA-2026-001", {
      label: { en: "The System in Seven States" },
      classified_as: [AAT_LOTS, AAT_GIFT],
      identifiers: [{ scheme: "accession_number", value: "6529NM.2026.001" }],
      members: [ref("6529NM-W-0001")],
    }),
    entity(
      "set",
      "6529NM-CA-2026-099",
      {
        label: { en: "Chromie Squiggle #6529" },
        classified_as: [AAT_LOTS, AAT_PURCHASE],
        identifiers: [{ scheme: "accession_number", value: "6529NM.2026.006" }],
        members: [ref("6529NM-W-0037")],
      },
      {
        ext: {
          [NS]: {
            acquisition_path: "meme_card_funding",
            // The day the Museum received the lot, before its accession.
            profile: {
              collection_entry: {
                status: "entered",
                entered_on: "2026-10-19",
                as_of: "2026-12-07",
              },
            },
          },
        },
      }
    ),
    // A proposal still open in the Wave, with a malformed entry day.
    entity(
      "set",
      "6529NM-CA-2026-098",
      {
        label: { en: "A proposed acquisition" },
        classified_as: [AAT_LOTS, AAT_GIFT],
        members: [ref("6529NM-W-0050")],
      },
      {
        ext: {
          [NS]: {
            profile: {
              collection_entry: { status: "entered", entered_on: "19 October" },
            },
          },
        },
      }
    ),
    vote("6529NM-GOV-1400001", "gift_acceptance", "open", "6529NM-CA-2026-098"),
    // A proposal the Wave did not adopt.
    workPayload("6529NM-W-0051", "A declined work", null),
    entity("set", "6529NM-CA-2026-097", {
      label: { en: "A declined acquisition" },
      classified_as: [AAT_LOTS, AAT_GIFT],
      members: [ref("6529NM-W-0051")],
    }),
    vote(
      "6529NM-GOV-1400002",
      "gift_acceptance",
      "not_adopted",
      "6529NM-CA-2026-097"
    ),
    // A work whose own record (release 2's shape) states it was selected
    // through a program, mint pending.
    {
      ...workPayload("6529NM-W-0062", "A selected, unminted work", null),
      ext: {
        [NS]: {
          profile: {
            work_lifecycle_status: "selected_through_acquisition_program",
            mint_fact: { status: "pending" },
          },
        },
      },
    },
    // A gift the Museum did not accept, worded as the field map's negatives are.
    workPayload("6529NM-W-0052", "An unaccepted work", null),
    entity("set", "6529NM-CA-2026-095", {
      label: { en: "An unaccepted acquisition" },
      classified_as: [AAT_LOTS, AAT_GIFT],
      members: [ref("6529NM-W-0052")],
    }),
    payload(
      "PRV_DECISION",
      "gift_acceptance",
      "6529NM-2026-095-GAA-01",
      {
        decided_by: [
          { agent: ref("6529NM-I-0001"), role: "acquiring_institution" },
        ],
        outcome: "not_accepted",
      },
      { about: [{ ref: ref("6529NM-CA-2026-095"), role: "acquisition" }] }
    ),
    // The Museum's own decision declining it.
    payload(
      "PRV_DECISION",
      "gift_acceptance",
      "6529NM-2026-097-GAA-01",
      {
        decided_by: [
          { agent: ref("6529NM-I-0001"), role: "acquiring_institution" },
        ],
        outcome: "declined",
      },
      { about: [{ ref: ref("6529NM-CA-2026-097"), role: "acquisition" }] }
    ),
    // An open call: the vote funding it names the acquisition, one work has its own selection.
    {
      ...workPayload("6529NM-W-0060", "A selected work", null),
      ext: { [NS]: { chain_identity: { custody_account: CUSTODY } } },
    },
    {
      ...workPayload("6529NM-W-0061", "A submitted work", null),
      ext: { [NS]: { chain_identity: { custody_account: CUSTODY } } },
    },
    entity(
      "set",
      "6529NM-CA-2026-096",
      {
        label: { en: "An open call" },
        classified_as: [AAT_LOTS, AAT_PURCHASE],
        members: [ref("6529NM-W-0060"), ref("6529NM-W-0061")],
      },
      {
        ext: {
          [NS]: {
            acquisition_path: "open_call",
            profile: {
              collection_entry: {
                status: "not_entered",
                decided_on: "2026-07-09",
              },
            },
          },
        },
      }
    ),
    vote("6529NM-GOV-1400003", "approval", "adopted", "6529NM-CA-2026-096"),
    payload(
      "PRV_DECISION",
      "selection",
      "6529NM-AP-09-OUT-001",
      {
        decided_by: [
          { agent: "https://6529.io/waves/main-stage", role: "tdh_vote" },
        ],
        outcome: "selected",
      },
      { about: [{ ref: ref("6529NM-W-0060"), role: "primary" }] }
    ),
    // A correction of lot .001's records, as the beta.3 registry records one.
    payload(
      "PRV_DECISION",
      "correction",
      "6529NM.2026.001.FIELD-AMD-01",
      {
        decided_by: [{ agent: ref("6529NM-I-0001"), role: "registrar" }],
        outcome: "amended",
        text: { en: "The field now carries the hash of the file's bytes." },
      },
      {
        about: [
          { ref: ref("6529NM.2026.001"), role: "primary" },
          { ref: ref("6529NM.2026.001.01"), role: "corrects" },
        ],
      }
    ),
    // A signed-statement amendment: on beta.3 it keeps the kind
    // `correction` and names its Museum record type in ext.
    payload(
      "PRV_DECISION",
      "correction",
      "6529NM.2026.001.STMT-AMD-01",
      {
        decided_by: [{ agent: ref("6529NM-I-0001"), role: "registrar" }],
        outcome: "amended",
        text: { en: "The statement now binds the deed's final text." },
      },
      {
        about: [{ ref: ref("6529NM.2026.001"), role: "primary" }],
        ext: { [NS]: { record_type: "SIGNED_STATEMENT_AMENDMENT" } },
      }
    ),
    // The same act as a later registry publishes it: an approval that amends.
    payload(
      "PRV_DECISION",
      "approval",
      "6529NM.2026.001.TITLE-AMD-01",
      {
        decided_by: [{ agent: ref("6529NM-I-0001"), role: "registrar" }],
        outcome: "amended",
        text: { en: "The title binding now names the token's own title." },
      },
      { about: [{ ref: ref("6529NM.2026.001"), role: "primary" }] }
    ),
    // Works whose creation date (and, for one, title) carry their own
    // evidence notes, as the Museum's work records do (SCAFFOLD).
    {
      ...workPayload("6529NM-W-0901", "Dated work", null, { date: "1974" }),
      ext: {
        [NS]: {
          profile: {
            creation_date: {
              display: "1974",
              status: "established",
              evidence_refs: [
                {
                  label: "Token metadata",
                  notes: "The gallery's list dates the work 1974.",
                  uri: "https://arweave.net/token-metadata",
                },
                {
                  label: "The gallery's list",
                  uri: "https://example.org/list",
                },
                { label: "Object entry", uri: "ipfs://bafkreiobjectentry" },
                {
                  label: "Token metadata",
                  notes: "The gallery's list dates the work 1974.",
                  uri: "https://arweave.net/token-metadata",
                },
              ],
            },
            // The schema keeps `title` as plain text; its source is `title_basis`.
            title: "Dated work",
            title_basis: {
              evidence_refs: [
                {
                  evidence_class: "B",
                  label: "Token metadata",
                  notes: "The title is the token's name.",
                  observed_at: "2026-11-29T13:17:54Z",
                  uri: "https://arweave.net/token-metadata",
                },
                {
                  evidence_class: "B",
                  label: "The gallery's list",
                  uri: "https://example.org/list",
                },
              ],
            },
          },
        },
      },
    },
    // A title given as an object with evidence is read too.
    {
      ...workPayload("6529NM-W-0903", "Titled work", null),
      ext: {
        [NS]: {
          profile: {
            title: {
              display: "Titled work",
              evidence_refs: [
                { label: "Object entry", notes: "The artist titled it." },
              ],
            },
          },
        },
      },
    },
    {
      ...workPayload("6529NM-W-0902", "Undated work", null),
      ext: {
        [NS]: {
          profile: {
            creation_date: {
              display: "n.d.",
              status: "not_established",
              evidence_refs: [
                {
                  label: "Token metadata",
                  notes: "No date in the token metadata or the cited sources.",
                },
              ],
            },
          },
        },
      },
    },
    // Wave decisions a release titles through their on-chain label or
    // `ext.6529networkmuseum.title`, and ones whose labels are no title
    // (SCAFFOLD; labels in CHAIN_LABELS).
    scope("6529NM-GOV-1400005"),
    scope("6529NM-GOV-1400006", {
      title: "Preapproval of gifts of Grifters by XCOPY",
    }),
    scope("6529NM-GOV-1400007", {
      title:
        "Wave decision 1400007: Adopts the Museum Gifts Policy (6529NM-POL-004).",
    }),
    scope("6529NM-GOV-1400008"),
    // A gift the Network approved in advance: the preapproval names the
    // acquisition as its authority (SCAFFOLD).
    workPayload("6529NM-W-0904", "A preapproved work", null),
    entity("set", "6529NM-CA-2026-094", {
      label: { en: "A preapproved gift" },
      classified_as: [AAT_LOTS, AAT_GIFT],
      members: [ref("6529NM-W-0904")],
    }),
    payload(
      "PRV_DECISION",
      "governance",
      "6529NM-GOV-1400009",
      {
        decided_by: [
          {
            agent: "https://6529.io/waves/5f207393-5418-4a75-8738-e40edb44a94d",
            role: "tdh_vote",
          },
        ],
        outcome: "adopted",
      },
      {
        about: [
          {
            ref: "https://6529.io/waves/5f207393-5418-4a75-8738-e40edb44a94d?drop=preapproval",
            role: "primary",
          },
          { ref: ref("6529NM-CA-2026-094"), role: "authority" },
        ],
      }
    ),
    // A Wave decision that names nothing with a title (SCAFFOLD).
    payload(
      "PRV_DECISION",
      "governance",
      "6529NM-GOV-1400004",
      {
        decided_by: [
          {
            agent: "https://6529.io/waves/5f207393-5418-4a75-8738-e40edb44a94d",
            role: "tdh_vote",
          },
        ],
        outcome: "adopted",
        text: { en: "The Network brought Autoglyphs within the scope." },
      },
      {
        about: [
          {
            ref: "https://6529.io/waves/5f207393-5418-4a75-8738-e40edb44a94d?drop=scope",
            role: "primary",
          },
        ],
      }
    ),
    // The accession of lot .001, shaped like the example's accession of .006.
    // Re-versioned later, like the real one: the registry's effective time
    // is the newest version's; the Museum record keeps the accession's date.
    edited("6529NM-ACC-2026-006", (source) => ({
      ...source,
      subject: { ns: NS, local_id: "6529NM-ACC-2026-001" },
      effective_at: "2026-11-29T21:25:57Z",
      ext: {
        [NS]: {
          ...(((source["ext"] as Payload | undefined)?.[NS] as
            | Payload
            | undefined) ?? {}),
          effective_at: "2026-08-02T06:30:00Z",
          events: [
            { event_type: "accession", occurred_at: "2026-08-02T06:30:00Z" },
          ],
        },
      },
      about: [
        { ref: ref("6529NM.2026.001"), role: "primary" },
        { ref: ref("6529NM.2026.001.01"), role: "object" },
      ],
    })),
    // The receipt the deed's binding BIND.001 names, shaped like .007's.
    edited("6529NM.2026.007.RECEIPT.01", (source) => ({
      ...source,
      subject: { ns: NS, local_id: "6529NM.2026.001.RECEIPT.01" },
      effective_at: "2026-08-01T22:50:00Z",
      about: [{ ref: ref("6529NM.2026.001.01"), role: "primary" }],
      body: { ...(source["body"] as Payload), when: "2026-08-01T22:50:00Z" },
    })),
    // The policy text the policy adoption adopts.
    payload(
      "PRV_DOCUMENT",
      "policy_text",
      "6529NM-DOC-0187",
      {
        title: {
          en: "Museum Gifts, Acquisition Programs, and Funding Assets Policy",
        },
      },
      {
        ext: {
          [NS]: {
            path: "policies/gifts-acquisition-programs-and-funding-assets.md",
          },
        },
      }
    ),
    ...tallyScaffold(),
    ...storyScaffold(),
  ];
}

/**
 * Texts filed under About (SCAFFOLD): the founding note, which supersedes
 * release 2's policy text, a statement, a standard that names no class, an
 * adopted standard and a report.
 */
function aboutScaffold(): Payload[] {
  return [
    aboutText(
      "6529NM-DOC-0303",
      "Founding and Operating Principles",
      "policies/founding-and-operating-principles.md",
      "founding_note"
    ),
    payload(
      "PRV_DOCUMENT",
      "policy_text",
      "6529NM-DOC-0029",
      { title: { en: "Founding and Operating Principles" } },
      {
        status: "superseded",
        superseded_by: ref("6529NM-DOC-0303", "PRV_DOCUMENT"),
        ext: {
          [NS]: { path: "policies/founding-and-operating-principles.md" },
        },
      }
    ),
    aboutText(
      "6529NM-DOC-0296",
      "The Open Museum",
      "docs/open-museum.md",
      "institutional_statement"
    ),
    aboutText(
      "6529NM-DOC-0284",
      "BagIt",
      "docs/data-architecture/bagit.md",
      null
    ),
    aboutText(
      "6529NM-DOC-0901",
      "CIDOC CRM",
      "docs/data-architecture/cidoc-crm.md",
      "adopted_standard"
    ),
    aboutText(
      "6529NM-DOC-0902",
      "A gift in the Museum's records",
      "docs/data-architecture/gift-report.md",
      "report"
    ),
  ];
}

/**
 * Stories of how works came to the Museum (SCAFFOLD): one filed as a text
 * about lot .001, one as a report its path places with lot .006, and one
 * that names no subject and so has a page of its own.
 */
function storyScaffold(): Payload[] {
  const story = (
    localId: string,
    kind: string,
    path: string,
    extra: Payload = {}
  ) =>
    payload(
      "PRV_DOCUMENT",
      kind,
      localId,
      { title: { en: `Story ${localId}` } },
      { ...extra, ext: { [NS]: { path } } }
    );
  return [
    story(
      "6529NM-DOC-0951",
      "essay",
      "records/accessions/6529NM.2026.001/public/gift-and-acquisition.md",
      { about: [{ ref: ref("6529NM.2026.001"), role: "primary" }] }
    ),
    story(
      "6529NM-DOC-0952",
      "report",
      "records/accessions/6529NM.2026.006/public/community-funded-acquisition.md"
    ),
    story(
      "6529NM-DOC-0953",
      "essay",
      "records/accessions/6529NM.2026.004/public/acquisition-narrative.md"
    ),
  ];
}

/** A vote tally of the 6 December 2026 read-back, changed for a case. */
function tallyPayload(
  localId: string,
  change: (source: Payload) => Payload = (source) => source
): Payload {
  const found = (tallies as Payload[]).find(
    (item) => (item["subject"] as Payload)["local_id"] === localId
  );
  if (found === undefined) throw new Error(localId);
  return change(structuredClone(found));
}

function resultOf(source: Payload): Payload {
  return (source["body"] as Payload)["result"] as Payload;
}

/**
 * Vote tallies: three read from the Wave, an older read of MAX PAIN's vote,
 * a malformed tally and a withdrawn one (SCAFFOLD for the last three).
 */
function tallyScaffold(): Payload[] {
  const maxPain = "6529NM-GOV-1336667.TALLY-01";
  const copy = (localId: string, decision: string, source: Payload) => ({
    ...source,
    subject: { ns: NS, local_id: localId },
    about: [{ ref: ref(decision, "PRV_DECISION"), role: "primary" }],
  });
  return [
    tallyPayload(maxPain),
    tallyPayload("6529NM-AP-01-OUT-001.TALLY-01"),
    // Named only by its local ID.
    tallyPayload("6529NM-GOV-1052714.TALLY-01", (source) => ({
      ...source,
      about: [],
    })),
    // An earlier read, listed after the later one.
    tallyPayload(maxPain, (source) => {
      const body = source["body"] as Payload;
      body["observed_from"] = "2026-12-01T09:00:00Z";
      body["observed_to"] = "2026-12-01T09:00:05Z";
      resultOf(source)["voter_count"] = 24;
      return copy("6529NM-GOV-1336667.TALLY-02", "6529NM-GOV-1336667", source);
    }),
    // `for` is not the sum of the votes.
    tallyPayload(maxPain, (source) => {
      resultOf(source)["for"] = 1;
      return copy("6529NM-GOV-1400003.TALLY-01", "6529NM-GOV-1400003", source);
    }),
    tallyPayload(maxPain, (source) => ({
      ...copy("6529NM-GOV-1400005.TALLY-01", "6529NM-GOV-1400005", source),
      status: "withdrawn",
    })),
    // The undecided vote the local-ID tally counts.
    payload(
      "PRV_DECISION",
      "governance",
      "6529NM-GOV-1052714",
      {
        decided_by: [
          {
            agent: "https://6529.io/waves/5f207393-5418-4a75-8738-e40edb44a94d",
            role: "tdh_vote",
          },
        ],
        outcome: "open",
        text: { en: "A proposal the Wave has not decided." },
      },
      {
        about: [
          {
            ref: "https://6529.io/waves/5f207393-5418-4a75-8738-e40edb44a94d?drop=d91dc46f-68f3-4879-bb78-bf369ae52046",
            role: "primary",
          },
        ],
      }
    ),
  ];
}

/** The examples, with the fields the field map abridges filled in for the artist and the About text. */
function examplePayloads(): Payload[] {
  return (examples as Payload[]).map((source) => {
    const localId = (source["subject"] as Payload)["local_id"];
    if (localId === "6529NM-GOV-1336667") {
      // The decision's version that cites its vote tally.
      const body = source["body"] as Payload;
      return {
        ...source,
        body: { ...body, vote: { for: 97_358_432, against: 0 } },
        evidence: [
          ...(source["evidence"] as Payload[]),
          {
            class: "B",
            label: "Wave votes, voter by voter, read 6 December 2026",
            ref: ref("6529NM-GOV-1336667.TALLY-01", "PRV_OBSERVATION"),
            supports: "vote_tally",
          },
        ],
      };
    }
    if (localId === "6529NM-DOC-0282") {
      const ext = {
        path: "docs/curatorial-publication-standard.md",
        document_class: "museum_standard",
      };
      return { ...source, ext: { [NS]: ext } };
    }
    if (localId !== "6529NM-ART-0017") return source;
    return {
      ...source,
      ext: {
        [NS]: {
          merged_agent_records: ["6529NM-AGT-0018"],
          profile: {
            practice: {
              evidence_refs: [
                HOLDING,
                {
                  evidence_class: "B",
                  label: "Research profile",
                  uri: "https://example.org/profile",
                },
                { ...HOLDING, uri: "http://example.org/insecure" },
              ],
            },
          },
        },
      },
    };
  });
}

const TEXTS: Record<string, string> = {
  "6529NM-DEED-2026-11-29-01": deed.message_utf8,
  "6529NM.2026.006.STMT-01":
    "6529 Network Museum - Statement of Gift\n\nThe donor's statement.",
  "6529NM.2026.006.STMT-02":
    "6529 Network Museum - Statement of Purchasing Agent\n\nThe agent's statement.",
  "6529NM-DOC-0187":
    "# Museum Gifts, Acquisition Programs, and Funding Assets Policy\n\nPolicy text.",
  "6529NM-DOC-0282": "# Writing the 6529 Network Museum\n\nStandard text.",
  "6529NM-DOC-0004": "# Writing the 6529 Network Museum\n\nStandard text.",
  "6529NM-DOC-0002":
    "# Contributing to the 6529 Network Museum\n\nWithdrawn text.",
  "6529NM-DOC-0303": "# Founding and Operating Principles\n\nPrinciples.",
  "6529NM-DOC-0029": "# Founding and Operating Principles\n\nPrinciples.",
  "6529NM-DOC-0296": "# The Open Museum\n\nStatement text.",
  "6529NM-DOC-0284": "# BagIt\n\nStandard text.",
  "6529NM-DOC-0901": "# CIDOC CRM\n\nAdopted standard text.",
  "6529NM-DOC-0902": "# A gift in the Museum's records\n\nReport text.",
  "6529NM-DOC-0951": "# A story of lot .001\n\nHow the works came.",
  "6529NM-DOC-0952": "# A story of lot .006\n\nHow the work came.",
  "6529NM-DOC-0953": "# A story of lot .004\n\nHow the work came.",
};

let catalogue: Catalogue;

/** The catalogue the examples and the scaffold give, with `extra` records added. */
async function catalogueOf(extra: readonly Payload[] = []): Promise<Catalogue> {
  const base = await buildOnchainMuseum(
    fixtureRegistrySnapshot(profileFixture),
    storeFetcher(fixtureStore()),
    0,
    "fixture"
  );
  const template = base.records[0];
  if (template === undefined) throw new Error("empty fixture");
  const more = [...aboutScaffold(), ...extra];
  const records = [...examplePayloads(), ...scaffold(), ...more].map(
    (item): OnchainMuseumRecord => {
      const profile = readProfileCore(item);
      if (profile === null) throw new Error(JSON.stringify(item["subject"]));
      const text = TEXTS[profile.localId];
      const label = CHAIN_LABELS[profile.localId] ?? profile.localId;
      return {
        ...template,
        version: { ...template.version, label },
        subjectId: profileSubjectId(NS, profile.recordType, profile.localId),
        recordType: profile.recordType,
        state: "verified",
        content: { kind: "json", payload: item },
        profile,
        text:
          text === undefined
            ? null
            : {
                state: "verified",
                cidText: null,
                sha256: null,
                byteSize: null,
                mediaType: "text/plain",
                servedBy: null,
                text,
              },
        label,
      };
    }
  );
  return buildCatalogue(
    buildOnchainMuseumView(
      {
        ...base,
        records,
        media: {
          ...base.media,
          images: {
            ...base.media.images,
            "6529NM-W-0024": {
              key: "6529NM-W-0024",
              mediaEntityId: "6529NM-MED-0903",
              altText: "Black-and-white photograph.",
              derivatives: [
                {
                  width: 1280,
                  height: 1920,
                  cid: IMAGE.cid,
                  sha256: IMAGE.sha256,
                  byteSize: IMAGE.bytes,
                },
              ],
              rightsStatus: null,
              rightsTerms: [],
              displayStatus: "approved_for_contextual_museum_display",
              manifestPath:
                "records/accessions/6529NM.2026.003/public/presentation-manifest.json",
              animation: null,
              liveViewInstructions: null,
            },
          },
        },
      },
      { labeler, compare: (left, right) => left.localeCompare(right, "en-US") }
    )
  );
}

beforeAll(async () => {
  catalogue = await catalogueOf();
});

function subjectOf(localId: string, recordType = "PRV_ENTITY") {
  return profileSubjectId(NS, recordType, localId);
}

function acquisition(localId: string, from: Catalogue = catalogue) {
  const found = from.acquisitions.find(
    (item) => item.proof.subjectId === subjectOf(localId)
  );
  if (found === undefined) throw new Error(localId);
  return found;
}

function work(localId: string, from: Catalogue = catalogue) {
  const found = from.works.find(
    (item) => item.proof.subjectId === subjectOf(localId)
  );
  if (found === undefined) throw new Error(localId);
  return found;
}

function decision(id: string, from: Catalogue = catalogue) {
  const found = from.decisionById(id);
  if (found === null) throw new Error(id);
  return found;
}

describe("release 3", () => {
  it("never lists a superseded or withdrawn subject, and sends its address to its successor", () => {
    const listed = new Set([
      ...catalogue.artists.map((item) => item.proof.subjectId),
      ...catalogue.acquisitions.map((item) => item.proof.subjectId),
      ...catalogue.essays.map((item) => item.proof.subjectId),
      ...catalogue.policies.map((item) => item.proof.subjectId),
      ...catalogue.aboutTexts.map((item) => item.proof.subjectId),
    ]);
    for (const [localId, recordType] of [
      ["6529NM-AGT-0018", "PRV_ENTITY"],
      ["6529NM-ACC-ENT-0001", "PRV_ENTITY"],
      ["6529NM-DOC-0004", "PRV_DOCUMENT"],
      ["6529NM-DOC-0002", "PRV_DOCUMENT"],
      ["6529NM-DOC-0029", "PRV_DOCUMENT"],
    ] as const) {
      expect(listed.has(subjectOf(localId, recordType))).toBe(false);
    }
    const seymour = catalogue.artists.find(
      (item) => item.name === "David Seymour"
    );
    expect(seymour?.proof.subjectId).toBe(subjectOf("6529NM-ART-0017"));
    expect(work("6529NM-W-0024").artists).toEqual([
      { label: "David Seymour", href: seymour?.href },
    ]);
    expect(catalogue.hrefForSubject(subjectOf("6529NM-AGT-0018"))).toBe(
      seymour?.href
    );
    expect(catalogue.hrefForSubject(subjectOf("6529NM-ACC-ENT-0001"))).toBe(
      acquisition("6529NM-CA-2026-001").href
    );
    const standard = catalogue.aboutTexts.find(
      (item) =>
        item.proof.subjectId === subjectOf("6529NM-DOC-0282", "PRV_DOCUMENT")
    );
    expect(standard).toBeDefined();
    expect(
      catalogue.hrefForSubject(subjectOf("6529NM-DOC-0004", "PRV_DOCUMENT"))
    ).toBe(standard?.href);
    expect(
      catalogue.hrefForSubject(subjectOf("6529NM-DOC-0029", "PRV_DOCUMENT"))
    ).toBe("/museum/network/about/founding-and-operating-principles");
  });

  it("tells each acquisition's story in a section of its page, wherever the text is filed", () => {
    const story = (localId: string) => subjectOf(localId, "PRV_DOCUMENT");
    const storiesOf = (localId: string) =>
      acquisition(localId).stories.map((text) => text.proof.subjectId);
    const seven = acquisition("6529NM-CA-2026-001");
    const squiggle = acquisition("6529NM-CA-2026-099");
    // Filed as a text about the lot, and as a report its path places.
    expect(storiesOf("6529NM-CA-2026-001")).toEqual([story("6529NM-DOC-0951")]);
    expect(storiesOf("6529NM-CA-2026-099")).toEqual([story("6529NM-DOC-0952")]);
    // Told in that section only: neither a text nor a record line too.
    const told = new Set([story("6529NM-DOC-0951"), story("6529NM-DOC-0952")]);
    for (const item of catalogue.acquisitions) {
      for (const text of item.texts)
        expect(told.has(text.proof.subjectId)).toBe(false);
      for (const line of item.records)
        expect(told.has(line.proof.subjectId)).toBe(false);
    }
    // A link to a story lands on the section.
    expect(catalogue.hrefForSubject(story("6529NM-DOC-0951"))).toBe(
      `${seven.href}#how-it-came`
    );
    expect(
      catalogue.hrefForPath(
        "records/accessions/6529NM.2026.006/public/community-funded-acquisition.md"
      )
    ).toBe(`${squiggle.href}#how-it-came`);
    // A story with a page of its own keeps it; its acquisition tells it too.
    const own = catalogue.essays.find(
      (item) => item.proof.subjectId === story("6529NM-DOC-0953")
    );
    expect(own?.href).toBe("/museum/network/essays/acquisition-narrative");
    expect(catalogue.hrefForSubject(story("6529NM-DOC-0953"))).toBe(own?.href);
    expect(storiesOf("6529NM-CA-2026-006")).toEqual([story("6529NM-DOC-0953")]);
  });

  it("files the texts on how the Museum works under About, not under Essays", () => {
    expect(
      catalogue.aboutTexts
        .map((item) => `${item.href} ${item.documentClass}`)
        .sort()
    ).toEqual([
      "/museum/network/about/bagit museumStandard",
      "/museum/network/about/cidoc-crm adoptedStandard",
      "/museum/network/about/curatorial-publication-standard museumStandard",
      "/museum/network/about/founding-and-operating-principles foundingNote",
      "/museum/network/about/gift-report report",
      "/museum/network/about/open-museum institutionalStatement",
    ]);
    const essays = new Set(
      catalogue.essays.map((item) => item.proof.subjectId)
    );
    for (const item of catalogue.aboutTexts) {
      expect(essays.has(item.proof.subjectId)).toBe(false);
      expect(catalogue.aboutTextBySlug(item.slug)).toBe(item);
      expect(catalogue.hrefForSubject(item.proof.subjectId)).toBe(item.href);
      expect(catalogue.hrefForPath(item.text.path ?? "")).toBe(item.href);
    }
    expect(
      catalogue.hrefForPath("policies/founding-and-operating-principles.md")
    ).toBe("/museum/network/about/founding-and-operating-principles");
    expect(catalogue.hrefForPath("docs/data-architecture/bagit.md")).toBe(
      "/museum/network/about/bagit"
    );
  });

  it("makes each curated acquisition the acquisition, with its accession number; the lot joins it", () => {
    expect(catalogue.acquisitions).toHaveLength(8);
    expect(acquisition("6529NM-CA-2026-006").accessionNumber).toBe(
      "6529NM.2026.004"
    );
    expect(acquisition("6529NM-CA-2026-099").accessionNumber).toBe(
      "6529NM.2026.006"
    );
    const lotSubjects = [
      subjectOf("6529NM.2026.001"),
      subjectOf("6529NM.2026.006"),
    ];
    for (const item of catalogue.acquisitions)
      expect(lotSubjects).not.toContain(item.proof.subjectId);
  });

  it("recognizes a series by its term, whatever the kind", () => {
    expect(catalogue.series.map((item) => item.title).sort()).toEqual([
      "Amazônia",
      "Magnum Photos 75",
    ]);
    expect(
      catalogue.seriesBySlug("amazonia")?.works.map((item) => item.title)
    ).toEqual(["Amazônia, Yanomami"]);
  });

  it("reads the path from ext, else from the gift or purchase term", () => {
    expect(acquisition("6529NM-CA-2026-006").path).toBe("communityPurchase");
    expect(acquisition("6529NM-CA-2026-099").path).toBe("memeCardFunding");
    expect(acquisition("6529NM-CA-2026-001").path).toBe("gift");
  });

  it("keeps the Network's vote and the Museum's decisions apart", () => {
    const vote = decision("1336667");
    expect(vote).toMatchObject({
      type: "approval",
      decidedBy: "network",
      outcome: "adopted",
      voters: 25,
      date: "2026-08-27T18:30:18.491Z",
      wave: {
        label: "1336667",
        href: "https://6529.io/waves/5f207393-5418-4a75-8738-e40edb44a94d?drop=87e1fc3a-deef-4d1d-bf36-b2a44507f17b",
      },
    });
    expect(vote.acquisitions.map((item) => item.href)).toEqual([
      acquisition("6529NM-CA-2026-006").href,
    ]);
    expect(decision("6529nm-2026-006-aqa-01")).toMatchObject({
      type: "approval",
      decidedBy: "museum",
      outcome: null,
      voters: null,
    });
    expect(decision("6529nm-acc-2026-006")).toMatchObject({
      type: "accession",
      decidedBy: "museum",
      outcome: null,
    });
    // An accession re-versioned later is dated by its accession event.
    expect(decision("6529nm-acc-2026-001").date).toBe("2026-08-02T06:30:00Z");
    // A Museum decision that declined takes a word and names no act; one
    // that acted takes no word.
    expect(decision("6529nm-2026-097-gaa-01")).toMatchObject({
      type: "giftAcceptance",
      decidedBy: "museum",
      outcome: "notAdopted",
      museumActed: false,
    });
    expect(decision("6529nm-2026-006-aqa-01").museumActed).toBe(true);
    // "not_accepted" is a refusal everywhere: no acceptance step, no status.
    expect(decision("6529nm-2026-095-gaa-01")).toMatchObject({
      outcome: "notAdopted",
      museumActed: false,
    });
    const unaccepted = acquisition("6529NM-CA-2026-095");
    expect(unaccepted.status).toBeNull();
    expect(unaccepted.steps.map((step) => step.step)).not.toContain("accepted");
    expect(work("6529NM-W-0052").status).toBeNull();
    expect(decision("6529nm-ap-01-out-001")).toMatchObject({
      type: "selection",
      decidedBy: "network",
      outcome: null,
    });
    expect(decision("1276093")).toMatchObject({
      type: "giftAcceptance",
      decidedBy: "network",
      outcome: "adopted",
      date: "2026-08-08T10:15:02Z",
    });
    const hrefs = catalogue.decisions.map((item) => item.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });

  it("counts a gift a preapproval names as authority as approved in advance, and keeps the link", () => {
    const preapproved = acquisition("6529NM-CA-2026-094");
    const preapproval = decision("1400009");
    expect(preapproved.decisions.map((item) => item.href)).toEqual([
      preapproval.href,
    ]);
    expect(preapproved.networkApproval).toBe("advance");
    expect(work("6529NM-W-0904").pathFact?.networkDecision).toBe(
      "advanceApproval"
    );
    expect(preapproval.acquisitions.map((item) => item.href)).toEqual([
      preapproved.href,
    ]);
    // A vote on the acquisition itself is no authority.
    expect(acquisition("6529NM-CA-2026-006").networkApproval).toBe("voted");
  });

  it("gives the Meme Card and open-call acquisitions the approval their works' lines name", () => {
    // Its works' lines name only the Museum's decisions.
    expect(acquisition("6529NM-CA-2026-099").networkApproval).toBeNull();
    // The adopted vote funding the open call names the acquisition.
    expect(acquisition("6529NM-CA-2026-096").networkApproval).toBe("voted");
  });

  it("lists only adopted policies, each linked to the decision that adopts it", () => {
    expect(catalogue.policies.map((item) => item.title)).toEqual([
      "Museum Gifts, Acquisition Programs, and Funding Assets Policy",
    ]);
    expect(catalogue.policies[0]?.adoptedBy?.href).toBe(
      "/museum/network/decisions/1282091"
    );
    expect(decision("1282091").policies.map((item) => item.href)).toEqual([
      catalogue.policies[0]?.href,
    ]);
    expect(decision("1282091").type).toBe("policyAdoption");
  });

  it("computes In the Collection, Coming and Proposed from the decisions", () => {
    expect(work("6529NM-W-0037").status).toBe("inCollection");
    expect(acquisition("6529NM-CA-2026-099").status).toBe("inCollection");
    expect(work("6529NM-W-0001").status).toBe("inCollection");
    expect(work("6529NM-W-0036").status).toBe("coming");
    expect(acquisition("6529NM-CA-2026-006").status).toBe("coming");
    expect(work("6529NM-W-0050").status).toBe("proposed");
    expect(acquisition("6529NM-CA-2026-098").status).toBe("proposed");
    // An open or declined vote is no step; a declined one gives no status.
    expect(acquisition("6529NM-CA-2026-098").steps).toEqual([]);
    expect(work("6529NM-W-0051").status).toBeNull();
    expect(acquisition("6529NM-CA-2026-097").status).toBeNull();
    expect(acquisition("6529NM-CA-2026-097").steps).toEqual([]);
    expect(decision("1400002").outcome).toBe("notAdopted");
  });

  it("reads a correction as the Museum's act, with its own text and outcome", () => {
    // "amended" is the correction's act, as "accessioned" is an accession's:
    // it takes no outcome word.
    expect(decision("6529nm-2026-001-field-amd-01")).toMatchObject({
      type: "correction",
      decidedBy: "museum",
      outcome: null,
      museumActed: true,
      titled: true,
      statement: "The field now carries the hash of the file's bytes.",
    });
    // A correction is no step on the acquisition's path.
    expect(
      acquisition("6529NM-CA-2026-001").steps.map((step) => step.step)
    ).toEqual(["received", "accessioned", "title"]);
  });

  it("reads an amending correction, or an approval that amends, as an amendment", () => {
    expect(decision("6529nm-2026-001-stmt-amd-01")).toMatchObject({
      type: "amendment",
      decidedBy: "museum",
      outcome: null,
      museumActed: true,
    });
    expect(decision("6529nm-2026-001-title-amd-01")).toMatchObject({
      type: "amendment",
      outcome: null,
    });
    // A field correction stays a correction.
    expect(decision("6529nm-2026-001-field-amd-01").type).toBe("correction");
  });

  it("marks a decision that nothing titles, keeping its identifier out of the title", () => {
    expect(decision("1400004")).toMatchObject({
      type: "governance",
      titled: false,
      statement: "The Network brought Autoglyphs within the scope.",
    });
    expect(decision("1336667").titled).toBe(true);
  });

  it("titles a decision by its on-chain label, else its ext title, never a generic label", () => {
    // The label is the title: shown as is, with no kind in front.
    expect(decision("1400005")).toMatchObject({
      title: "Preapproval of gifts of Autoglyphs",
      titled: true,
      ownTitle: true,
    });
    expect(decisionName(decision("1400005"))).toBe(
      "Preapproval of gifts of Autoglyphs"
    );
    // A generic label gives way to the payload's ext title.
    expect(decision("1400006")).toMatchObject({
      title: "Preapproval of gifts of Grifters by XCOPY",
      ownTitle: true,
    });
    // A generic label and an ext title that only repeats it name nothing; an
    // unreadable label (invalid UTF-8) is no title either.
    for (const id of ["1400007", "1400008"]) {
      expect(decision(id)).toMatchObject({ titled: false, ownTitle: false });
      expect(decisionName(decision(id))).toBe("Decision of 29 November 2026");
    }
    // A decision's own title wins over its acquisition's.
    expect(decision("1400003")).toMatchObject({
      title: "Funding for the open call",
      ownTitle: true,
    });
    // Local IDs, lot numbers and program codes as labels are no titles.
    expect(decision("6529nm-ap-09-out-001").ownTitle).toBe(false);
    expect(decision("6529nm-2026-001-field-amd-01").ownTitle).toBe(false);
    expect(decision("1336667").ownTitle).toBe(false);
  });

  it("carries a work record's own account of its date and title, with the sources it cites", () => {
    const dated = work("6529NM-W-0901");
    expect(dated.title).toBe("Dated work");
    expect(dated.date).toBe("1974");
    expect(dated.dateNote).toEqual({
      text: "The gallery's list dates the work 1974.",
      sources: [
        { label: "Token metadata", href: "https://arweave.net/token-metadata" },
        { label: "The gallery's list", href: "https://example.org/list" },
        // Linked only over https.
        { label: "Object entry", href: null },
      ],
    });
    // From `title_basis`, the title's own source; the title stays plain text.
    expect(dated.titleNote).toEqual({
      text: "The title is the token's name.",
      sources: [
        { label: "Token metadata", href: "https://arweave.net/token-metadata" },
        { label: "The gallery's list", href: "https://example.org/list" },
      ],
    });
    expect(work("6529NM-W-0903")).toMatchObject({
      title: "Titled work",
      titleNote: {
        text: "The artist titled it.",
        sources: [{ label: "Object entry", href: null }],
      },
    });
    // No date shown, no note on it; a title given as a plain name has none.
    const undated = work("6529NM-W-0902");
    expect(undated.date).toBeNull();
    expect(undated.dateNote).toBeNull();
    expect(undated.titleNote).toBeNull();
    expect(work("6529NM-W-0001").dateNote).toBeNull();
  });

  it("names a selection, and its step, for the work it selected", () => {
    const selected = decision("6529nm-ap-09-out-001");
    expect(selected.title).toBe("A selected work");
    expect(selected.works).toEqual([
      { label: "A selected work", href: work("6529NM-W-0060").href },
    ]);
    const step = acquisition("6529NM-CA-2026-096").steps.find(
      (item) => item.step === "authorized"
    );
    expect(step?.work).toEqual({
      label: "A selected work",
      href: work("6529NM-W-0060").href,
    });
    expect(decision("1336667").works).toEqual([]);
  });

  it("makes an open-call work Coming only through its own selection", () => {
    expect(work("6529NM-W-0060").status).toBe("coming");
    expect(work("6529NM-W-0061").status).toBeNull();
    expect(acquisition("6529NM-CA-2026-096").status).toBe("coming");
    expect(
      acquisition("6529NM-CA-2026-096")
        .steps.map((step) => step.step)
        .sort()
    ).toEqual(["authorized", "voted"]);
  });

  it("links a work to the Network's vote with its voters", () => {
    expect(work("6529NM-W-0036").decision?.href).toBe(
      "/museum/network/decisions/1336667"
    );
    expect(work("6529NM-W-0036").pathFact).toEqual({
      path: "communityPurchase",
      networkDecision: "voteAdopted",
      voters: 25,
      contributors: null,
    });
  });

  it("names a gift vote by its outcome, and only Gift with no Network decision", () => {
    const open = work("6529NM-W-0050").pathFact!;
    expect(open).toEqual({
      path: "gift",
      networkDecision: "voteOpen",
      voters: null,
      contributors: null,
    });
    expect(pathLineText(open)).toBe(
      "Offered as a gift and put to a 6529 Network vote"
    );
    const declined = work("6529NM-W-0051").pathFact!;
    expect(declined).toEqual({
      path: "gift",
      networkDecision: "voteNotAdopted",
      voters: null,
      contributors: null,
    });
    expect(pathLineText(declined)).toBe(
      "Offered as a gift; the 6529 Network did not adopt it"
    );
    // Lot .001 here has only the Museum's decisions.
    expect(work("6529NM-W-0001").pathFact).toEqual({
      path: "gift",
      networkDecision: null,
      voters: null,
      contributors: null,
    });
    expect(pathLineText(work("6529NM-W-0001").pathFact!)).toBe("Gift");
    // So none of the three counts as voted on or approved in advance.
    for (const id of [
      "6529NM-CA-2026-098",
      "6529NM-CA-2026-097",
      "6529NM-CA-2026-001",
    ]) {
      expect({ id, approval: acquisition(id).networkApproval }).toEqual({
        id,
        approval: null,
      });
    }
  });

  it("dates and sources the steps the records establish", () => {
    const squiggle = acquisition("6529NM-CA-2026-099").steps;
    expect(squiggle.map((step) => step.step)).toEqual([
      "minted",
      "paid",
      "accepted",
      "accessioned",
    ]);
    expect(squiggle.find((step) => step.step === "paid")).toMatchObject({
      date: "2026-10-19T15:03:59Z",
      transactionHash:
        "0x8895c9e85bd2e38f1527d95ddd384a5734ac925631a0a66750909c0159ebb59e",
    });
    expect(
      squiggle.find((step) => step.step === "accepted")?.evidence?.href
    ).toBe("/museum/network/decisions/6529nm-2026-006-aqa-01");
    const reas = acquisition("6529NM-CA-2026-001").steps;
    expect(reas.map((step) => step.step)).toEqual([
      "received",
      "accessioned",
      "title",
    ]);
    expect(reas.find((step) => step.step === "title")?.date).toBe(
      "2026-11-29T14:01:59Z"
    );
    expect(
      acquisition("6529NM-CA-2026-006").steps.map((step) => step.step)
    ).toEqual(["voted"]);
  });

  it("dates each acquisition once: the day its works were received, or the decision's day", () => {
    // From the records: an entry day, and a decision day for a lot not held.
    expect(acquisition("6529NM-CA-2026-099").entry).toEqual({
      kind: "entered",
      date: "2026-10-19",
    });
    expect(acquisition("6529NM-CA-2026-096").entry).toEqual({
      kind: "decided",
      date: "2026-07-09",
    });
    // Until the records carry it: the receipt of a lot received, then
    // accessioned, and the vote of a lot coming.
    expect(
      acquisition("6529NM-CA-2026-001").steps.map((step) => step.step)
    ).toEqual(["received", "accessioned", "title"]);
    expect(acquisition("6529NM-CA-2026-001").entry).toEqual({
      kind: "entered",
      date: "2026-08-01",
    });
    expect(acquisition("6529NM-CA-2026-006").entry).toEqual({
      kind: "decided",
      date: "2026-08-27",
    });
    // A malformed entry is ignored, and an open vote decides nothing yet.
    expect(acquisition("6529NM-CA-2026-098").entry).toBeNull();
  });

  it("totals the card proceeds and the price exactly, in wei", () => {
    expect(acquisition("6529NM-CA-2026-099").funding).toEqual({
      contributors: null,
      totalWei: "2513665000000000000",
      priceWei: "3010000000000000000",
      funders: [],
      fundedWei: "2513665000000000000",
      memeCard: null,
    });
    expect(acquisition("6529NM-CA-2026-001").funding).toBeNull();
  });

  it("reads the deed of gift as a signed statement on its acquisitions", () => {
    const statements = acquisition("6529NM-CA-2026-001").statements;
    expect(statements).toHaveLength(1);
    expect(statements[0]).toMatchObject({
      title:
        "Deed of Gift, punk6529 for himself and 6529 Holdings LLC and its subsidiaries, 29 November 2026",
      instrument: "deed_of_gift",
      signer: DONOR,
      signerNames: [],
      scheme: "eip191",
      message: deed.message_utf8,
      lots: [
        "6529NM.2026.001",
        "6529NM.2026.002",
        "6529NM.2026.003",
        "6529NM.2026.005",
        "6529NM.2026.007",
      ],
      publishedAt: [
        {
          label: expect.any(String),
          href: "https://etherscan.io/verifySig/343925",
        },
      ],
    });
    expect(catalogue.statements).toHaveLength(1);
  });

  it("reads public collection holdings from the artist record", () => {
    const seymour = catalogue.artists.find(
      (item) => item.name === "David Seymour"
    );
    expect(seymour?.publicCollections).toEqual([
      {
        institution: "Example Museum of Photography, Paris",
        work: "Children of Europe",
        href: HOLDING.uri,
      },
    ]);
  });

  it("gives every page a unique, non-empty address, and every link a page", () => {
    const kinds = [
      catalogue.works,
      catalogue.artists,
      catalogue.acquisitions,
      catalogue.series,
      catalogue.decisions,
      catalogue.policies,
      catalogue.essays,
      catalogue.aboutTexts,
    ];
    const pages = new Set<string>([
      "/museum/network/collection",
      "/museum/network/acquisitions",
    ]);
    for (const items of kinds) {
      const hrefs = items.map((item) => item.href);
      expect(new Set(hrefs).size).toBe(hrefs.length);
      for (const href of hrefs) {
        expect(href).toMatch(/^\/museum\/network\/[a-z-]+\/[^/]+$/u);
        pages.add(href);
      }
    }
    const internal: string[] = [];
    const collect = (value: unknown, key = ""): void => {
      if (typeof value === "string") {
        if (key === "href" && value.startsWith("/museum/network"))
          internal.push(value);
      } else if (Array.isArray(value))
        value.forEach((item) => collect(item, key));
      else if (value !== null && typeof value === "object") {
        for (const [name, item] of Object.entries(value))
          if (name !== "subject" && name !== "proof") collect(item, name);
      }
    };
    collect({
      works: catalogue.works,
      artists: catalogue.artists,
      acquisitions: catalogue.acquisitions,
      decisions: catalogue.decisions,
      policies: catalogue.policies,
      essays: catalogue.essays,
      aboutTexts: catalogue.aboutTexts,
      series: catalogue.series,
    });
    for (const href of internal) expect(pages.has(href)).toBe(true);
    // Slugs are unique per kind too, and names that fold to one slug get
    // one address each: the later one takes its local id.
    for (const items of [
      catalogue.artists.filter((item) => !item.isOrganization),
      catalogue.artists.filter((item) => item.isOrganization),
      catalogue.acquisitions,
      catalogue.series,
    ]) {
      const slugs = items.map((item) => item.slug);
      expect(new Set(slugs).size).toBe(slugs.length);
    }
    expect(catalogue.hrefForSubject(subjectOf("6529NM-ART-0901"))).toBe(
      "/museum/network/artists/s-ren"
    );
    expect(catalogue.hrefForSubject(subjectOf("6529NM-ART-0902"))).toBe(
      "/museum/network/artists/s-ren-6529nm-art-0902"
    );
  });

  it("calls a work selected and unminted only when its record says so", () => {
    expect(work("6529NM-W-0062").selectedUnminted).toBe(true);
    // A submission with no selection, and a work with no such record, are not.
    expect(work("6529NM-W-0061").selectedUnminted).toBe(false);
    expect(work("6529NM-W-0051").selectedUnminted).toBe(false);
  });

  it("names the custody account the records agree on, checksummed", () => {
    expect(catalogue.source.custodyAccount).toBe(
      "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045"
    );
  });

  it("maps a text's repository path to its page", () => {
    const policy = catalogue.policies[0];
    expect(policy?.text.path).toBe(
      "policies/gifts-acquisition-programs-and-funding-assets.md"
    );
    expect(
      catalogue.hrefForPath(
        "policies/gifts-acquisition-programs-and-funding-assets.md"
      )
    ).toBe(policy?.href);
    expect(
      catalogue.hrefForPath(
        "/policies/gifts-acquisition-programs-and-funding-assets.md#section"
      )
    ).toBe(policy?.href);
    expect(catalogue.hrefForPath("records/missing.md")).toBeNull();
  });
});

const MUSEUM_WAVE =
  "https://6529.io/waves/5f207393-5418-4a75-8738-e40edb44a94d";

/** A Wave status read of a decision, with its count of voters (SCAFFOLD). */
function waveStatus(
  decisionId: string,
  status: string,
  voters: number
): Payload {
  return payload(
    "PRV_OBSERVATION",
    "api_status",
    `${decisionId}.API-01`,
    {
      method: { name: "wave_api_drop_readback" },
      observed_from: "2026-11-29T17:57:48Z",
      observed_to: "2026-11-29T17:57:48Z",
      result: {
        drop_type: status,
        raters_count: voters,
        wave_serial: decisionId.replace("6529NM-GOV-", ""),
      },
    },
    { about: [{ ref: ref(decisionId, "PRV_DECISION"), role: "primary" }] }
  );
}

/** A Wave decision about one gift or one work, with its outcome (SCAFFOLD). */
function giftVote(localId: string, outcome: string, about: string): Payload {
  return payload(
    "PRV_DECISION",
    "gift_acceptance",
    localId,
    { decided_by: [{ agent: MUSEUM_WAVE, role: "tdh_vote" }], outcome },
    { about: [{ ref: ref(about), role: "primary" }] }
  );
}

/** A Wave decision that names an acquisition as `authority` (SCAFFOLD). */
function authorityDecision(
  localId: string,
  kind: string,
  outcome: string,
  acquisitionId: string,
  effectiveAt: string
): Payload {
  return payload(
    "PRV_DECISION",
    kind,
    localId,
    { decided_by: [{ agent: MUSEUM_WAVE, role: "tdh_vote" }], outcome },
    {
      effective_at: effectiveAt,
      about: [{ ref: ref(acquisitionId), role: "authority" }],
    }
  );
}

/** The Museum's formal acceptance of a gift, on a stated date (SCAFFOLD). */
function museumAcceptance(
  localId: string,
  acquisitionId: string,
  date: string
): Payload {
  return payload(
    "PRV_DECISION",
    "gift_acceptance",
    localId,
    {
      decided_by: [
        { agent: ref("6529NM-I-0001"), role: "acquiring_institution" },
      ],
      outcome: "formally_accepted",
    },
    {
      about: [{ ref: ref(acquisitionId), role: "acquisition" }],
      ext: { [NS]: { formal_acceptance_date: date } },
    }
  );
}

/** A gift acquisition with its works (SCAFFOLD). */
function giftSet(
  localId: string,
  title: string,
  works: readonly string[]
): Payload {
  return entity("set", localId, {
    label: { en: title },
    classified_as: [AAT_LOTS, AAT_GIFT],
    members: works.map((item) => ref(item)),
  });
}

/**
 * The 5 June 2026 preapproval of gifts from Art Blocks collections as the
 * registry publishes it: a Network decision of kind `governance` that names
 * lot .001's acquisition with role `authority`, its Wave status with 21
 * voters, and the Museum's acceptance of the gift on 1 August 2026. Around
 * it (SCAFFOLD): a Wave status with 12 voters for the open gift vote; a gift
 * with an open vote, an adopted vote on one of its works and an adopted vote
 * on both, with 29 voters; a gift the Museum accepted before an approval
 * that names it; and a gift named as `authority` by an adopted policy
 * adoption and by a preapproval the Network did not adopt. Then four gifts
 * an adopted preapproval names as `authority`: one it also names through a
 * work as `primary`, one the Network also voted on, one whose own vote the
 * Network did not adopt, and one whose own vote is still open.
 */
function advanceApprovalScaffold(): Payload[] {
  return [
    payload(
      "PRV_DECISION",
      "governance",
      "6529NM-GOV-1052156",
      {
        decided_by: [{ agent: MUSEUM_WAVE, role: "tdh_vote" }],
        outcome: "adopted",
        text: {
          en: "The Network brought Art Blocks collections within the Collection's scope.",
        },
      },
      {
        effective_at: "2026-06-05T05:25:15Z",
        about: [
          {
            ref: `${MUSEUM_WAVE}?drop=2e88273f-013c-4fdd-bea3-7de5451098e8`,
            role: "primary",
          },
          { ref: ref("6529NM-CA-2026-001"), role: "authority" },
        ],
        evidence: [
          {
            class: "B",
            label: "Wave API status WINNER",
            ref: ref("6529NM-GOV-1052156.API-01", "PRV_OBSERVATION"),
            supports: "wave_status",
          },
        ],
      }
    ),
    waveStatus("6529NM-GOV-1052156", "WINNER", 21),
    museumAcceptance(
      "6529NM.2026.001.GAA-01",
      "6529NM-CA-2026-001",
      "2026-08-01T22:55:00Z"
    ),
    waveStatus("6529NM-GOV-1400001", "PARTICIPATORY", 12),
    // Listed in this order, so the adopted vote on both works comes last.
    workPayload("6529NM-W-0053", "A voted gift", null),
    workPayload("6529NM-W-0054", "A second voted gift", null),
    giftSet("6529NM-CA-2026-093", "A voted gift", [
      "6529NM-W-0053",
      "6529NM-W-0054",
    ]),
    giftVote("6529NM-GOV-1400012", "open", "6529NM-CA-2026-093"),
    giftVote("6529NM-GOV-1400013", "adopted", "6529NM-W-0054"),
    waveStatus("6529NM-GOV-1400013", "WINNER", 5),
    giftVote("6529NM-GOV-1400011", "adopted", "6529NM-CA-2026-093"),
    waveStatus("6529NM-GOV-1400011", "WINNER", 29),
    // Accepted on 1 July 2026; the approval that names it came on 1 September.
    workPayload("6529NM-W-0055", "A gift accepted first", null),
    giftSet("6529NM-CA-2026-092", "A gift accepted first", ["6529NM-W-0055"]),
    museumAcceptance(
      "6529NM-2026-092-GAA-01",
      "6529NM-CA-2026-092",
      "2026-07-01T12:00:00Z"
    ),
    authorityDecision(
      "6529NM-GOV-1400014",
      "governance",
      "adopted",
      "6529NM-CA-2026-092",
      "2026-09-01T12:00:00Z"
    ),
    // Named as `authority` only by decisions that are no advance approval.
    workPayload("6529NM-W-0056", "A gift with no preapproval", null),
    giftSet("6529NM-CA-2026-091", "A gift with no preapproval", [
      "6529NM-W-0056",
    ]),
    authorityDecision(
      "6529NM-GOV-1400015",
      "policy_adoption",
      "adopted",
      "6529NM-CA-2026-091",
      "2026-06-01T12:00:00Z"
    ),
    authorityDecision(
      "6529NM-GOV-1400016",
      "governance",
      "not_adopted",
      "6529NM-CA-2026-091",
      "2026-06-01T12:00:00Z"
    ),
    // A gift whose only adopted vote names its other work, not this one.
    workPayload("6529NM-W-0057", "A gift beside a voted one", null),
    workPayload("6529NM-W-0058", "The voted one", null),
    giftSet("6529NM-CA-2026-089", "A gift beside a voted one", [
      "6529NM-W-0057",
      "6529NM-W-0058",
    ]),
    giftVote("6529NM-GOV-1400017", "adopted", "6529NM-W-0058"),
    waveStatus("6529NM-GOV-1400017", "WINNER", 7),
    // An adopted governance decision that names a gift, but not as authority.
    workPayload("6529NM-W-0059", "A gift a governance vote names", null),
    giftSet("6529NM-CA-2026-088", "A gift a governance vote names", [
      "6529NM-W-0059",
    ]),
    payload(
      "PRV_DECISION",
      "governance",
      "6529NM-GOV-1400018",
      {
        decided_by: [{ agent: MUSEUM_WAVE, role: "tdh_vote" }],
        outcome: "adopted",
      },
      {
        effective_at: "2026-06-01T12:00:00Z",
        about: [{ ref: ref("6529NM-CA-2026-088"), role: "acquisition" }],
      }
    ),
    // A gift vote that names a gift as authority, not as what it decides.
    workPayload("6529NM-W-0063", "A gift a gift vote cites", null),
    giftSet("6529NM-CA-2026-087", "A gift a gift vote cites", [
      "6529NM-W-0063",
    ]),
    authorityDecision(
      "6529NM-GOV-1400019",
      "gift_acceptance",
      "adopted",
      "6529NM-CA-2026-087",
      "2026-06-01T12:00:00Z"
    ),
    // A preapproval that names a gift as `authority` and one of its works
    // as `primary`, adopted before the Museum accepted the gift.
    workPayload("6529NM-W-0064", "A preapproved work it names", null),
    workPayload("6529NM-W-0065", "A preapproved work beside it", null),
    giftSet("6529NM-CA-2026-086", "A gift a preapproval names twice", [
      "6529NM-W-0064",
      "6529NM-W-0065",
    ]),
    museumAcceptance(
      "6529NM-2026-086-GAA-01",
      "6529NM-CA-2026-086",
      "2026-08-01T12:00:00Z"
    ),
    payload(
      "PRV_DECISION",
      "governance",
      "6529NM-GOV-1400020",
      {
        decided_by: [{ agent: MUSEUM_WAVE, role: "tdh_vote" }],
        outcome: "adopted",
      },
      {
        effective_at: "2026-06-01T12:00:00Z",
        about: [
          { ref: ref("6529NM-W-0064"), role: "primary" },
          { ref: ref("6529NM-CA-2026-086"), role: "authority" },
        ],
      }
    ),
    // A gift approved in advance and also voted on.
    workPayload("6529NM-W-0066", "A gift approved and voted on", null),
    giftSet("6529NM-CA-2026-085", "A gift approved and voted on", [
      "6529NM-W-0066",
    ]),
    authorityDecision(
      "6529NM-GOV-1400021",
      "governance",
      "adopted",
      "6529NM-CA-2026-085",
      "2026-06-01T12:00:00Z"
    ),
    giftVote("6529NM-GOV-1400022", "adopted", "6529NM-CA-2026-085"),
    // A gift approved in advance whose own vote was not adopted.
    workPayload("6529NM-W-0067", "A gift approved and voted down", null),
    giftSet("6529NM-CA-2026-084", "A gift approved and voted down", [
      "6529NM-W-0067",
    ]),
    authorityDecision(
      "6529NM-GOV-1400023",
      "governance",
      "adopted",
      "6529NM-CA-2026-084",
      "2026-06-01T12:00:00Z"
    ),
    giftVote("6529NM-GOV-1400024", "not_adopted", "6529NM-CA-2026-084"),
    // A gift approved in advance whose own vote is still open.
    workPayload("6529NM-W-0068", "A gift approved and put to a vote", null),
    giftSet("6529NM-CA-2026-083", "A gift approved and put to a vote", [
      "6529NM-W-0068",
    ]),
    authorityDecision(
      "6529NM-GOV-1400025",
      "governance",
      "adopted",
      "6529NM-CA-2026-083",
      "2026-06-01T12:00:00Z"
    ),
    giftVote("6529NM-GOV-1400026", "open", "6529NM-CA-2026-083"),
  ];
}

describe("release 3 with a gift the Network approved in advance", () => {
  let approved: Catalogue;

  beforeAll(async () => {
    approved = await catalogueOf(advanceApprovalScaffold());
  });

  it("links the work to the approval, which keeps its own voters", () => {
    expect(work("6529NM-W-0001", approved).decision?.href).toBe(
      "/museum/network/decisions/1052156"
    );
    expect(decision("1052156", approved)).toMatchObject({
      type: "governance",
      decidedBy: "network",
      outcome: "adopted",
      voters: 21,
    });
  });

  it("names the approval on the path line and gives no count, since no vote on the gift is recorded", () => {
    const fact = work("6529NM-W-0001", approved).pathFact!;
    expect(fact).toEqual({
      path: "gift",
      networkDecision: "advanceApproval",
      voters: null,
      contributors: null,
    });
    expect(pathLineText(fact)).toBe(
      "Gift, from a collection the 6529 Network approved in advance"
    );
  });

  it("says only Gift when the approval came after the acceptance, is no preapproval, or was not adopted", () => {
    for (const id of ["6529NM-W-0055", "6529NM-W-0056"]) {
      const fact = work(id, approved).pathFact!;
      expect(fact).toEqual({
        path: "gift",
        networkDecision: null,
        voters: null,
        contributors: null,
      });
      expect(pathLineText(fact)).toBe("Gift");
    }
  });

  it("counts no vote that names only another work of the gift", () => {
    expect(work("6529NM-W-0058", approved).pathFact?.networkDecision).toBe(
      "voteAdopted"
    );
    const fact = work("6529NM-W-0057", approved).pathFact!;
    expect(fact.networkDecision).toBeNull();
    expect(pathLineText(fact)).toBe("Gift");
  });

  it("reads authority only from an adopted governance approval, and never as a vote", () => {
    // A governance vote naming the gift in another role, and a gift vote
    // naming it as authority, are neither an advance approval nor a vote.
    for (const id of ["6529NM-W-0059", "6529NM-W-0063"]) {
      const fact = work(id, approved).pathFact!;
      expect({ id, networkDecision: fact.networkDecision }).toEqual({
        id,
        networkDecision: null,
      });
      expect(pathLineText(fact)).toBe("Gift");
    }
  });

  it("counts everyone who took part in an adopted vote on the gift itself", () => {
    // The adopted vote that names this work comes before the open vote,
    // which is listed first; the adopted vote on W-0054 alone is left out.
    const fact = work("6529NM-W-0053", approved).pathFact!;
    expect(fact).toEqual({
      path: "gift",
      networkDecision: "voteAdopted",
      voters: 29,
      contributors: null,
    });
    expect(pathLineText(fact)).toBe(
      "Gift, voted for by the 6529 Network; 29 voters took part"
    );
  });

  it("gives no count for an open vote, though its Wave status has one", () => {
    const fact = work("6529NM-W-0050", approved).pathFact!;
    expect(fact).toEqual({
      path: "gift",
      networkDecision: "voteOpen",
      voters: 12,
      contributors: null,
    });
    expect(pathLineText(fact)).toBe(
      "Offered as a gift and put to a 6529 Network vote"
    );
  });

  it("gives an acquisition the Network's approval its works' path lines name", () => {
    expect(acquisition("6529NM-CA-2026-001", approved).networkApproval).toBe(
      "advance"
    );
    // An adopted vote on the gift; one on one of its works; one on a gift
    // also approved in advance, where the path line names the vote.
    for (const id of [
      "6529NM-CA-2026-093",
      "6529NM-CA-2026-089",
      "6529NM-CA-2026-085",
    ]) {
      expect({
        id,
        approval: acquisition(id, approved).networkApproval,
      }).toEqual({ id, approval: "voted" });
    }
    expect(pathLineText(work("6529NM-W-0066", approved).pathFact!)).toBe(
      "Gift, voted for by the 6529 Network"
    );
  });

  it("gives no approval where every work's path line reads only Gift", () => {
    // An approval after the acceptance, a policy adoption, a gift vote that
    // names the gift as authority, a governance vote naming it as the
    // acquisition.
    for (const [id, workId] of [
      ["6529NM-CA-2026-092", "6529NM-W-0055"],
      ["6529NM-CA-2026-091", "6529NM-W-0056"],
      ["6529NM-CA-2026-087", "6529NM-W-0063"],
      ["6529NM-CA-2026-088", "6529NM-W-0059"],
    ] as const) {
      expect({
        id,
        approval: acquisition(id, approved).networkApproval,
        line: pathLineText(work(workId, approved).pathFact!),
      }).toEqual({ id, approval: null, line: "Gift" });
    }
  });

  it("gives no approval when the gift's own vote was not adopted, though it was approved in advance", () => {
    const fact = work("6529NM-W-0067", approved).pathFact!;
    expect(fact.networkDecision).toBe("voteNotAdopted");
    expect(pathLineText(fact)).toBe(
      "Offered as a gift; the 6529 Network did not adopt it"
    );
    expect(
      acquisition("6529NM-CA-2026-084", approved).networkApproval
    ).toBeNull();
  });

  it("gives no approval when the gift's own vote is open, though it was approved in advance", () => {
    const fact = work("6529NM-W-0068", approved).pathFact!;
    expect(fact.networkDecision).toBe("voteOpen");
    expect(pathLineText(fact)).toBe(
      "Offered as a gift and put to a 6529 Network vote"
    );
    expect(
      acquisition("6529NM-CA-2026-083", approved).networkApproval
    ).toBeNull();
  });

  it("approves in advance a gift a preapproval names as authority and through one of its works", () => {
    const preapproval = decision("1400020", approved);
    const gift = acquisition("6529NM-CA-2026-086", approved);
    expect(gift.decisions.map((item) => item.href)).toContain(preapproval.href);
    expect(gift.networkApproval).toBe("advance");
    for (const id of ["6529NM-W-0064", "6529NM-W-0065"]) {
      expect({
        id,
        line: pathLineText(work(id, approved).pathFact!),
      }).toEqual({
        id,
        line: "Gift, from a collection the 6529 Network approved in advance",
      });
    }
  });
});

/** A signed statement on lot 6529NM.2026.006, as release 3 publishes one. */
function lotStatement(
  localId: string,
  role: string,
  statementType: string,
  signer: string,
  effectiveAt: string
): Payload {
  return payload(
    "PRV_DOCUMENT",
    "report",
    localId,
    {
      title: { en: `${role}, ${statementType} (lot 6529NM.2026.006)` },
      authors: [{ agent: `eip155:1:${signer}`, role: "signer" }],
    },
    {
      effective_at: effectiveAt,
      about: [{ ref: ref("6529NM-CA-2026-099"), role: "acquisition" }],
      ext: {
        [NS]: {
          instrument: "signed_statement",
          statement_type: statementType,
          signature_scheme: "eip191_personal_sign",
          signer: `eip155:1:${signer}`,
          signature: `0x${"11".repeat(65)}`,
        },
      },
    }
  );
}

/** The donor of lot 6529NM.2026.006's gift of funds (SCAFFOLD account). */
const LOT_DONOR = `0x${"d0".repeat(20)}`;
/** The wallet that paid lot 6529NM.2026.006's price, as FUNDS.02 names it. */
const PURCHASE_WALLET = "0x4616575b0fb13c2ea80b24d9236b9031fd8af8c2";

/**
 * Lot 6529NM.2026.006's two signed statements and its gift, with the
 * registry's kinds, dates, amount and transaction: the donor's Statement of
 * Gift (STMT-01), the purchasing agent's statement (STMT-02), and the
 * donor's 0.5 ETH to the purchase wallet (FUNDS.03), whose only participants
 * are accounts. Neither statement moved title. The signers, their names and
 * the texts are made up (SCAFFOLD).
 */
function squiggleLotScaffold(): Payload[] {
  return [
    lotStatement(
      "6529NM.2026.006.STMT-01",
      "Donor",
      "Statement of Gift",
      LOT_DONOR,
      "2026-11-29T19:08:30Z"
    ),
    lotStatement(
      "6529NM.2026.006.STMT-02",
      "Purchasing agent",
      "Statement of Purchasing Agent",
      `0x${"a9".repeat(20)}`,
      "2026-12-05T14:45:48Z"
    ),
    payload(
      "PRV_EVENT",
      "transfer",
      "6529NM.2026.006.FUNDS.03",
      {
        objects: ["eip155:1/slip44:60"],
        participants: [
          { agent: `eip155:1:${LOT_DONOR}`, role: "contributor" },
          { agent: `eip155:1:${PURCHASE_WALLET}`, role: "purchasing_agent" },
        ],
        summary: {
          en: `0.5 ETH transferred from ${LOT_DONOR} to ${PURCHASE_WALLET} in transaction 0x4deea1ed758fb4f81b534d06d4962bbcd6625b634823388f1ff2a7464193b409, block 26207180: statement of gift toward lot 6529NM.2026.006, as the sender's signed statement 6529NM.2026.006.STMT-01 says.`,
        },
        when: "2026-10-16T19:25:47Z",
      },
      {
        effective_at: "2026-10-16T19:25:47Z",
        about: [{ ref: ref("6529NM-CA-2026-099"), role: "acquisition" }],
      }
    ),
  ];
}

describe("release 3 with lot 6529NM.2026.006's signed statements and gift", () => {
  let lot: Catalogue;

  beforeAll(async () => {
    lot = await catalogueOf(squiggleLotScaffold());
  });

  it("makes no title step from a statement of gift or a purchasing agent's statement", () => {
    const squiggle = acquisition("6529NM-CA-2026-099", lot);
    expect(
      squiggle.statements.map((item) => [
        item.title,
        item.instrument,
        item.signedOn,
      ])
    ).toEqual([
      [
        "Donor, Statement of Gift (lot 6529NM.2026.006)",
        "signed_statement",
        "2026-11-29T19:08:30Z",
      ],
      [
        "Purchasing agent, Statement of Purchasing Agent (lot 6529NM.2026.006)",
        "signed_statement",
        "2026-12-05T14:45:48Z",
      ],
    ]);
    expect(squiggle.steps.map((step) => step.step)).toEqual([
      "minted",
      "paid",
      "accepted",
      "accessioned",
    ]);
    // The deed of gift still gives the lots it covers their title step.
    expect(
      acquisition("6529NM-CA-2026-001", lot).steps.map((step) => step.step)
    ).toEqual(["received", "accessioned", "title"]);
  });

  it("lists the donor's 0.5 ETH gift, and totals 3.013665 ETH against the 3.01 ETH price", () => {
    expect(acquisition("6529NM-CA-2026-099", lot).funding).toEqual({
      contributors: null,
      totalWei: "2513665000000000000",
      priceWei: "3010000000000000000",
      // The donor's account has no record and no page: its address, unlinked.
      funders: [
        {
          label: getAddress(LOT_DONOR),
          href: null,
          amountWei: "500000000000000000",
        },
      ],
      fundedWei: "3013665000000000000",
      memeCard: null,
    });
  });
});

/** The Museum Safe, as lot 6529NM.2026.006's funding transfers name it. */
const LOT_SAFE = "0xbecfa2ba5a782d11e1a0e821e8f2e30b6684178c";

/** An ether transfer on lot 6529NM.2026.006, in release 3's shape (SCAFFOLD). */
function lotEtherTransfer(
  localId: string,
  participants: readonly {
    // An account address, or the reference of an agent's record.
    readonly account: string | Payload;
    readonly role: string;
  }[],
  ether: string
): Payload {
  return payload(
    "PRV_EVENT",
    "transfer",
    localId,
    {
      objects: ["eip155:1/slip44:60"],
      participants: participants.map(({ account, role }) => ({
        agent: typeof account === "string" ? `eip155:1:${account}` : account,
        role,
      })),
      summary: { en: `${ether} ETH transferred for 6529NM.2026.006.` },
      when: "2026-10-17T10:00:00Z",
    },
    {
      effective_at: "2026-10-17T10:00:00Z",
      about: [{ ref: ref("6529NM-CA-2026-099"), role: "acquisition" }],
    }
  );
}

describe("release 3 funding: who paid in", () => {
  it("never counts the payee of a payment out of the Museum Safe as a funder", async () => {
    // The builder puts the Safe on the paying side (`museum_safe`) and the
    // other account on the receiving side (`payee`). That payee received the
    // Museum's 0.25 ETH; it gave none.
    const payee = `0x${"e1".repeat(20)}`;
    const lot = await catalogueOf([
      ...squiggleLotScaffold(),
      lotEtherTransfer(
        "6529NM.2026.006.FUNDS.04",
        [
          { account: LOT_SAFE, role: "museum_safe" },
          { account: payee, role: "payee" },
        ],
        "0.25"
      ),
    ]);
    const funding = acquisition("6529NM-CA-2026-099", lot).funding;
    expect(funding?.funders.map((funder) => funder.label)).toEqual([
      getAddress(LOT_DONOR),
    ]);
    expect(funding?.fundedWei).toBe("3013665000000000000");
  });

  it("never counts a receiving role as a funder, whatever words it contains", async () => {
    // `refund_recipient` and `funding_wallet` name funding, but each is the
    // side that receives the ether.
    const refunded = `0x${"e2".repeat(20)}`;
    const wallet = `0x${"e3".repeat(20)}`;
    const lot = await catalogueOf([
      ...squiggleLotScaffold(),
      lotEtherTransfer(
        "6529NM.2026.006.FUNDS.07",
        [
          { account: LOT_SAFE, role: "museum_safe" },
          { account: refunded, role: "refund_recipient" },
        ],
        "0.25"
      ),
      lotEtherTransfer(
        "6529NM.2026.006.FUNDS.08",
        [
          { account: LOT_SAFE, role: "museum_safe" },
          { account: wallet, role: "funding_wallet" },
        ],
        "0.1"
      ),
    ]);
    const funding = acquisition("6529NM-CA-2026-099", lot).funding;
    expect(funding?.funders.map((funder) => funder.label)).toEqual([
      getAddress(LOT_DONOR),
    ]);
    expect(funding?.fundedWei).toBe("3013665000000000000");
  });

  it("names each funder once, and gives no amount from a transfer that names two funders", async () => {
    const second = `0x${"c1".repeat(20)}`;
    const third = `0x${"c2".repeat(20)}`;
    const lot = await catalogueOf([
      ...squiggleLotScaffold(),
      // One transfer from two contributors: the record does not say who gave what.
      lotEtherTransfer(
        "6529NM.2026.006.FUNDS.05",
        [
          { account: second, role: "contributor" },
          { account: third, role: "contributor" },
          { account: PURCHASE_WALLET, role: "purchasing_agent" },
        ],
        "0.2"
      ),
      // One transfer that names the donor twice.
      lotEtherTransfer(
        "6529NM.2026.006.FUNDS.06",
        [
          { account: LOT_DONOR, role: "contributor" },
          { account: LOT_DONOR, role: "donor" },
          { account: PURCHASE_WALLET, role: "purchasing_agent" },
        ],
        "0.1"
      ),
    ]);
    const funding = acquisition("6529NM-CA-2026-099", lot).funding;
    expect(funding?.funders).toHaveLength(3);
    expect(funding?.funders).toEqual(
      expect.arrayContaining([
        // FUNDS.03's 0.5 ETH and FUNDS.06's 0.1 ETH, counted once.
        {
          label: getAddress(LOT_DONOR),
          href: null,
          amountWei: "600000000000000000",
        },
        { label: getAddress(second), href: null, amountWei: null },
        { label: getAddress(third), href: null, amountWei: null },
      ])
    );
    // The proceeds, 0.5, 0.2 and 0.1 ETH.
    expect(funding?.fundedWei).toBe("3313665000000000000");
  });

  it("counts a transfer from a payer whose record is not available, and names no one for it", async () => {
    const lot = await catalogueOf([
      ...squiggleLotScaffold(),
      lotEtherTransfer(
        "6529NM.2026.006.FUNDS.09",
        [
          { account: ref("6529NM-ENT-9901"), role: "contributor" },
          { account: PURCHASE_WALLET, role: "purchasing_agent" },
        ],
        "0.2"
      ),
    ]);
    const funding = acquisition("6529NM-CA-2026-099", lot).funding;
    expect(funding?.funders.map((funder) => funder.label)).toEqual([
      getAddress(LOT_DONOR),
    ]);
    // The proceeds, 0.5 and 0.2 ETH.
    expect(funding?.fundedWei).toBe("3213665000000000000");
  });

  it("gives no amount to a named funder who shares a transfer with a payer whose record is not available", async () => {
    const second = `0x${"c3".repeat(20)}`;
    const lot = await catalogueOf([
      ...squiggleLotScaffold(),
      lotEtherTransfer(
        "6529NM.2026.006.FUNDS.10",
        [
          { account: second, role: "contributor" },
          { account: ref("6529NM-ENT-9901"), role: "contributor" },
          { account: PURCHASE_WALLET, role: "purchasing_agent" },
        ],
        "0.2"
      ),
    ]);
    const funding = acquisition("6529NM-CA-2026-099", lot).funding;
    expect(funding?.funders).toHaveLength(2);
    expect(funding?.funders).toContainEqual({
      label: getAddress(second),
      href: null,
      amountWei: null,
    });
    expect(funding?.fundedWei).toBe("3213665000000000000");
  });
});

describe("release 3 vote tallies", () => {
  const TALLIES = [
    "6529NM-GOV-1336667.TALLY-01",
    "6529NM-GOV-1336667.TALLY-02",
    "6529NM-AP-01-OUT-001.TALLY-01",
    "6529NM-GOV-1052714.TALLY-01",
    "6529NM-GOV-1400003.TALLY-01",
    "6529NM-GOV-1400005.TALLY-01",
  ];

  it("never makes a tally a decision", () => {
    const decided = new Set(
      catalogue.decisions.map((item) => item.proof.subjectId)
    );
    for (const localId of TALLIES)
      expect(decided.has(subjectOf(localId, "PRV_OBSERVATION"))).toBe(false);
    // The Keys and Gates tally's Wave serial names no decision of its own.
    expect(catalogue.decisionById("1085874")).toBeNull();
  });

  it("gives a decision the tally its primary about names, the latest read", () => {
    const vote = decision("1336667");
    expect(vote.tally).toMatchObject({
      readAt: "2026-12-06T20:55:52Z",
      voters: 25,
      tdhFor: 97_358_432,
      tdhAgainst: 0,
      storedTotal: 97_358_417,
      listMinusStored: 15,
      threshold: { tdh: 69_000_000, holdMs: 86_400_000 },
      proof: {
        subjectId: subjectOf("6529NM-GOV-1336667.TALLY-01", "PRV_OBSERVATION"),
      },
    });
    expect(vote.tally?.votes[0]).toMatchObject({
      handle: "Ruskin",
      counted: 26_040_927,
    });
    expect(
      catalogue.hrefForSubject(
        subjectOf("6529NM-GOV-1336667.TALLY-01", "PRV_OBSERVATION")
      )
    ).toBe(vote.href);
  });

  it("never lets a tally stand for the Wave status", () => {
    // Outcome, voters and date stay the Wave status observation's.
    expect(decision("1336667")).toMatchObject({
      outcome: "adopted",
      voters: 25,
      date: "2026-08-27T18:30:18.491Z",
    });
    // A decision with a tally and no status observation takes nothing from it.
    const keys = decision("6529nm-ap-01-out-001");
    expect(keys).toMatchObject({ outcome: null, voters: null });
    expect(keys.tally).toMatchObject({ voters: 62, votingOpen: false });
    expect(keys.tally?.votes).toHaveLength(63);
  });

  it("finds a tally by its local ID when its about names no decision", () => {
    const open = decision("1052714");
    expect(open).toMatchObject({ outcome: "open", voters: null });
    expect(open.tally).toMatchObject({
      votingOpen: true,
      decidedAt: null,
      tdhAgainst: 9_029_269,
    });
  });

  it("ignores a malformed tally and a withdrawn one", () => {
    expect(decision("1400003").tally).toBeNull();
    expect(decision("1400005").tally).toBeNull();
    // A Museum decision takes no tally.
    expect(decision("6529nm-2026-006-aqa-01").tally).toBeNull();
  });
});

describe("release 3 in museum standards", () => {
  const ORIGIN = "https://6529.io";

  function standards(subjectId: `0x${string}`, href: string) {
    const found = catalogue.standardsFor(subjectId, href);
    if (found === null) throw new Error(href);
    return found;
  }

  function seymour() {
    const found = catalogue.artists.find(
      (item) => item.name === "David Seymour"
    );
    if (found === undefined) throw new Error("David Seymour");
    return found;
  }

  it("lists the authorities, Getty AAT terms and EDTF date the records give", () => {
    const artist = seymour();
    const artistRows = standards(artist.proof.subjectId, artist.href).rows;
    expect(artistRows.map((row) => row.key)).toEqual([
      "ulan",
      "wikidata",
      "role",
    ]);
    expect(artistRows[0]?.terms).toEqual([
      {
        uri: "http://vocab.getty.edu/ulan/500069009",
        id: "500069009",
        label: null,
        href: "https://vocab.getty.edu/page/ulan/500069009",
      },
    ]);
    expect(artistRows[2]?.terms.map((term) => term.label)).toEqual([
      "photographers",
    ]);

    const picasso = work("6529NM-W-0024");
    const workStandards = standards(picasso.proof.subjectId, picasso.href);
    expect(workStandards.date).toBe("1937~");
    expect(
      workStandards.rows.map((row) => [
        row.key,
        row.terms.map((term) => term.label ?? term.id),
      ])
    ).toEqual([
      ["objectType", ["photographs"]],
      ["medium", ["300010900"]],
    ]);

    const lot = acquisition("6529NM-CA-2026-001");
    expect(
      standards(lot.proof.subjectId, lot.href).rows.map((row) => [
        row.key,
        row.terms.map((term) => term.label),
      ])
    ).toEqual([
      [
        "classification",
        ["lots (object groupings)", "gift (method of acquisition)"],
      ],
    ]);
    const decisionRows = catalogue.decisions.flatMap(
      (item) => standards(item.proof.subjectId, item.href).rows
    );
    expect(decisionRows).toEqual([]);
  });

  it("gives the exporters the work, the files that document it and their image sizes", () => {
    const picasso = work("6529NM-W-0024");
    const { input } = standards(picasso.proof.subjectId, picasso.href);
    const media = subjectOf("6529NM-MED-0903");
    expect(input.subjectKind).toBe("work");
    expect(input.localId).toBe("6529NM-W-0024");
    expect(input.iiifSubjects).toEqual([picasso.proof.subjectId, media]);
    expect(input.imageSizes).toEqual([
      { cid: IMAGE.cid, width: 1280, height: 1920 },
    ]);
    expect(input.records.map((record) => record.subjectId)).toEqual(
      expect.arrayContaining([media])
    );
    for (const record of input.records)
      expect(record.payload["ext"]).toBeUndefined();
  });

  it("writes a work in all four standards and other subjects in Linked Art", async () => {
    const picasso = work("6529NM-W-0024");
    const { input } = standards(picasso.proof.subjectId, picasso.href);
    const written = await Promise.all(
      STANDARD_KINDS.map((kind) => exportStandard(kind, input, ORIGIN))
    );
    expect(written.map((doc) => doc?.kind)).toEqual([
      "linkedArt",
      "iiif",
      "lido",
      "premis",
    ]);
    const manifest = JSON.parse(written[1]?.text ?? "{}");
    expect(manifest.id).toBe(`${ORIGIN}${picasso.href}/manifest.json`);
    expect(manifest.items).toHaveLength(1);
    expect(JSON.parse(written[0]?.text ?? "{}").type).toBe("VisualItem");

    const artist = seymour();
    const other = standards(artist.proof.subjectId, artist.href).input;
    const kinds = await Promise.all(
      STANDARD_KINDS.map((kind) => exportStandard(kind, other, ORIGIN))
    );
    expect(kinds.map((doc) => doc?.kind ?? null)).toEqual([
      "linkedArt",
      null,
      null,
      null,
    ]);
  });
});
