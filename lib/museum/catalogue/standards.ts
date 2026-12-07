import type { Hex } from "viem";
import { ONCHAIN_MUSEUM_SOURCE } from "@/lib/museum/onchain/constants";
import { bodyOf, familyOf, identifiersOf } from "@/lib/museum/onchain/fields";
import { isPlainObject, registryCaip10 } from "@/lib/museum/onchain/profile";
import { aatTerm, authorityTerm } from "./aatLabels";
import type { CatalogueContext } from "./context";
import {
  classesOf,
  entityKind,
  hexOf,
  isListed,
  localIdOf,
  numberOf,
  sourceOf,
  stringOf,
  uniqueBy,
  type Rec,
} from "./recordFields";
import type {
  CatalogueStandards,
  CatalogueStandardsRow,
  CatalogueTerm,
  StandardsInput,
  StandardsRecord,
} from "./types";

/*
 * A subject in museum standards: the authorities and Getty AAT terms its
 * records give, its EDTF date, and the verified records the toolkit's
 * exporters read to write it as Linked Art, IIIF, LIDO and PREMIS.
 */

const REGISTRY_CHAIN_ID = ONCHAIN_MUSEUM_SOURCE.chainId;
const IDENTITY_SCHEMES = ["caip19", "accession_number"] as const;
/**
 * Under profile V1.3 a `counterparty` identifier names a Counterparty asset,
 * which the toolkit's exports join records by (`entityTokens`, v0.7.0); an
 * earlier record gives the scheme no meaning.
 */
const V13_IDENTITY_SCHEMES = [...IDENTITY_SCHEMES, "counterparty"] as const;

