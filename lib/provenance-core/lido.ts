// Copied from 6529-Collections/6529-provenance-app src/lido.ts at commit 5b69eeb4e4fb50fc60f36e447ff03636c0543d16.
// Do not edit here: change the package and run ops/scripts/sync-provenance-core.mjs.
// Replaced by @6529-collections/provenance-core from npm once that is published.
// SPDX-License-Identifier: Apache-2.0
//
// LIDO 1.1 export: one `lido:lido` record per work, from profile V1.1 to V1.3 records and their chain facts.
// Import it from `@6529-collections/provenance-core/lido`; the main entry point does not include it.
// docs/standards/lido.md gives the field mapping and what is not mapped.
import {
  type AgentRole,
  type CatalogOmission,
  type CatalogRecord,
  type ContentRef,
  type ProfileRef,
  RecordCatalog,
  bodyOf,
  isChainRef,
  edgeHoldsAt,
  edtfRange,
  identifierUri,
  identifiers,
  ipfsLink,
  isoTime,
  labelOf,
  langEntries,
} from "./recordCatalog";
import { type XmlElement, type XmlNode, el, textEl, xmlDocument } from "./xml";
import { isProfileV13 } from "./profileVersions";
import { entityTokens } from "./tokenKeys";

/** The LIDO namespace, the same for LIDO 1.0 and 1.1. */
export const LIDO_NAMESPACE = "http://www.lido-schema.org";

/** The LIDO 1.1 schema, for `xsi:schemaLocation`. */
export const LIDO_SCHEMA_LOCATION = "http://lido-schema.org/schema/v1.1/lido-v1.1.xsd";

const TERM = "http://terminology.lido-schema.org/";

/** The LIDO Terminology terms the export writes, by their LIDO term ID. */
export const LIDO_TERMS = {
  /** Identifier type: URI. */
  uri: `${TERM}lido00099`,
  /** Identifier type: Local identifier. */
  local: `${TERM}lido00100`,
  /** Category: Human-made object. */
  humanMadeObject: `${TERM}lido00096`,
  /** Event type: Production. */
  production: `${TERM}lido00007`,
  /** Event type: Change of legal title, also labelled Acquisition. */
  changeOfLegalTitle: `${TERM}lido00001`,
  /** Record type: Item-level record. */
  itemLevelRecord: `${TERM}lido00141`,
  /** Record info set type: Metadata. */
  metadata: `${TERM}lido00913`,
  /** Repository set type: Current repository or location. */
  currentRepository: `${TERM}lido00475`,
  /** Work ID type: Accession number. */
  accessionNumber: `${TERM}lido00189`,
  /** Resource representation type: Provided representation. */
  providedRepresentation: `${TERM}lido00481`,
} as const;

export interface LidoOptions {
  /** The registry the records come from, as a CAIP-10 account ID: `eip155:11155111:0x10e1…`. */
  registry: string;
  /** The `PRV_ENTITY` kinds that become LIDO records; `["work"]` by default. */
  kinds?: readonly string[];
  /** The language of a record without `lang`; `en` by default. */
  lang?: string;
  /** The prefix for links to files, such as `https://ipfs.io/ipfs/`; `ipfs://` URIs by default. */
  gateway?: string;
  /**
   * The time the export describes; now by default. A custody whose `when` interval closed before
   * it is past, so it names no current repository.
   */
  asOf?: Date;
}

export interface LidoExport {
  /** The LIDO document: a `lido:lidoWrap` holding one `lido:lido` per record. */
  xml: string;
  /** The subject IDs of the entities exported, in document order. */
  subjects: string[];
  /**
   * The newest versions left out of every mapping, and why: deleted, sealed, withdrawn or
   * superseded, or disputed.
   */
  omitted: CatalogOmission[];
  /** Pinned references (`{registry, subject, version, digest}`) the export does not hold, and why. */
  unresolvedPins: { pin: string; reason: string }[];
}

const lido = (name: string): string => `lido:${name}`;

function identifier(name: string, value: string, type: string, source?: string): XmlElement {
  return el(lido(name), { "lido:type": type, "lido:source": source }, value);
}

function concept(
  name: string,
  conceptId: string | undefined,
  term: string | undefined,
  lang?: string,
): XmlElement {
  return el(
    lido(name),
    undefined,
    conceptId !== undefined && identifier("conceptID", conceptId, LIDO_TERMS.uri),
    term !== undefined && el(lido("term"), { "xml:lang": lang }, term),
  );
}

function appellations(name: string, map: unknown, fallback: string): XmlElement {
  const entries = langEntries(map);
  const values: XmlNode[] =
    entries.length === 0
      ? [el(lido("appellationValue"), undefined, fallback)]
      : entries.map(([l, v]) => el(lido("appellationValue"), { "xml:lang": l }, v));
  return el(lido(name), undefined, values);
}

/** The IDs of an agent or institution: URIs from its identifiers, then its subject ID. */
function agentIds(
  name: string,
  agent: CatalogRecord | undefined,
  ref: ProfileRef,
  registry: string,
): XmlElement[] {
  if (typeof ref === "string") return [identifier(name, ref, LIDO_TERMS.uri)];
  // A record in another registry, or one the export does not hold, keeps its registry and subject.
  if (agent === undefined)
    return isChainRef(ref)
      ? [identifier(name, ref.subject, LIDO_TERMS.local, ref.registry.toLowerCase())]
      : [];
  const out: XmlElement[] = [];
  for (const i of identifiers(agent)) {
    const uri = identifierUri(i.scheme, i.value);
    if (uri !== undefined) out.push(identifier(name, uri, LIDO_TERMS.uri));
  }
  out.push(identifier(name, agent.subjectId, LIDO_TERMS.local, registry));
  return out;
}

function legalBody(
  name: string,
  agent: CatalogRecord | undefined,
  ref: ProfileRef,
  ctx: Ctx,
  attrs?: Record<string, string>,
): XmlElement {
  return el(
    lido(name),
    attrs,
    agentIds("legalBodyID", agent, ref, ctx.registry),
    agent !== undefined
      ? appellations("legalBodyName", bodyOf(agent)["label"], agent.payload.subject.local_id)
      : typeof ref !== "string" && "local_id" in ref
        ? el(lido("legalBodyName"), undefined, el(lido("appellationValue"), undefined, ref.local_id))
        : undefined,
  );
}

interface Ctx {
  catalog: RecordCatalog;
  registry: string;
  gateway: string | undefined;
  asOf: Date;
}

interface Actor {
  ref: ProfileRef;
  agent: CatalogRecord | undefined;
  roles: string[];
  /** V1.2 vocabulary terms for the roles, such as Getty AAT URIs. */
  roleTerms: string[];
  /** Names the agent whatever the reference's form: `RecordCatalog.refKey`. */
  key: string;
}

function eventActor(a: Actor, ctx: Ctx, lang: string): XmlElement {
  const name = a.agent !== undefined ? labelOf(a.agent, lang) : typeof a.ref === "string" ? a.ref : "";
  return el(
    lido("eventActor"),
    undefined,
    el(
      lido("actorInRole"),
      undefined,
      el(
        lido("actor"),
        undefined,
        agentIds("actorID", a.agent, a.ref, ctx.registry),
        a.agent !== undefined
          ? appellations("nameActorSet", bodyOf(a.agent)["label"], name)
          : el(lido("nameActorSet"), undefined, el(lido("appellationValue"), undefined, name)),
      ),
      a.roles.map((role) => concept("roleActor", undefined, role)),
      a.roleTerms.map((uri) => concept("roleActor", uri, undefined)),
    ),
  );
}

/** A V1.2 list of vocabulary term URIs, such as `classified_as`; empty when absent or not a list. */
function terms(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((t): t is string => typeof t === "string") : [];
}

/** The distinct V1.2 terms that a body field holds across the records of one thing. */
function termsOf(things: CatalogRecord[], field: string): string[] {
  return [...new Set(things.flatMap((t) => terms(bodyOf(t)[field])))];
}

/** The production's materials and techniques (V1.2), as LIDO's `eventMaterialsTech`. */
function materialsTech(things: CatalogRecord[]): XmlElement | undefined {
  const term = (type: string) => (uri: string) =>
    el(lido("termMaterialsTech"), { "lido:type": type }, identifier("conceptID", uri, LIDO_TERMS.uri));
  const items = [
    ...termsOf(things, "materials").map(term("material")),
    ...termsOf(things, "techniques").map(term("technique")),
  ];
  return items.length === 0
    ? undefined
    : el(lido("eventMaterialsTech"), undefined, el(lido("materialsTech"), undefined, items));
}