function stringsOf(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

function aatTerms(uris: readonly string[]): CatalogueTerm[] {
  return uniqueBy(
    uris
      .map((uri) => aatTerm(uri))
      .filter((term): term is CatalogueTerm => term !== null),
    (term) => term.id
  );
}

/** A subject reference (`{record_type, local_id}`) or a record reference (`{registry, subject}`). */
function isRecordRef(value: Record<string, unknown>): boolean {
  const both = (left: string, right: string) =>
    typeof value[left] === "string" && typeof value[right] === "string";
  return both("local_id", "record_type") || both("registry", "subject");
}

/** Every record reference in a value; set members are left out, since a set's own document does not list them. */
function refsIn(value: unknown, out: unknown[] = [], depth = 0): unknown[] {
  if (depth > 8) return out;
  let children: unknown[] = [];
  if (Array.isArray(value)) children = value;
  else if (isPlainObject(value) && isRecordRef(value)) out.push(value);
  else if (isPlainObject(value))
    children = Object.entries(value)
      .filter(([key]) => key !== "members")
      .map(([, item]) => item);
  for (const item of children) refsIn(item, out, depth + 1);
  return out;
}

/** A verified version as the exporters read it; `ext` is the institution's own and no exporter reads it. */
function standardsRecord(record: Rec): StandardsRecord | null {
  const payload = record.content?.payload;
  if (payload === undefined) return null;
  const { ext: _ext, ...rest } = payload;
  const version = record.version as unknown as Record<string, unknown>;
  const hash = record.version.contentHash as unknown as
    | Record<string, unknown>
    | undefined;
  const digest = hexOf(hash?.["digest"]);
  const algorithm = numberOf(hash?.["algorithm"]);
  return {
    subjectId: record.subjectId,
    version: numberOf(version["version"]) ?? 1,
    payload: rest,
    cid: record.cidText,
    contentHash:
      digest === null || algorithm === null ? null : { algorithm, digest },
    publisher: hexOf(version["publisher"]),
    publishedAt: numberOf(version["publishedAt"]),
  };
}

interface Indexes {
  /** Listed entities by `scheme\u0000value` of their token and accession identifiers (`identityKeys`). */
  readonly byIdentity: ReadonlyMap<string, readonly Rec[]>;
  /** Getty AAT role terms by the subject of the agent a `created_by` entry names. */
  readonly rolesByAgent: ReadonlyMap<string, readonly string[]>;
}

/** A record's token and accession identifiers, as index keys. */
export function identityKeys(record: Rec): string[] {
  const schemes: readonly string[] =
    record.profile?.profileVersion === "PRV_PROFILE_V1.3"
      ? V13_IDENTITY_SCHEMES
      : IDENTITY_SCHEMES;
  return schemes.flatMap((scheme) =>
    identifiersOf(record, scheme).map((value) => `${scheme}\u0000${value}`)
  );
}

/** The `created_by` entries of a record that classify the role, by the agent they name. */
function roleEntries(
  context: CatalogueContext,
  record: Rec
): { agent: string; roles: string[] }[] {
  const createdBy = bodyOf(record)["created_by"];
  return (Array.isArray(createdBy) ? createdBy : [])
    .filter(isPlainObject)
    .map((entry) => ({
      agent: context.view.recordForRef(entry["agent"])?.subjectId ?? "",
      roles: stringsOf(entry["role_classified_as"]),
    }))
    .filter((entry) => entry.agent !== "" && entry.roles.length > 0);
}

function buildIndexes(context: CatalogueContext): Indexes {
  const byIdentity = new Map<string, Rec[]>();
  const rolesByAgent = new Map<string, string[]>();
  const entities = context.records.filter(
    (record) => isListed(record) && familyOf(record) === "PRV_ENTITY"
  );
  for (const record of entities) {
    for (const key of identityKeys(record))
      byIdentity.set(key, [...(byIdentity.get(key) ?? []), record]);
    for (const { agent, roles } of roleEntries(context, record))
      rolesByAgent.set(agent, [...(rolesByAgent.get(agent) ?? []), ...roles]);
  }
  return { byIdentity, rolesByAgent };
}

/** The work and the other entities that name the same token or object number. */
function sameThing(indexes: Indexes, work: Rec): Rec[] {
  const found = new Map<string, Rec>([[work.subjectId, work]]);
  for (const key of identityKeys(work))
    for (const record of indexes.byIdentity.get(key) ?? [])
      found.set(record.subjectId, record);
  return [...found.values()];
}

/**
 * The records an export of the subject reads: its own (for a work, with the
 * entities that name the same token), the records they name, the records
 * about them and their relations, and the registry's declaration. For a
 * work, the far end of each relation too: its maker, its set, the files that
 * document it.
 */
function neighbourhood(
  context: CatalogueContext,
  own: readonly Rec[],
  isWork: boolean
): Rec[] {
  const { view } = context;
  const found = new Map<string, Rec>();
  const add = (record: Rec | null | undefined, listedOnly = true) => {
    if (
      record !== null &&
      record !== undefined &&
      record.content !== null &&
      record.state === "verified" &&
      (!listedOnly || isListed(record)) &&
      !found.has(record.subjectId)
    )
      found.set(record.subjectId, record);
  };
  for (const record of own) add(record, false);
  for (const record of own) {
    const payload = record.content?.payload ?? {};
    for (const ref of refsIn([
      payload["about"],
      payload["body"],
      payload["assertion"],
    ]))
      add(view.recordForRef(ref));
    for (const about of view.recordsAbout(record)) add(about);
    for (const edge of view.edgesOf(record)) {
      if (!isListed(edge.relation)) continue;
      add(edge.relation);
      if (isWork) add(edge.other);
    }
  }
  add(view.declarationRecord, false);
  return [...found.values()];
}

/** Files a record names by content (`body.media`), as CIDs. */
function mediaCids(record: Rec): string[] {
  const media = bodyOf(record)["media"];
  return (Array.isArray(media) ? media : [])
    .map((item) =>
      isPlainObject(item) && isPlainObject(item["content"])
        ? stringOf(item["content"]["cid"])
        : null
    )
    .filter((cid): cid is string => cid !== null);
}

function imageSizesOf(
  context: CatalogueContext,
  records: readonly Rec[]
): StandardsInput["imageSizes"] {
  const named = new Set(records.flatMap(mediaCids));
  const sizes = new Map<
    string,
    { cid: string; width: number; height: number }
  >();
  for (const image of Object.values(context.view.snapshot.media.images))
    for (const derivative of image.derivatives)
      if (named.has(derivative.cid))
        sizes.set(derivative.cid, {
          cid: derivative.cid,
          width: derivative.width,
          height: derivative.height,
        });
  return [...sizes.values()];
}

function row(
  key: CatalogueStandardsRow["key"],
  terms: readonly (CatalogueTerm | null)[]
): CatalogueStandardsRow[] {
  const list = uniqueBy(
    terms.filter((term): term is CatalogueTerm => term !== null),
    (term) => term.uri
  );
  return list.length === 0 ? [] : [{ key, terms: list }];
}

function rowsOf(
  context: CatalogueContext,
  indexes: Indexes,
  subject: Rec,
  own: readonly Rec[]
): CatalogueStandardsRow[] {
  const kind = entityKind(subject);
  if (kind === "work") {
    const body = bodyOf(subject);
    return [
      ...row("objectType", aatTerms(own.flatMap(classesOf))),
      ...row("medium", aatTerms(stringsOf(body["materials"]))),
      ...row("technique", aatTerms(stringsOf(body["techniques"]))),
    ];
  }
  if (kind === "agent" || kind === "group") {
    const draft = context.artistBySubject.get(subject.subjectId);
    const records = draft?.records ?? [subject];
    const ids = (scheme: "ulan" | "wikidata") =>
      records.flatMap((record) =>
        identifiersOf(record, scheme).map((value) =>
          authorityTerm(scheme, value)
        )
      );
    return [
      ...row("ulan", ids("ulan")),
      ...row("wikidata", ids("wikidata")),
      ...row(
        "role",
        aatTerms(
          records.flatMap(
            (record) => indexes.rolesByAgent.get(record.subjectId) ?? []
          )
        )
      ),
    ];
  }
  return kind === null
    ? []
    : row("classification", aatTerms(classesOf(subject)));
}

/** Builds and keeps each subject's standards, on first use. */
export function standardsBuilder(
  context: CatalogueContext
): (subjectId: Hex, href: string) => CatalogueStandards | null {
  const registryAddress = sourceOf(context.view).registryAddress;
  let indexes: Indexes | null = null;
  const cache = new Map<string, CatalogueStandards | null>();
  const build = (subjectId: Hex, href: string): CatalogueStandards | null => {
    const subject = context.view.find(subjectId);
    if (subject === null || registryAddress === null) return null;
    if (subject.content === null || subject.state !== "verified") return null;
    indexes ??= buildIndexes(context);
    const isWork = entityKind(subject) === "work";
    const own = isWork ? sameThing(indexes, subject) : [subject];
    const records = neighbourhood(context, own, isWork);
    const documenting = context.view
      .edgesOf(subject)
      .filter(
        (edge) =>
          edge.kind === "documents" &&
          edge.direction === "in" &&
          edge.other !== null &&
          mediaCids(edge.other).length > 0
      )
      .map((edge) => edge.other!.subjectId);
    const date =
      familyOf(subject) === "PRV_ENTITY"
        ? stringOf(bodyOf(subject)["date"])
        : null;
    return {
      rows: rowsOf(context, indexes, subject, own),
      date,
      input: {
        subjectId: subject.subjectId,
        localId: localIdOf(subject) ?? subject.subjectId,
        subjectKind: isWork ? "work" : "other",
        registry: registryCaip10(REGISTRY_CHAIN_ID, registryAddress),
        href,
        records: records
          .map(standardsRecord)
          .filter((item): item is StandardsRecord => item !== null),
        imageSizes: isWork ? imageSizesOf(context, records) : [],
        iiifSubjects: isWork ? [subject.subjectId, ...documenting] : [],
      },
    };
  };
  return (subjectId, href) => {
    const key = `${subjectId.toLowerCase()} ${href}`;
    if (!cache.has(key)) cache.set(key, build(subjectId, href));
    return cache.get(key) ?? null;
  };
}