/**
 * The display dates of an EDTF date: the date as its source wrote it, one per language, when a V1.3
 * record gives it (LIDO repeats `displayDate` for language variants only); otherwise the date itself.
 */
function displays(date: string, asRecorded: unknown): { text: string; lang?: string }[] {
  const recorded = langEntries(asRecorded);
  return recorded.length > 0 ? recorded.map(([lang, text]) => ({ text, lang })) : [{ text: date }];
}

function dateSet(
  display: readonly { text: string; lang?: string }[],
  range: { earliest?: string; latest?: string },
): XmlElement {
  return el(
    lido("eventDate"),
    undefined,
    display.map((d) => el(lido("displayDate"), { "xml:lang": d.lang }, d.text)),
    (range.earliest !== undefined || range.latest !== undefined) &&
      el(
        lido("date"),
        undefined,
        textEl(lido("earliestDate"), range.earliest),
        textEl(lido("latestDate"), range.latest),
      ),
  );
}

/** Creators from the entities' `body.created_by` and from `created_by` relations, merged by agent. */
function creators(things: CatalogRecord[], ctx: Ctx): Actor[] {
  const byKey = new Map<string, Actor>();
  const add = (
    ref: ProfileRef,
    from: CatalogRecord,
    role: string | undefined,
    roleTerms: string[] = [],
  ): void => {
    const key = ctx.catalog.refKey(ref, from);
    const seen = byKey.get(key) ?? {
      ref,
      agent: ctx.catalog.resolve(ref, from),
      roles: [],
      roleTerms: [],
      key,
    };
    if (role !== undefined && !seen.roles.includes(role)) seen.roles.push(role);
    for (const t of roleTerms) if (!seen.roleTerms.includes(t)) seen.roleTerms.push(t);
    byKey.set(key, seen);
  };
  for (const t of things) {
    for (const c of (bodyOf(t)["created_by"] as AgentRole[] | undefined) ?? [])
      add(c.agent, t, c.role, terms(c.role_classified_as));
    for (const rel of ctx.catalog.relations("created_by", "source", t)) {
      const target = bodyOf(rel)["target"] as ProfileRef;
      const qualifier = bodyOf(rel)["qualifier"] as { role?: unknown } | undefined;
      add(target, rel, typeof qualifier?.role === "string" ? qualifier.role : undefined);
    }
  }
  return [...byKey.values()];
}

/** A V1.3 decision's own date, `when`, as its earliest bound (or its latest, when open at the start). */
function whenKey(d: CatalogRecord): string | undefined {
  const when = bodyOf(d)["when"];
  if (typeof when !== "string") return undefined;
  // A UTC time keeps its time, to order against an `effective_at` on the same day.
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(when)) return when;
  const { earliest, latest } = edtfRange(when, isProfileV13(d.payload));
  return earliest ?? latest;
}

/** Orders two ISO 8601 dates or times by value, years before 0000 included. */
function compareDates(a: string, b: string): number {
  const parts = (s: string): [number, number, number, string] => {
    const m = /^(-?\d+)(?:-(\d{2}))?(?:-(\d{2}))?(.*)$/.exec(s);
    return m === null ? [0, 0, 0, s] : [Number(m[1]), Number(m[2] ?? 1), Number(m[3] ?? 1), m[4] ?? ""];
  };
  const [x, y] = [parts(a), parts(b)];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return (x[i] as number) < (y[i] as number) ? -1 : 1;
  return x[3] < y[3] ? -1 : x[3] > y[3] ? 1 : 0;
}

/**
 * A record's `effective_at`, when it is text. Every schema requires it, but the shape check
 * (`payloadShapeProblem`) lets a payload without it through, so a read never assumes it.
 */
function effectiveAt(r: CatalogRecord): string | undefined {
  const at: unknown = r.payload.effective_at;
  return typeof at === "string" ? at : undefined;
}

/**
 * `accession` decisions with outcome `accessioned` about any of the things, oldest first: by the
 * V1.3 `when` that dates a decision, and otherwise by `effective_at`. A decision dated by neither
 * comes last.
 */
function accessions(things: CatalogRecord[], ctx: Ctx): CatalogRecord[] {
  const set = new Set(things);
  return ctx.catalog
    .ofType("PRV_DECISION", ["accession"])
    .filter((d) => bodyOf(d)["outcome"] === "accessioned" && ctx.catalog.about(d).some((t) => set.has(t)))
    .sort((a, b) => {
      const [ka, kb] = [whenKey(a), whenKey(b)];
      const [da, db] = [ka ?? effectiveAt(a), kb ?? effectiveAt(b)];
      if (da === undefined || db === undefined) return da === db ? 0 : da === undefined ? 1 : -1;
      if (ka === undefined && kb === undefined) return da < db ? -1 : 1;
      return compareDates(da, db);
    });
}

function decidedBy(decision: CatalogRecord, ctx: Ctx): Actor[] {
  return ((bodyOf(decision)["decided_by"] as AgentRole[] | undefined) ?? []).map((d) => ({
    ref: d.agent,
    agent: ctx.catalog.resolve(d.agent, decision),
    roles: [d.role],
    roleTerms: terms(d.role_classified_as),
    key: ctx.catalog.refKey(d.agent, decision),
  }));
}

function eventWrap(
  things: CatalogRecord[],
  work: CatalogRecord,
  ctx: Ctx,
  lang: string,
): XmlElement | undefined {
  const sets: XmlElement[] = [];
  const made = creators(things, ctx);
  const date = bodyOf(work)["date"] as string | undefined;
  const madeOf = materialsTech(things);
  if (made.length > 0 || date !== undefined || madeOf !== undefined) {
    sets.push(
      el(
        lido("eventSet"),
        undefined,
        el(
          lido("event"),
          undefined,
          concept("eventType", LIDO_TERMS.production, "Production", "en"),
          made.map((a) => eventActor(a, ctx, lang)),
          date !== undefined &&
            dateSet(
              displays(date, bodyOf(work)["date_as_recorded"]),
              edtfRange(date, isProfileV13(work.payload)),
            ),
          madeOf,
        ),
      ),
    );
  }
  for (const d of accessions(things, ctx)) {
    // V1.3: `when` dates the decision itself, from any year; `effective_at` is then when the record
    // of it takes effect. A decision with neither has no event: every schema requires
    // `effective_at`, and the shape check lets a payload without it through.
    const when = bodyOf(d)["when"];
    const at = effectiveAt(d);
    if (typeof when !== "string" && at === undefined) continue;
    const date =
      typeof when === "string"
        ? dateSet(displays(when, bodyOf(d)["when_as_recorded"]), edtfRange(when, isProfileV13(d.payload)))
        : at !== undefined
          ? dateSet([{ text: at }], { earliest: at.slice(0, 10), latest: at.slice(0, 10) })
          : undefined;
    sets.push(
      el(
        lido("eventSet"),
        undefined,
        el(
          lido("event"),
          undefined,
          identifier("eventID", d.subjectId, LIDO_TERMS.local, ctx.registry),
          concept("eventType", LIDO_TERMS.changeOfLegalTitle, "Change of legal title", "en"),
          decidedBy(d, ctx).map((a) => eventActor(a, ctx, lang)),
          date,
          langEntries(bodyOf(d)["text"]).map(([l, v]) =>
            el(
              lido("eventDescriptionSet"),
              undefined,
              el(lido("descriptiveNoteValue"), { "xml:lang": l }, v),
            ),
          ),
        ),
      ),
    );
  }
  return sets.length === 0 ? undefined : el(lido("eventWrap"), undefined, sets);
}

/**
 * The holder that the newest current `held_by` relation from any of the things names: the record's
 * dated custody statement. A custody whose `when` closed before the export's `asOf` is past, so it
 * names no repository, however late it was published. An accession decision says who decided, at
 * the time it took effect, and so names no current holder.
 */
function custodian(things: CatalogRecord[], ctx: Ctx): Actor | undefined {
  const rels = things
    .flatMap((t) => ctx.catalog.relations("held_by", "source", t))
    .filter((rel) => edgeHoldsAt(bodyOf(rel)["when"], ctx.asOf))
    .sort((a, b) =>
      a.payload.effective_at > b.payload.effective_at
        ? -1
        : a.payload.effective_at < b.payload.effective_at
          ? 1
          : 0,
    );
  for (const rel of rels) {
    const ref = bodyOf(rel)["target"] as ProfileRef | undefined;
    if (ref === undefined) continue;
    return {
      ref,
      agent: ctx.catalog.resolve(ref, rel),
      roles: [],
      roleTerms: [],
      key: ctx.catalog.refKey(ref, rel),
    };
  }
  return undefined;
}

function repositoryWrap(things: CatalogRecord[], ctx: Ctx): XmlElement | undefined {
  const numbers = [
    ...new Set(
      things.flatMap((t) =>
        identifiers(t)
          .filter((i) => i.scheme === "accession_number")
          .map((i) => i.value),
      ),
    ),
  ];
  const holder = custodian(things, ctx);
  if (numbers.length === 0 && holder === undefined) return undefined;
  // Only a custody statement makes the set the current repository; accession numbers alone name the
  // object as the accessioning institution numbered it.
  return el(
    lido("repositoryWrap"),
    undefined,
    el(
      lido("repositorySet"),
      holder === undefined ? undefined : { "lido:type": LIDO_TERMS.currentRepository },
      holder !== undefined && legalBody("repositoryName", holder.agent, holder.ref, ctx),
      numbers.map((n) => el(lido("workID"), { "lido:type": LIDO_TERMS.accessionNumber }, n)),
    ),
  );
}

function rightsWorkWrap(things: CatalogRecord[], ctx: Ctx): XmlElement | undefined {
  const set = new Set(things);
  const rights = ctx.catalog.ofType("PRV_RIGHTS").filter((r) => ctx.catalog.about(r).some((t) => set.has(t)));
  if (rights.length === 0) return undefined;
  return el(
    lido("rightsWorkWrap"),
    undefined,
    rights.map((r) => {
      const b = bodyOf(r);
      // A licence the record cites: an object with a string name. Anything else, such as null in a
      // payload that never passed the schema, is no licence, so the set still says kind and status.
      const cited = b["licence"] as { name?: unknown; uri?: unknown } | null | undefined;
      const licence =
        typeof cited === "object" && cited !== null && typeof cited.name === "string"
          ? { name: cited.name, uri: typeof cited.uri === "string" ? cited.uri : undefined }
          : undefined;
      const valid = b["valid"] as string | undefined;
      const range = valid === undefined ? undefined : edtfRange(valid, isProfileV13(r.payload));
      const words = (s: string): string => s.replace(/_/g, " ");
      const kind = String(r.payload.kind);
      // Every PRV_RIGHTS schema requires status, but a payload that breaks its schema can still
      // match its digest; a missing status is left out of the term.
      const status = typeof b["status"] === "string" ? b["status"] : undefined;
      // A licence record is named by the licence it cites, with the licence URI, and says its status
      // unless the licence is granted in full. Any other statement, such as a restriction or a
      // takedown that cites a licence, names its kind and status first and takes no licence URI,
      // so it never reads as the licence.
      const isLicence = kind === "licence" && licence !== undefined;
      const granted = status === "licensed" || status === "public_domain";
      // V1.3: the cultural protocol a record cites, with its address and its labels.
      const followed = b["protocol"] as
        { name?: unknown; uri?: unknown; labels?: unknown } | null | undefined;
      const labels = Array.isArray(followed?.labels)
        ? (followed.labels as unknown[]).filter((l): l is string => typeof l === "string")
        : [];
      const protocol =
        typeof followed === "object" && followed !== null && typeof followed.name === "string"
          ? [
              `protocol: ${followed.name}${typeof followed.uri === "string" ? ` (${followed.uri})` : ""}`,
              ...(labels.length > 0 ? [`labels: ${labels.join(", ")}`] : []),
            ]
          : [];
      return el(
        lido("rightsWorkSet"),
        undefined,
        // One untyped rightsType per set, as LIDO 1.1's Schematron requires; its term also names the
        // use the statement covers, so it does not read as a grant over every use of the work.
        concept(
          "rightsType",
          isLicence ? licence.uri : undefined,
          [
            isLicence
              ? licence.name
              : status === undefined
                ? words(kind)
                : `${words(kind)}: ${words(status)}`,
            isLicence && !granted && status !== undefined ? `status: ${words(status)}` : undefined,
            !isLicence && licence !== undefined ? `licence: ${licence.name}` : undefined,
            ...protocol,
            typeof b["scope"] === "string" ? `scope: ${words(b["scope"])}` : undefined,
          ]
            .filter((t) => t !== undefined)
            .join("; "),
        ),
        range !== undefined &&
          el(
            lido("rightsDate"),
            undefined,
            textEl(lido("earliestDate"), range.earliest),
            textEl(lido("latestDate"), range.latest),
          ),
        ((b["holders"] as AgentRole[] | undefined) ?? []).map((h) =>
          legalBody("rightsHolder", ctx.catalog.resolve(h.agent, r), h.agent, ctx),
        ),
      );
    }),
  );
}

interface Resource {
  content: ContentRef;
  role: string;
}

/** Files of the things themselves, then of entities a `documents` relation ties to them. */
function resources(things: CatalogRecord[], ctx: Ctx): Resource[] {
  const out = new Map<string, Resource>();
  const take = (entity: CatalogRecord): void => {
    for (const m of (bodyOf(entity)["media"] as { role: string; content: ContentRef }[] | undefined) ?? [])
      if (!out.has(m.content.cid)) out.set(m.content.cid, { content: m.content, role: m.role });
  };
  for (const t of things) take(t);
  for (const t of things)
    for (const rel of ctx.catalog.relations("documents", "target", t)) {
      const source = ctx.catalog.resolve(bodyOf(rel)["source"] as ProfileRef, rel);
      if (source !== undefined && source.payload.record_type === "PRV_ENTITY") take(source);
    }
  return [...out.values()];
}

function resourceWrap(things: CatalogRecord[], ctx: Ctx): XmlElement | undefined {
  const list = resources(things, ctx);
  if (list.length === 0) return undefined;
  return el(
    lido("resourceWrap"),
    undefined,
    list.map((r) =>
      el(
        lido("resourceSet"),
        undefined,
        identifier("resourceID", r.content.cid, LIDO_TERMS.local, "IPFS CID"),
        el(
          lido("resourceRepresentation"),
          { "lido:type": LIDO_TERMS.providedRepresentation },
          el(
            lido("linkResource"),
            { "lido:formatResource": r.content.media_type },
            ipfsLink(r.content.cid, ctx.gateway),
          ),
        ),
        concept("resourceType", undefined, r.content.media_type.split("/")[0], "en"),
        concept("resourceRelType", undefined, r.role),
      ),
    ),
  );
}

function lidoRecord(work: CatalogRecord, ctx: Ctx, defaultLang: string): XmlElement {
  const p = work.payload;
  const lang = p.lang ?? defaultLang;
  const things = ctx.catalog.sameThing(work);
  const ids = new Map<string, { scheme: string; value: string }>();
  for (const t of things) for (const i of identifiers(t)) ids.set(`${i.scheme} ${i.value}`, i);
  // The Counterparty assets the things name, by name, as the token index reads them (`entityTokens`).
  const counterparty = new Set(
    things.flatMap((t) =>
      entityTokens(t.payload)
        .filter((k) => k.startsWith("counterparty:"))
        .map((k) => k.slice("counterparty:".length)),
    ),
  );
  const published: XmlElement[] = [];
  const workTypes: XmlElement[] = [];
  for (const i of ids.values()) {
    if (i.scheme === "accession_number") continue;
    if (i.scheme === "aat") {
      workTypes.push(concept("objectWorkType", identifierUri(i.scheme, i.value), undefined));
      continue;
    }
    const uri = identifierUri(i.scheme, i.value);
    if (uri !== undefined) published.push(identifier("objectPublishedID", uri, LIDO_TERMS.uri));
    else if (i.scheme === "caip19")
      published.push(identifier("objectPublishedID", i.value, LIDO_TERMS.local, "CAIP-19"));
    // A `counterparty` identifier whose value is a Counterparty asset's name.
    else if (i.scheme === "counterparty" && counterparty.has(i.value))
      published.push(identifier("objectPublishedID", i.value, LIDO_TERMS.local, "Counterparty"));
  }
  // V1.2: the institution's own classification of the work.
  for (const uri of termsOf(things, "classified_as"))
    workTypes.push(concept("objectWorkType", uri, undefined));
  if (workTypes.length === 0) workTypes.push(concept("objectWorkType", undefined, p.kind));
  const asserted = p.assertion?.asserted_by?.[0];
  const source = asserted === undefined ? undefined : ctx.catalog.resolve(asserted.agent, work);
  return el(
    lido("lido"),
    undefined,
    identifier("lidoRecID", work.subjectId, LIDO_TERMS.local, ctx.registry),
    published,
    concept("category", LIDO_TERMS.humanMadeObject, "Human-made object", "en"),
    el(
      lido("descriptiveMetadata"),
      { "xml:lang": lang },
      el(lido("objectClassificationWrap"), undefined, el(lido("objectWorkTypeWrap"), undefined, workTypes)),
      el(
        lido("objectIdentificationWrap"),
        undefined,
        el(lido("titleWrap"), undefined, appellations("titleSet", bodyOf(work)["label"], p.subject.local_id)),
        repositoryWrap(things, ctx),
        langEntries(bodyOf(work)["description"]).length > 0 &&
          el(
            lido("objectDescriptionWrap"),
            undefined,
            el(
              lido("objectDescriptionSet"),
              undefined,
              langEntries(bodyOf(work)["description"]).map(([l, v]) =>
                el(lido("descriptiveNoteValue"), { "xml:lang": l }, v),
              ),
            ),
          ),
      ),
      eventWrap(things, work, ctx, lang),
    ),
    el(
      lido("administrativeMetadata"),
      { "xml:lang": lang },
      rightsWorkWrap(things, ctx),
      el(
        lido("recordWrap"),
        undefined,
        identifier("recordID", work.subjectId, LIDO_TERMS.local, ctx.registry),
        concept("recordType", LIDO_TERMS.itemLevelRecord, "Item-level record", "en"),
        asserted !== undefined
          ? legalBody("recordSource", source, asserted.agent, ctx)
          : el(
              lido("recordSource"),
              undefined,
              identifier("legalBodyID", ctx.registry, LIDO_TERMS.local, "CAIP-10"),
            ),
        work.cid !== undefined &&
          el(
            lido("recordInfoSet"),
            { "lido:type": LIDO_TERMS.metadata },
            identifier("recordInfoID", `${work.subjectId}/${work.version}`, LIDO_TERMS.local, ctx.registry),
            el(
              lido("recordInfoLink"),
              { "lido:formatResource": "application/json" },
              ipfsLink(work.cid, ctx.gateway),
            ),
            textEl(
              lido("recordMetadataDate"),
              work.publishedAt !== undefined ? isoTime(work.publishedAt) : p.effective_at,
            ),
          ),
      ),
      resourceWrap(things, ctx),
    ),
  );
}

/**
 * Writes LIDO 1.1 for the current entities of the given kinds: one `lido:lido` per entity, in the
 * order the records were given, inside one `lido:lidoWrap`.
 *
 * Each record reads the entity and the other entities that share its CAIP-19 token or accession
 * number, the `created_by` and `documents` relations that name them, the `accession` decisions about
 * them and the `PRV_RIGHTS` records about them. The caller checks each payload against the
 * registry's digest first; this function reads no chain and fetches nothing.
 */
export function toLido(records: readonly CatalogRecord[], options: LidoOptions): LidoExport {
  const catalog = new RecordCatalog(records, options.registry);
  const asOf = options.asOf ?? new Date();
  if (Number.isNaN(asOf.getTime())) throw new Error("asOf must be a valid Date");
  const ctx: Ctx = { catalog, registry: catalog.registry, gateway: options.gateway, asOf };
  const works = catalog.ofType("PRV_ENTITY", options.kinds ?? ["work"]);
  const root = el(
    lido("lidoWrap"),
    {
      "xmlns:lido": LIDO_NAMESPACE,
      "xmlns:xsi": "http://www.w3.org/2001/XMLSchema-instance",
      "xsi:schemaLocation": `${LIDO_NAMESPACE} ${LIDO_SCHEMA_LOCATION}`,
    },
    works.map((w) => lidoRecord(w, ctx, options.lang ?? "en")),
  );
  return {
    xml: xmlDocument(root),
    subjects: works.map((w) => w.subjectId),
    omitted: catalog.omitted(),
    unresolvedPins: catalog.unresolvedPins(),
  };
}

export type { CatalogRecord, ContentRef, LangMap, ProfileRecord, ProfileRef } from "./recordCatalog";
