// Copied from 6529-Collections/6529-provenance-app src/linkedArt/index.ts at commit 5b69eeb4e4fb50fc60f36e447ff03636c0543d16.
// Do not edit here: change the package and run ops/scripts/sync-provenance-core.mjs.
// Replaced by @6529-collections/provenance-core from npm once that is published.
// SPDX-License-Identifier: Apache-2.0
/**
 * Linked Art export of profile V1.1 to V1.3 records. Optional: import it from
 * `@6529-collections/provenance-core/linked-art`; the main entry point does not load it.
 *
 * `exportLinkedArt` maps the records of a release, or any set of verified versions of one registry,
 * to Linked Art JSON-LD documents (https://linked.art/), one per subject, plus one DigitalObject per
 * file that carries a text or shows a work. It works on the set rather than one record at a time
 * because Linked Art puts some facts on the other end of an edge from the profile: a set's members
 * say `member_of`, a relation becomes a property of its source, a file says what it carries or
 * shows. Each document keeps to the shapes the Linked Art API 1.0 class schemas allow
 * (docs/standards/linked-art.md#validation). The mapper reads no network and checks no digest; the
 * caller verifies each payload first.
 */
import { lookupText } from "../lang";
import { mayBePublic, mayBeStated, payloadShapeProblem } from "../payloadShape";
import { profileSubjectId, profileSubjectProblem, subjectDerives, subjectHashMatches } from "../subjectId";
import { pinMatchesDigest } from "../pin";
import { edgeHoldsAt, identifierUri } from "../recordCatalog";
import { EXPORT_PROFILES, isProfileV13 } from "../profileVersions";
import { entityTokens, identifierTokenKey } from "../tokenKeys";
import { edtfToTimeSpan, instantTimeSpan } from "./edtf";
import type {
  AgentRole,
  ContentRef,
  LangMap,
  LinkedArtExport,
  LinkedArtNode,
  LinkedArtNote,
  LinkedArtOptions,
  LinkedArtSkip,
  ProfileRef,
  ProfileVersion,
} from "./types";
import { AAT, DEFAULT_TERM_BASE, language, statementType, type LinkedArtType } from "./vocab";

export * from "./types";
export { edtfToTimeSpan, instantTimeSpan, type LinkedArtTimeSpan } from "./edtf";
export { AAT, DEFAULT_TERM_BASE, language, type LinkedArtLanguage, type LinkedArtType } from "./vocab";

export const LINKED_ART_CONTEXT = "https://linked.art/ns/v1/linked-art.json";
/**
 * The profile versions the export maps. V1.2 adds vocabulary terms, which it carries, and V1.3 a
 * decision's own date, dates as recorded, a price paid, Counterparty assets and two rights kinds.
 */
export const LINKED_ART_PROFILES: readonly string[] = EXPORT_PROFILES;
const PROFILE_SET: ReadonlySet<string> = new Set(LINKED_ART_PROFILES);

export type LinkedArtClass =
  | "HumanMadeObject"
  | "DigitalObject"
  | "VisualItem"
  | "LinguisticObject"
  | "PropositionalObject"
  | "Person"
  | "Group"
  | "Place"
  | "Set"
  | "Activity";

// The path segment of each class's documents, after the Linked Art API's endpoint names.
const SEGMENT: Readonly<Record<LinkedArtClass, string>> = {
  HumanMadeObject: "object",
  DigitalObject: "digital",
  VisualItem: "visual",
  LinguisticObject: "text",
  PropositionalObject: "work",
  Person: "person",
  Group: "group",
  Place: "place",
  Set: "set",
  Activity: "event",
};

export { profileSubjectId } from "../subjectId";

/**
 * The Linked Art class a `PRV_ENTITY` kind maps to. A `work` is the artwork as visual content, a
 * VisualItem, whatever carries it. An `object`, `edition`, `component` or `token` that carries a
 * CAIP-19 token identifier is a DigitalObject; without one it is a HumanMadeObject.
 */
export function entityClass(kind: string, hasToken: boolean): LinkedArtClass | undefined {
  switch (kind) {
    case "work":
      return "VisualItem";
    case "object":
    case "edition":
    case "component":
      return hasToken ? "DigitalObject" : "HumanMadeObject";
    case "token":
    case "digital_object":
    case "environment":
      return "DigitalObject";
    case "physical_tag":
      return "HumanMadeObject";
    case "agent":
      return "Person";
    case "group":
      return "Group";
    case "place":
      return "Place";
    case "collection":
    case "set":
    case "program":
      return "Set";
    case "exhibition":
      return "PropositionalObject";
    case "publication":
      return "LinguisticObject";
    default:
      return undefined;
  }
}

// Event kinds that can transfer title: an Acquisition inside Linked Art's Provenance Activity. A
// decision never does: it names who decided, not who gave or received title, and its outcome can be
// a refusal.
const TITLE_EVENTS = new Set(["sale", "transfer"]);
// Roles that name the maker of a thing; any other role becomes a classified part of the creation.
const MAKER_ROLES = new Set(["artist", "creator", "author", "originator", "maker"]);
const FROM_ROLES = new Set(["seller", "from", "donor", "transferor", "previous_owner"]);
const TO_ROLES = new Set(["buyer", "to", "recipient", "transferee", "new_owner"]);
// Classes that have a creation activity, and whether it is a Production or a Creation.
const CREATED: Partial<Record<LinkedArtClass, "Production" | "Creation">> = {
  HumanMadeObject: "Production",
  DigitalObject: "Creation",
  VisualItem: "Creation",
  LinguisticObject: "Creation",
  PropositionalObject: "Creation",
  Set: "Creation",
};
const CARRIERS = new Set<LinkedArtClass>(["HumanMadeObject", "DigitalObject"]);
// The classes an Activity's `used_specific_object` takes in the Linked Art API; anything else an
// activity concerns goes in `influenced_by`, CIDOC CRM's P15, of which P16 is a narrower form.
const USED_OBJECT = new Set<LinkedArtClass>(["HumanMadeObject", "Set"]);
// The classes whose API schema gives `part_of` one whole rather than a list.
const SINGLE_WHOLE = new Set<LinkedArtClass>(["HumanMadeObject", "DigitalObject", "Activity"]);
// The classes whose API schema has `subject_to`; the rest carry a rights statement as text.
const RIGHTS_HOLDERS = new Set<LinkedArtClass>(["VisualItem", "LinguisticObject"]);
// V1.3 rights kinds a Right is named and classified by.
const KINDS_NAMED = new Set(["moral_rights", "cultural_protocol"]);
// The schemes whose ID names a vocabulary URI, written as an `equivalent` when it does. A VIAF number
// or a DOI stays an Identifier.
const EQUIVALENT_SCHEMES: ReadonlySet<string> = new Set(["ulan", "aat", "tgn", "wikidata"]);
// The profile terms the JSON-LD page defines, at their own anchors (profile/docs/json-ld.md#terms).
const JSON_LD = "json-ld.md#";
// The classes whose API schema has `representation`.
const REPRESENTED = new Set<LinkedArtClass>([
  "HumanMadeObject",
  "DigitalObject",
  "LinguisticObject",
  "Person",
  "Group",
  "Place",
  "Set",
  "Activity",
]);

interface Entry {
  v: ProfileVersion;
  cls: LinkedArtClass;
  doc: LinkedArtNode;
  /** Versions whose statements this document carries, in addition to its own. */
  cited: ProfileVersion[];
}

// A CAIP-10 account ID: namespace, chain reference and account address.
const CAIP10 = /^[-a-z0-9]{3,8}:[-_a-zA-Z0-9]{1,32}:[-.%a-zA-Z0-9]{1,128}$/;
// An eip155 address is hex, which reads the same in any case; other namespaces keep theirs.
const accountKey = (account: string): string =>
  account.startsWith("eip155:") ? account.toLowerCase() : account;
const keyOf = (registry: string, subjectId: string): string =>
  `${registry.toLowerCase()}|${subjectId.toLowerCase()}`;
const words = (token: string): string => token.replace(/_/g, " ");

/** A V1.2 list of vocabulary term URIs, such as `classified_as`; empty when absent or not a list. */
const terms = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((t): t is string => typeof t === "string") : [];
const isObject = (x: unknown): x is Record<string, unknown> =>
  typeof x === "object" && x !== null && !Array.isArray(x);
const asLangMap = (x: unknown): LangMap | undefined => (isObject(x) ? (x as LangMap) : undefined);
const asArray = <T>(x: unknown): T[] => (Array.isArray(x) ? (x as T[]) : []);

/** Maps verified profile V1.1 versions to Linked Art. See the module comment. */
export function exportLinkedArt(
  versions: readonly ProfileVersion[],
  options: LinkedArtOptions,
): LinkedArtExport {
  return new Exporter(options).run(versions);
}

class Exporter {
  private readonly base: string;
  private readonly termBase: string;
  private readonly url: (cid: string) => string;
  private readonly asOf: Date;
  private readonly entries = new Map<string, Entry>();
  /** Person and Group documents by each account their records list as a `caip10` identifier. */
  private readonly accounts = new Map<string, Entry[]>();
  /**
   * The CAIP-19 tokens and CAIP-10 accounts that entities whose payloads lack the profile's types,
   * or whose subjects break the profile's rules, name (`holdUnread`). Such a record maps to
   * nothing, but a rule that links a token or an account to the one record that names it does not
   * link one of these.
   */
  private readonly unreadTokens = new Set<string>();
  private readonly unreadAccounts = new Set<string>();
  /** DigitalObject documents for the files that carry a text or show a work, by id. */
  private readonly files = new Map<string, LinkedArtNode>();
  private readonly skipped: LinkedArtSkip[] = [];
  private readonly notes: LinkedArtNote[] = [];

  constructor(options: LinkedArtOptions) {
    this.base = options.baseUri;
    this.termBase = options.termBase ?? DEFAULT_TERM_BASE;
    this.url = options.contentUrl ?? ((cid) => `ipfs://${cid}`);
    this.asOf = options.asOf ?? new Date();
    if (Number.isNaN(this.asOf.getTime())) throw new Error("asOf must be a valid Date");
  }

  run(input: readonly ProfileVersion[]): LinkedArtExport {
    const registries = new Set(input.map((v) => v.registry.toLowerCase()));
    if (registries.size > 1)
      throw new RangeError(
        `exportLinkedArt maps one registry at a time, under its own base URI; the versions come from ${registries.size}: ${[...registries].join(", ")}`,
      );
    const versions = [...input].sort(
      (a, b) =>
        a.registry.toLowerCase().localeCompare(b.registry.toLowerCase()) ||
        a.subjectId.toLowerCase().localeCompare(b.subjectId.toLowerCase()) ||
        a.version - b.version,
    );
    // The latest version of each subject speaks for it.
    const latest = new Map<string, ProfileVersion>();
    for (const v of versions) {
      const k = keyOf(v.registry, v.subjectId);
      const prev = latest.get(k);
      if (prev) this.skip(prev, `version ${v.version} of the same subject is in the export`);
      latest.set(k, v);
    }
    const applied: ProfileVersion[] = [];
    for (const v of latest.values()) {
      const why = this.unusable(v);
      if (why) {
        this.skip(v, why);
        this.holdUnread(v);
        continue;
      }
      const family = v.payload.record_type;
      if (family === "PRV_RELATION" || family === "PRV_RIGHTS" || family === "PRV_OBSERVATION")
        applied.push(v);
      else this.create(v);
    }
    for (const e of this.entries.values()) this.indexAccounts(e);
    for (const e of this.entries.values()) this.fill(e);
    for (const e of this.entries.values()) this.linkMembers(e);
    this.linkCarriers();
    for (const v of applied) this.apply(v);
    return this.finish();
  }

  // --- Which versions can be mapped ---------------------------------------------------------

  private unusable(v: ProfileVersion): string | undefined {
    const p = v.payload;
    if (!isObject(p) || !isObject(p.subject) || typeof p.record_type !== "string")
      return "the payload is not a profile record";
    // Every value the export copies must have the profile's type: an object where text belongs
    // could carry JSON-LD keywords such as `@context` into a document.
    const shape = payloadShapeProblem(p);
    if (shape !== undefined) return shape;
    if (!LINKED_ART_PROFILES.includes(String(p.profile)))
      return `profile ${String(p.profile)} is not mapped; only ${LINKED_ART_PROFILES.slice(0, -1).join(", ")} and ${LINKED_ART_PROFILES.at(-1)!} are`;
    if (p.visibility !== "public" || !isObject(p.body)) return "a sealed record has no public body to map";
    if (p.status !== "active") return `status ${p.status}: the institution no longer states it as current`;
    const mode = isObject(p["assertion"]) ? p["assertion"]["mode"] : undefined;
    if (mode === "disputed")
      return "assertion mode disputed: the institution records the claim and disputes it";
    const derived = profileSubjectId(p.subject.ns, p.record_type, p.subject.local_id);
    if (derived.toLowerCase() !== v.subjectId.toLowerCase())
      return `the payload's subject derives ${derived}, not the version's subject ID`;
    // Two subjects outside these rules can build one preimage, so such a payload could stand in for
    // another record (`subjectDerives`).
    const problem = profileSubjectProblem(p.subject.ns, p.record_type, p.subject.local_id);
    if (problem !== undefined) return `the payload's subject breaks the profile's rules: ${problem}`;
    if (p.record_type === "PRV_REGISTRY")
      return "a registry declaration describes the registry, not a collection";
    if (p.record_type === "PRV_ATTESTATION") return "signed attestations are not mapped";
    return undefined;
  }

  /**
   * Holds the tokens and accounts of a latest version whose payload lacks the profile's types, or
   * whose subject breaks the profile's rules, when it may still be a public, active `PRV_ENTITY` of
   * the subject it hashes to (`subjectHashMatches`), with the record type in any case, as the hash
   * reads it. Its kind decides which: a work's tokens and an agent's or group's accounts, both when
   * the kind is not text. Only `identifiers` entries whose scheme and value are text are read, and a
   * token is keyed as the token index keys it (`identifierTokenKey`).
   */
  private holdUnread(v: ProfileVersion): void {
    const p: unknown = v.payload;
    if (!isObject(p)) return;
    // A payload with the profile's types and a subject in the rules was left out for a reason its
    // fields state, such as its status, and holds nothing.
    if (payloadShapeProblem(p) === undefined && subjectDerives(p["subject"], p["record_type"], v.subjectId))
      return;
    if (!subjectHashMatches(p["subject"], p["record_type"], v.subjectId)) return;
    // The subject ID's preimage lowercases the record type, so `PRV_Entity` names this subject too.
    if ((p["record_type"] as string).replace(/[a-z]+/g, (run) => run.toUpperCase()) !== "PRV_ENTITY") return;
    if (!mayBeStated(p) || !mayBePublic(p, PROFILE_SET)) return;
    const kind = p["kind"];
    const cls = typeof kind === "string" ? entityClass(kind, true) : undefined;
    const work = typeof kind !== "string" || cls === "VisualItem";
    const agent = typeof kind !== "string" || cls === "Person" || cls === "Group";
    for (const id of asArray<unknown>((p["body"] as Record<string, unknown>)["identifiers"])) {
      if (!isObject(id) || typeof id["value"] !== "string") continue;
      const token = work ? identifierTokenKey(id["scheme"], id["value"]) : undefined;
      if (token !== undefined) this.unreadTokens.add(token);
      if (id["scheme"] === "caip10" && agent && CAIP10.test(id["value"]))
        this.unreadAccounts.add(accountKey(id["value"]));
    }
  }

  private skip(v: ProfileVersion, reason: string): void {
    this.skipped.push({ registry: v.registry, subjectId: v.subjectId, version: v.version, reason });
  }

  private note(v: ProfileVersion, note: string): void {
    this.notes.push({ subjectId: v.subjectId, version: v.version, note });
  }

  // --- Terms, names, statements and references ----------------------------------------------

  private term(path: string, label: string): LinkedArtType {
    return { id: `${this.termBase}${path}`, type: "Type", _label: label };
  }

  private kindTerm(family: string, kind: string): LinkedArtType {
    return this.term(`families/${family}.md#kind-${kind}`, words(kind));
  }

  private roleTerm(family: string, role: string): LinkedArtType {
    return this.term(`families/${family}.md#role-${role}`, words(role));
  }

  private label(map: LangMap | undefined, lang: unknown, fallback: string): string {
    // `lang` is required, but a payload that never passed the schema may lack it; read it as `en`,
    // as LIDO and PREMIS do, so one such payload does not stop the whole document.
    return lookupText(map, typeof lang === "string" ? lang : "en") ?? fallback;
  }

  private names(map: LangMap | undefined): LinkedArtNode[] {
    return textEntries(map).map(([tag, content]) => ({
      type: "Name",
      classified_as: [AAT.primaryName],
      content,
      language: [language(tag)],
    }));
  }

  private statements(map: LangMap | undefined, type: LinkedArtType): LinkedArtNode[] {
    return textEntries(map).map(([tag, content]) => ({
      type: "LinguisticObject",
      classified_as: [statementType(type)],
      content,
      language: [language(tag)],
    }));
  }

  private refTo(e: Entry): LinkedArtNode {
    return { id: e.doc["id"], type: e.cls, _label: e.doc["_label"] };
  }

  /**
   * The document a reference names. A subject reference, or a record reference without a version,
   * means the subject's current version: its document. A pinned reference, with `version` and
   * `digest`, names one statement: it resolves only when the export maps that very version and its
   * digest equals the pin's.
   */
  private entryFor(ref: ProfileRef, from: ProfileVersion): Entry | undefined {
    return this.lookup(ref, from).entry;
  }

  /** Indexes a person's or group's `caip10` identifiers, the accounts its record says it holds. */
  private indexAccounts(e: Entry): void {
    if (e.cls !== "Person" && e.cls !== "Group") return;
    for (const id of asArray<{ scheme?: unknown; value?: unknown }>(e.v.payload.body?.["identifiers"])) {
      if (id.scheme !== "caip10" || typeof id.value !== "string" || !CAIP10.test(id.value)) continue;
      const key = accountKey(id.value);
      const holders = this.accounts.get(key) ?? [];
      if (!holders.includes(e)) this.accounts.set(key, [...holders, e]);
    }
  }

  private lookup(ref: ProfileRef, from: ProfileVersion): { entry?: Entry; why?: string } {
    // An account, such as the Safe a token went to, names the one person or group whose record
    // lists it as a `caip10` identifier.
    if (typeof ref === "string" && CAIP10.test(ref)) {
      const account = accountKey(ref);
      const holders = this.accounts.get(account) ?? [];
      // An agent record the export cannot read that lists the account may be the one it names.
      const unread = this.unreadAccounts.has(account);
      if (holders.length === 1 && !unread) return { entry: holders[0]! };
      return {
        why:
          holders.length > 1
            ? `is an account that ${holders.length} agent records list as a caip10 identifier`
            : holders.length === 1
              ? "is an account that an agent record the export cannot map also lists as a caip10 identifier"
              : "is an account that no agent record in the export lists as a caip10 identifier",
      };
    }
    if (typeof ref !== "object" || ref === null) return { why: "is not a record in the export" };
    if ("local_id" in ref) {
      const ns = ref.ns ?? from.payload.subject.ns;
      const entry = this.entries.get(
        keyOf(from.registry, profileSubjectId(ns, ref.record_type, ref.local_id)),
      );
      return entry ? { entry } : { why: "is not a record in the export" };
    }
    const entry = this.entries.get(keyOf(ref.registry, ref.subject));
    if (ref.version === undefined && ref.digest === undefined)
      return entry ? { entry } : { why: "is not a record in the export" };
    if (ref.version === undefined || ref.digest === undefined)
      return { why: "pins a version without both version and digest" };
    if (!entry || entry.v.version !== ref.version)
      return { why: `pins version ${ref.version}, which the export does not map` };
    if (entry.v.digest === undefined)
      return { why: "pins a digest the export was not given, so it is not checked" };
    if (!pinMatchesDigest(ref.digest, entry.v.digest, entry.v.digestAlgorithm))
      return { why: "pins a digest or hash algorithm that differs from the version's" };
    return { entry };
  }

  private resolve(ref: ProfileRef, from: ProfileVersion, field: string): Entry | undefined {
    const { entry, why } = this.lookup(ref, from);
    if (!entry) this.note(from, `${field}: ${describe(ref)} ${why}`);
    return entry;
  }

  private content(c: ContentRef): LinkedArtNode {
    return {
      type: "DigitalObject",
      format: c.media_type,
      access_point: [{ id: this.url(c.cid), type: "DigitalObject" }],
    };
  }

  // --- Documents ----------------------------------------------------------------------------

  private create(v: ProfileVersion): void {
    const p = v.payload;
    const body = p.body ?? {};
    let cls: LinkedArtClass | undefined;
    if (p.record_type === "PRV_ENTITY") {
      cls = entityClass(p.kind, entityTokens(p).length > 0);
    } else if (p.record_type === "PRV_DOCUMENT") cls = "LinguisticObject";
    else if (p.record_type === "PRV_DECISION" || p.record_type === "PRV_EVENT") cls = "Activity";
    if (!cls) {
      this.skip(v, `${p.record_type} kind ${p.kind} has no Linked Art class here`);
      return;
    }
    const titleMap = asLangMap(body["label"]) ?? asLangMap(body["title"]);
    const doc: LinkedArtNode = {
      "@context": LINKED_ART_CONTEXT,
      id: `${this.base}${SEGMENT[cls]}/${v.subjectId.toLowerCase()}`,
      type: cls,
      _label: this.label(titleMap, p.lang, `${words(p.kind)} ${p.subject.local_id}`),
    };
    this.entries.set(keyOf(v.registry, v.subjectId), { v, cls, doc, cited: [] });
  }

  private fill(e: Entry): void {
    const family = e.v.payload.record_type;
    if (family === "PRV_ENTITY") this.fillEntity(e);
    else if (family === "PRV_DOCUMENT") this.fillDocument(e);
    else if (family === "PRV_DECISION") this.fillDecision(e);
    else if (family === "PRV_EVENT") this.fillEvent(e);
  }

  /** The creation activity of a thing, made on first use. Undefined for agents, places and activities. */
  private creation(e: Entry): LinkedArtNode | undefined {
    const kind = CREATED[e.cls];
    if (!kind) return undefined;
    const prop = kind === "Production" ? "produced_by" : "created_by";
    const existing = e.doc[prop];
    if (isObject(existing)) return existing;
    const node: LinkedArtNode = { type: kind };
    e.doc[prop] = node;
    return node;
  }

  /**
   * Adds an agent to a thing's creation: as its maker, as its publisher, or as a part with the role.
   * A role with V1.2 vocabulary terms always becomes a part, classified by the role and its terms.
   */
  private addCreator(
    e: Entry,
    agent: Entry,
    role: string,
    family: string,
    from: ProfileVersion,
    roleTerms: string[] = [],
  ): void {
    const ref = this.refTo(agent);
    if (role === "publisher") {
      push(e.doc, "used_for", { type: "Activity", classified_as: [AAT.publishing], carried_out_by: [ref] });
      return;
    }
    const c = this.creation(e);
    if (!c) {
      this.note(
        from,
        `${e.cls} has no creation in Linked Art; creator ${String(agent.doc["_label"])} not carried`,
      );
      return;
    }
    if (MAKER_ROLES.has(role) && roleTerms.length === 0) push(c, "carried_out_by", ref);
    else
      push(c, "part", {
        type: c["type"],
        classified_as: [this.roleTerm(family, role), ...roleTerms.map((id) => ({ id, type: "Type" }))],
        carried_out_by: [ref],
      });
  }

  private fillEntity(e: Entry): void {
    const v = e.v;
    const p = v.payload;
    const b = p.body ?? {};
    const doc = e.doc;
    const types: LinkedArtType[] = [];
    if (p.kind === "collection") types.push(AAT.collection);
    if (p.kind === "exhibition") types.push(AAT.exhibition);
    types.push(this.kindTerm("PRV_ENTITY", p.kind));
    // V1.2: the institution's own classification, as the vocabulary terms it gives.
    doc["classified_as"] = [...types, ...terms(b["classified_as"]).map((id) => ({ id, type: "Type" }))];
    doc["identified_by"] = this.names(asLangMap(b["label"]));
    for (const id of asArray<{ scheme: string; value: string }>(b["identifiers"]))
      this.identifier(e, id.scheme, id.value);
    const description = this.statements(asLangMap(b["description"]), AAT.description);
    if (description.length) doc["referred_to_by"] = description;
    for (const c of asArray<AgentRole>(b["created_by"])) {
      const agent = this.resolve(c.agent, v, "created_by");
      if (agent) this.addCreator(e, agent, c.role, "PRV_ENTITY", v, terms(c.role_classified_as));
    }
    const materials = terms(b["materials"]);
    if (materials.length && e.cls === "HumanMadeObject")
      doc["made_of"] = materials.map((id) => ({ id, type: "Material" }));
    else if (materials.length) this.note(v, `materials: a ${e.cls} is not made of materials in Linked Art`);
    const techniques = terms(b["techniques"]);
    if (techniques.length) {
      const c = this.creation(e);
      if (c) c["technique"] = techniques.map((id) => ({ id, type: "Type" }));
      else this.note(v, `techniques: a ${e.cls} has no creation in Linked Art`);
    }
    if (typeof b["date"] === "string") {
      const span = edtfToTimeSpan(b["date"], {
        asRecorded: asLangMap(b["date_as_recorded"]),
        groupings: isProfileV13(p),
      });
      const c = this.creation(e);
      if (!span) this.note(v, `date ${b["date"]} is not an EDTF date the export reads`);
      else if (!c) this.note(v, `date ${b["date"]}: a ${e.cls} has no creation in Linked Art`);
      else c["timespan"] = span;
    }
    this.media(e, asArray<{ role: string; content: ContentRef }>(b["media"]));
  }

  private identifier(e: Entry, scheme: string, value: string): void {
    const doc = e.doc;
    const uri = EQUIVALENT_SCHEMES.has(scheme) ? identifierUri(scheme, value) : undefined;
    if (scheme === "accession_number") {
      push(doc, "identified_by", {
        type: "Identifier",
        classified_as: [AAT.accessionNumber],
        content: value,
      });
    } else if (uri !== undefined) {
      push(doc, "equivalent", { id: uri, type: e.cls, _label: doc["_label"] });
    } else {
      // Any other scheme, and a ULAN, AAT, TGN or Wikidata value that names no URI, such as
      // `not a number` or `_:b0`, is an Identifier: an `equivalent` id must be a URI.
      const label = scheme === "caip19" ? "CAIP-19 asset ID" : words(scheme);
      push(doc, "identified_by", {
        type: "Identifier",
        classified_as: [this.term(`core.md#identifier-${scheme}`, label)],
        content: value,
      });
    }
  }

  /**
   * The DigitalObject document for a file of a subject: the file that carries a text, or one that
   * shows a work. The Linked Art API gives a text or a VisualItem no property for its file, so the
   * file says what it carries or shows. Its id is under the subject's, with the file's CID.
   */
  private fileDocument(owner: Entry, c: ContentRef, label: string): LinkedArtNode {
    const id = `${this.base}digital/${owner.v.subjectId.toLowerCase()}/${c.cid}`;
    const existing = this.files.get(id);
    if (existing) return existing;
    const doc: LinkedArtNode = {
      "@context": LINKED_ART_CONTEXT,
      id,
      type: "DigitalObject",
      _label: label,
      format: c.media_type,
      access_point: [{ id: this.url(c.cid), type: "DigitalObject" }],
    };
    this.files.set(id, doc);
    return doc;
  }

  private media(e: Entry, items: { role: string; content: ContentRef }[]): void {
    const own: ContentRef[] = [];
    for (const m of items) {
      const file = this.content(m.content);
      const image = m.content.media_type.startsWith("image/");
      const isOwnFile = m.role === "component" || m.role === "manifestation";
      if (isOwnFile && e.cls === "DigitalObject") own.push(m.content);
      else if (e.cls === "VisualItem" && (isOwnFile || image)) {
        const doc = this.fileDocument(
          e,
          m.content,
          `${image ? "Image" : "File"} of ${String(e.doc["_label"])}`,
        );
        if (image) doc["classified_as"] = [AAT.digitalImage];
        push(doc, "digitally_shows", this.refTo(e));
      } else if (image && REPRESENTED.has(e.cls)) {
        file["classified_as"] = [AAT.digitalImage];
        push(e.doc, "representation", { type: "VisualItem", digitally_shown_by: [file] });
      } else push(e.doc, "subject_of", { type: "LinguisticObject", digitally_carried_by: [file] });
    }
    if (own.length) {
      e.doc["access_point"] = own.map((c) => ({ id: this.url(c.cid), type: "DigitalObject" }));
      const formats = new Set(own.map((c) => c.media_type));
      if (formats.size === 1) e.doc["format"] = own[0]!.media_type;
      else
        this.note(e.v, `files of ${formats.size} media types; Linked Art gives a DigitalObject one format`);
    }
  }

  private fillDocument(e: Entry): void {
    const v = e.v;
    const p = v.payload;
    const b = p.body ?? {};
    const doc = e.doc;
    doc["classified_as"] = [this.kindTerm("PRV_DOCUMENT", p.kind)];
    doc["identified_by"] = this.names(asLangMap(b["title"]));
    if (typeof b["content_lang"] === "string") doc["language"] = [language(b["content_lang"])];
    for (const a of asArray<AgentRole>(b["authors"])) {
      const agent = this.resolve(a.agent, v, "authors");
      if (agent) this.addCreator(e, agent, a.role, "PRV_DOCUMENT", v, terms(a.role_classified_as));
    }
    if (isObject(b["content"])) {
      const file = this.fileDocument(
        e,
        b["content"] as unknown as ContentRef,
        `Text of ${String(doc["_label"])}`,
      );
      push(file, "digitally_carries", this.refTo(e));
    }
    for (const a of p.about ?? []) {
      const target = this.resolve(a.ref, v, "about");
      if (target) push(doc, "about", this.refTo(target));
    }
    if (b["translation_of"] !== undefined) this.note(v, "translation_of is not mapped");
  }

  private objects(v: ProfileVersion, refs: ProfileRef[], field: string): Entry[] {
    const out: Entry[] = [];
    for (const r of refs) {
      const e = this.resolve(r, v, field);
      if (e) out.push(e);
    }
    return out;
  }

  /**
   * What an activity concerns: an object or set as `used_specific_object`, anything else as
   * `influenced_by` (CIDOC CRM P15, of which P16 is a narrower form), since the Linked Art API's
   * `used_specific_object` takes only those two classes.
   */
  private concerns(e: Entry, things: Entry[]): void {
    for (const t of things)
      push(e.doc, USED_OBJECT.has(t.cls) ? "used_specific_object" : "influenced_by", this.refTo(t));
  }

  private fillDecision(e: Entry): void {
    const v = e.v;
    const p = v.payload;
    const b = p.body ?? {};
    const doc = e.doc;
    const types = [this.kindTerm("PRV_DECISION", p.kind)];
    if (typeof b["outcome"] === "string")
      types.push(this.term(`families/PRV_DECISION.md#outcome-${b["outcome"]}`, words(b["outcome"])));
    // A decision is the institution's act of deciding, whatever its outcome. It names who decided,
    // not who gave or received title, so it is never an Acquisition: a declined accession moves
    // nothing, and an accepted one says nothing of the parties.
    doc["classified_as"] = types;
    const text = this.statements(asLangMap(b["text"]), AAT.description);
    if (text.length) doc["referred_to_by"] = text;
    // V1.3: `when` dates the decision itself, and `effective_at` is then when the record of it
    // takes effect. Without `when`, `effective_at` is when the decision took effect. The shape check
    // lets a payload without `effective_at` through; such a decision has no TimeSpan.
    if (typeof b["when"] === "string") {
      const span = edtfToTimeSpan(b["when"], {
        asRecorded: asLangMap(b["when_as_recorded"]),
        groupings: isProfileV13(p),
      });
      if (span) doc["timespan"] = span;
      else this.note(v, `when ${b["when"]} is not an EDTF date the export reads`);
    } else if (typeof p.effective_at === "string") doc["timespan"] = instantTimeSpan(p.effective_at);
    const agents: Entry[] = [];
    for (const d of asArray<AgentRole>(b["decided_by"])) {
      const a = this.resolve(d.agent, v, "decided_by");
      if (a) agents.push(a);
    }
    if (agents.length) doc["carried_out_by"] = agents.map((a) => this.refTo(a));
    const about = p.about ?? [];
    const named = about.filter((a) => a.role === "object");
    const things = this.objects(
      v,
      (named.length ? named : about.filter((a) => a.role === "primary")).map((a) => a.ref),
      "about",
    );
    this.concerns(e, things);
    if (p.kind === "accession" || p.kind === "deaccession")
      this.note(
        v,
        `the ${p.kind} decision is mapped as the act of deciding; it names no title parties, so no Acquisition is stated`,
      );
    if (b["authority"] !== undefined) this.note(v, "authority is not mapped");
    if (b["vote"] !== undefined) this.note(v, "vote is not mapped");
  }

  /**
   * Whether an event states a completed transfer of ownership: a `sale` or `transfer` that names who
   * gave or received title and cites evidence. The reason when not.
   */
  private titleTransfer(v: ProfileVersion, from: Entry[], to: Entry[]): string | undefined {
    if (!TITLE_EVENTS.has(v.payload.kind)) return `a ${v.payload.kind} event transfers no title`;
    if (!from.length && !to.length) return "the event names no one who gave or received title";
    if (asArray(v.payload["evidence"]).length === 0) return "the event cites no evidence of the transfer";
    return undefined;
  }

  private fillEvent(e: Entry): void {
    const v = e.v;
    const p = v.payload;
    const b = p.body ?? {};
    const doc = e.doc;
    const types = [this.kindTerm("PRV_EVENT", p.kind)];
    const summary = this.statements(asLangMap(b["summary"]), AAT.description);
    if (summary.length) doc["referred_to_by"] = summary;
    if (typeof b["when"] === "string") {
      const span = edtfToTimeSpan(b["when"], {
        asRecorded: asLangMap(b["when_as_recorded"]),
        groupings: isProfileV13(p),
      });
      if (span) doc["timespan"] = span;
      else this.note(v, `when ${b["when"]} is not an EDTF date the export reads`);
    }
    if (b["where"] !== undefined) {
      const place = this.resolve(b["where"] as ProfileRef, v, "where");
      if (place?.cls === "Place") doc["took_place_at"] = [this.refTo(place)];
      else if (place) this.note(v, `where: ${String(place.doc["_label"])} is a ${place.cls}, not a Place`);
    }
    const from: Entry[] = [];
    const to: Entry[] = [];
    const others: Entry[] = [];
    for (const r of asArray<AgentRole>(b["participants"])) {
      const a = this.resolve(r.agent, v, "participants");
      if (!a) continue;
      if (FROM_ROLES.has(r.role)) from.push(a);
      else if (TO_ROLES.has(r.role)) to.push(a);
      else others.push(a);
    }
    const things = this.objects(v, asArray<ProfileRef>(b["objects"]), "objects");
    const agents = (list: Entry[]) => list.filter((a) => a.cls === "Person" || a.cls === "Group");
    // V1.3: the price paid, a Payment from whoever receives title to whoever gives it.
    const price = this.price(v, b["price"]);
    const payment = (): LinkedArtNode => {
      const node: LinkedArtNode = { type: "Payment", _label: price!.label, ...price!.amount };
      if (agents(to).length) node["paid_from"] = agents(to).map((a) => this.refTo(a));
      if (agents(from).length) node["paid_to"] = agents(from).map((a) => this.refTo(a));
      return node;
    };
    const notTitle =
      this.titleTransfer(v, from, to) ??
      (things.some((t) => t.cls === "HumanMadeObject")
        ? undefined
        : "the Linked Art API transfers title of a HumanMadeObject only, and the event names none");
    if (notTitle === undefined) {
      // A Provenance Activity whose Acquisition moves title of the objects, from and to the parties.
      doc["classified_as"] = [AAT.provenanceActivity, ...types];
      const objects = things.filter((t) => t.cls === "HumanMadeObject");
      for (const t of things)
        if (t.cls !== "HumanMadeObject")
          this.note(v, `${String(t.doc["_label"])} is a ${t.cls}; only a HumanMadeObject's title transfers`);
      const part: LinkedArtNode = {
        type: "Acquisition",
        transferred_title_of: objects.map((t) => this.refTo(t)),
      };
      if (from.length) part["transferred_title_from"] = from.map((a) => this.refTo(a));
      if (to.length) part["transferred_title_to"] = to.map((a) => this.refTo(a));
      doc["part"] = price ? [part, payment()] : [part];
      if (others.length) doc["carried_out_by"] = others.map((a) => this.refTo(a));
      return;
    }
    const receivers = agents(to);
    if (this.titleTransfer(v, from, to) === undefined && receivers.length) {
      // A transfer of ownership of things the API gives no title, such as a token, into a named
      // receiver: the receiver's acquisition, carried out by the receiver, with the giver taking part.
      // With a price, the acquisition is also a Provenance Activity, the one Linked Art class whose
      // parts include a Payment. Its schema has no `participant`: the giver is the one paid.
      doc["classified_as"] = price
        ? [AAT.provenanceActivity, AAT.acquisition, ...types]
        : [AAT.acquisition, ...types];
      doc["carried_out_by"] = [...receivers, ...agents(others)].map((a) => this.refTo(a));
      const givers = agents(from);
      if (price) doc["part"] = [payment()];
      else if (givers.length) doc["participant"] = givers.map((a) => this.refTo(a));
      this.concerns(e, things);
      this.note(
        v,
        `no Acquisition: ${notTitle}; the transfer is an Activity classified as acquisition (collections management), carried out by the receiver`,
      );
      return;
    }
    if (TITLE_EVENTS.has(p.kind)) this.note(v, `no Acquisition: ${notTitle}`);
    if (price) {
      // No acquisition is stated, so nothing the price pays for: it stays a statement.
      for (const s of price.statements) push(doc, "referred_to_by", s);
      this.note(v, "price: no acquisition is stated, so the price is a statement, not a Payment");
    }
    doc["classified_as"] = p.kind === "exhibition_showing" ? [AAT.exhibiting, ...types] : types;
    if (others.length) doc["carried_out_by"] = others.map((a) => this.refTo(a));
    // Parties named for a transfer that is not stated as one took part, and no more.
    const parties = [...from, ...to].filter((a) => a.cls === "Person" || a.cls === "Group");
    if (parties.length) doc["participant"] = parties.map((a) => this.refTo(a));
    this.concerns(e, things);
  }

  // --- Links between documents --------------------------------------------------------------

  /** A set's members say `member_of`, with a Sort Value that keeps the set's order. */
  private linkMembers(set: Entry): void {
    if (set.cls !== "Set") return;
    asArray<ProfileRef>(set.v.payload.body?.["members"]).forEach((ref, i) => {
      const m = this.resolve(ref, set.v, "members");
      if (m) this.addMember(m, set, sortValue(i + 1));
    });
  }

  private addMember(member: Entry, set: Entry, sortValue?: string): void {
    // The Linked Art API gives a person or group `member_of` a Group only.
    if ((member.cls === "Person" || member.cls === "Group") && set.cls !== "Group") {
      this.note(
        member.v,
        `member of ${String(set.doc["_label"])}: a ${member.cls} is a member of a Group only in Linked Art`,
      );
      return;
    }
    const ref = this.refTo(set);
    push(member.doc, "member_of", ref);
    if (sortValue !== undefined)
      push(member.doc, "identified_by", {
        type: "Identifier",
        classified_as: [AAT.sortValue],
        content: sortValue,
        assigned_by: [{ type: "AttributeAssignment", influenced_by: [ref] }],
      });
  }

  /**
   * An object and a work that name the same token: the object shows the work. A token is one the
   * token index lists the record under (`entityTokens`).
   */
  private linkCarriers(): void {
    const works = new Map<string, Entry[]>();
    const carriers: [Entry, string][] = [];
    for (const e of this.entries.values()) {
      if (e.v.payload.record_type !== "PRV_ENTITY") continue;
      for (const token of entityTokens(e.v.payload)) {
        if (e.cls === "VisualItem") works.set(token, [...(works.get(token) ?? []), e]);
        else if (CARRIERS.has(e.cls)) carriers.push([e, token]);
      }
    }
    for (const [c, token] of carriers) {
      const w = works.get(token);
      // A work the export cannot read that names the token may be the one the object shows.
      if (w?.length !== 1 || this.unreadTokens.has(token)) continue;
      push(c.doc, c.cls === "DigitalObject" ? "digitally_shows" : "shows", this.refTo(w[0]!));
    }
  }

  // --- Records that add to other documents --------------------------------------------------

  private apply(v: ProfileVersion): void {
    const family = v.payload.record_type;
    if (family === "PRV_RELATION") this.applyRelation(v);
    else if (family === "PRV_RIGHTS") this.applyRights(v);
    else this.applyObservation(v);
  }

  private target(v: ProfileVersion, explicit: unknown): Entry | undefined {
    const ref =
      (explicit as ProfileRef | undefined) ?? v.payload.about?.find((a) => a.role === "primary")?.ref;
    return ref === undefined ? undefined : this.entryFor(ref, v);
  }

  private applyRelation(v: ProfileVersion): void {
    const p = v.payload;
    const b = p.body ?? {};
    const source = this.entryFor(b["source"] as ProfileRef, v);
    if (!source)
      return this.skip(v, `its source, ${describe(b["source"] as ProfileRef)}, is not in the export`);
    const qualifier = isObject(b["qualifier"]) ? b["qualifier"] : {};
    const targetRef = b["target"] as ProfileRef;
    // `same_as` points out of the registry: a URI becomes `equivalent`.
    if (p.kind === "same_as") {
      if (typeof targetRef !== "string")
        return this.skip(v, "same_as to a record reference has no Linked Art URI");
      push(source.doc, "equivalent", { id: targetRef, type: source.cls, _label: source.doc["_label"] });
      source.cited.push(v);
      return;
    }
    // Linked Art states membership and custody as they are now; an interval that has closed, or not
    // yet opened, describes another time.
    if ((p.kind === "member_of" || p.kind === "held_by") && !edgeHoldsAt(b["when"], this.asOf))
      return this.skip(
        v,
        `its when, ${String(b["when"])}, does not hold at ${this.asOf.toISOString()}, and ${p.kind} maps to a current state`,
      );
    const target = this.entryFor(targetRef, v);
    if (!target) return this.skip(v, `its target, ${describe(targetRef)}, is not in the export`);
    const tref = this.refTo(target);
    let host = source;
    switch (p.kind) {
      case "created_by": {
        const role = typeof qualifier["role"] === "string" ? qualifier["role"] : "creator";
        this.addCreator(source, target, role, "PRV_RELATION", v);
        break;
      }
      case "member_of": {
        if (
          target.cls === "Set" ||
          (target.cls === "Group" && (source.cls === "Person" || source.cls === "Group"))
        ) {
          const order = qualifier["display_order"];
          this.addMember(source, target, typeof order === "number" ? sortValue(order) : undefined);
        } else return this.skip(v, `member_of a ${target.cls} has no Linked Art property`);
        break;
      }
      case "component_of": {
        if (source.cls !== target.cls)
          return this.skip(v, `component_of from a ${source.cls} to a ${target.cls}`);
        // The Linked Art API gives an object, a digital object or an activity one whole it is part
        // of; a visual item, a text or a place can be part of several.
        if (!SINGLE_WHOLE.has(source.cls)) {
          push(source.doc, "part_of", tref);
          break;
        }
        const whole = source.doc["part_of"];
        if (isObject(whole) && whole["id"] !== tref["id"])
          return this.skip(
            v,
            `${String(source.doc["_label"])} is already part of ${String(whole["_label"])}`,
          );
        source.doc["part_of"] = tref;
        break;
      }
      case "documents": {
        if (source.cls === "LinguisticObject" || source.cls === "PropositionalObject")
          push(source.doc, "about", tref);
        else if (source.cls === "DigitalObject") {
          // An image file: its own format, or every file the record lists, is an image.
          const files = asArray<{ content: ContentRef }>(source.v.payload.body?.["media"]);
          const image =
            String(source.doc["format"] ?? "").startsWith("image/") ||
            (files.length > 0 && files.every((m) => m.content.media_type.startsWith("image/")));
          // A VisualItem has no `representation` in the Linked Art API: the image shows it instead.
          if (image && target.cls === "VisualItem") push(source.doc, "digitally_shows", tref);
          else if (image && REPRESENTED.has(target.cls))
            push(target.doc, "representation", {
              type: "VisualItem",
              digitally_shown_by: [this.refTo(source)],
            });
          else
            push(target.doc, "subject_of", {
              type: "LinguisticObject",
              digitally_carried_by: [this.refTo(source)],
            });
          host = target;
        } else return this.skip(v, `documents from a ${source.cls} has no Linked Art property`);
        break;
      }
      case "held_by": {
        if (source.cls === "Set")
          push(source.doc, "used_for", {
            type: "Activity",
            classified_as: [AAT.curating],
            carried_out_by: [tref],
          });
        else if (source.cls === "HumanMadeObject") push(source.doc, "current_custodian", tref);
        else
          return this.skip(v, `held_by from a ${source.cls}: Linked Art keeps custody for physical objects`);
        break;
      }
      default:
        return this.skip(v, `relation kind ${p.kind} is not mapped`);
    }
    for (const [k, val] of Object.entries(qualifier))
      if (!(k === "role" && p.kind === "created_by") && !(k === "display_order" && p.kind === "member_of"))
        this.note(v, `qualifier ${k}=${shown(val)} is not mapped`);
    host.cited.push(v);
  }

  private applyRights(v: ProfileVersion): void {
    const b = v.payload.body ?? {};
    const target = this.target(v, undefined);
    if (!target) return this.skip(v, "the thing it is about is not in the export");
    const raw = isObject(b["licence"]) ? b["licence"] : undefined;
    const licence =
      raw && typeof raw["name"] === "string"
        ? { name: raw["name"], uri: typeof raw["uri"] === "string" ? raw["uri"] : undefined }
        : undefined;
    if (raw && !licence) this.note(v, "licence has no name and is not mapped");
    const status = String(b["status"]);
    const scope = String(b["scope"]);
    const terms = this.statements(asLangMap(b["terms"]), AAT.licenseStatement);
    const holders: Entry[] = [];
    for (const h of asArray<AgentRole>(b["holders"])) {
      const a = this.resolve(h.agent, v, "holders");
      if (a) holders.push(a);
    }
    // The qualifiers that bound the statement: what use it covers, when and where. The Linked Art
    // API's Right has no time span or place, so they stay in a statement beside it.
    const bounds = [`scope ${words(scope)}`, `status ${words(status)}`];
    if (typeof b["valid"] === "string") bounds.push(`valid ${b["valid"]}`);
    if (typeof b["jurisdiction"] === "string") bounds.push(`jurisdiction ${b["jurisdiction"]}`);
    const kind = v.payload.kind;
    const qualifiers = this.statements({ en: `${words(kind)}: ${bounds.join("; ")}` }, AAT.licenseStatement);
    // V1.3: an author's moral rights and a community's protocol are named and classified by their
    // kind, since their status, such as `asserted`, does not say what they are.
    const ownKind = KINDS_NAMED.has(kind);
    const protocol = this.protocol(v, b["protocol"]);
    // V1.3: the cited protocol, and the validity as its source wrote it, are statements beside the
    // position: the API's Right refers to texts only by embedded statements, and has no time span.
    const cited: LinkedArtNode[] = [];
    if (protocol) cited.push(protocol.statement);
    if (typeof b["valid"] === "string")
      cited.push(
        ...this.statements(
          asLangMap(b["valid_as_recorded"]),
          this.term(`${JSON_LD}valid_as_recorded`, "valid as recorded"),
        ),
      );
    if (RIGHTS_HOLDERS.has(target.cls)) {
      const types: LinkedArtType[] = [];
      if (ownKind) types.push(this.kindTerm("PRV_RIGHTS", kind));
      if (licence?.uri) types.push({ id: licence.uri, type: "Type", _label: licence.name });
      types.push(this.term(`families/PRV_RIGHTS.md#status-${status}`, words(status)));
      types.push(this.term(`families/PRV_RIGHTS.md#scope-${scope}`, words(scope)));
      const right: LinkedArtNode = {
        type: "Right",
        _label: licence?.name ?? protocol?.name ?? (ownKind ? words(kind) : words(status)),
        classified_as: types,
        referred_to_by: [...qualifiers, ...cited, ...terms],
      };
      const names = [licence?.name, protocol?.name].filter((n): n is string => n !== undefined);
      if (names.length) right["identified_by"] = names.map((content) => ({ type: "Name", content }));
      if (holders.length) right["possessed_by"] = holders.map((a) => this.refTo(a));
      push(target.doc, "subject_to", right);
    } else {
      // The API gives this class no `subject_to`: the position is a rights statement about it.
      const named = licence ? `${licence.name}${licence.uri ? ` (${licence.uri})` : ""}` : undefined;
      const text = [
        ...(ownKind ? [words(kind), ...(named ? [named] : [])] : [named ?? words(status)]),
        ...bounds,
        ...holders.map((a) => `held by ${String(a.doc["_label"])}`),
      ].join("; ");
      for (const s of [...this.statements({ en: text }, AAT.licenseStatement), ...cited, ...terms])
        push(target.doc, "referred_to_by", s);
    }
    target.cited.push(v);
  }

  /**
   * A V1.3 price, `{amount, currency, amount_as_recorded}`. `amount` is what a Payment carries: a
   * `paid_amount` whose `value` is the decimal amount as a JSON number when one keeps it exactly
   * (`exactNumber`), named as its source wrote it; otherwise the amount as text, in statements, as
   * Linked Art keeps a value its numbers cannot hold. `statements` keep the price as text where no
   * Payment is stated.
   */
  private price(
    v: ProfileVersion,
    raw: unknown,
  ): { label: string; amount: LinkedArtNode; statements: LinkedArtNode[] } | undefined {
    if (raw === undefined) return undefined;
    if (!isObject(raw) || typeof raw["amount"] !== "string" || typeof raw["currency"] !== "string") {
      this.note(v, "price has no amount or currency and is not mapped");
      return undefined;
    }
    const label = `${raw["amount"]} ${raw["currency"]}`;
    const recorded = asLangMap(raw["amount_as_recorded"]);
    const statements: LinkedArtNode[] = [
      {
        type: "LinguisticObject",
        classified_as: [statementType(this.term(`${JSON_LD}price`, "price"))],
        content: label,
      },
      ...this.statements(recorded, this.term(`${JSON_LD}amount_as_recorded`, "amount as recorded")),
    ];
    const value = exactNumber(raw["amount"]);
    if (value === undefined) {
      this.note(v, `price ${label}: no JSON number keeps the amount exactly, so it is a statement`);
      return { label, amount: { referred_to_by: statements }, statements };
    }
    const money: LinkedArtNode = { type: "MonetaryAmount", value, currency: this.currency(raw["currency"]) };
    const names = textEntries(recorded).map(([tag, content]) => ({
      type: "Name",
      content,
      language: [language(tag)],
    }));
    if (names.length) money["identified_by"] = names;
    return { label, amount: { paid_amount: money }, statements };
  }

  /**
   * A price's currency: an ISO 4217 code as the profile's term for it, under the term base, or a
   * crypto asset by its CAIP-19 ID, which is a URI. The label is the code or the ID.
   */
  private currency(code: string): LinkedArtNode {
    const id = /^[A-Z]{3}$/.test(code) ? `${this.termBase}families/PRV_EVENT.md#currency-${code}` : code;
    return { id, type: "Currency", _label: code };
  }

  /**
   * The cultural protocol a V1.3 rights record cites, `{name, uri, labels}`, as a statement that
   * names it, gives its address and lists the labels applied, such as `TK A`.
   */
  private protocol(v: ProfileVersion, raw: unknown): { name: string; statement: LinkedArtNode } | undefined {
    if (raw === undefined) return undefined;
    if (!isObject(raw) || typeof raw["name"] !== "string" || typeof raw["uri"] !== "string") {
      this.note(v, "protocol has no name or address and is not mapped");
      return undefined;
    }
    const labels = asArray<unknown>(raw["labels"]).filter((l): l is string => typeof l === "string");
    const content = [
      `${raw["name"]} (${raw["uri"]})`,
      ...(labels.length ? [`labels ${labels.join(", ")}`] : []),
    ];
    return {
      name: raw["name"],
      statement: {
        type: "LinguisticObject",
        _label: raw["name"],
        classified_as: [statementType(this.term(`${JSON_LD}protocol`, "protocol"))],
        content: content.join("; "),
      },
    };
  }

  private applyObservation(v: ProfileVersion): void {
    const target = this.target(v, v.payload.body?.["target"]);
    if (!target) return this.skip(v, "the thing it observed is not in the export");
    this.note(v, "an observation's method and result are not mapped; its record is cited on the target");
    target.cited.push(v);
  }

  // --- Output -------------------------------------------------------------------------------

  /**
   * A registry record cited as a text about the thing: where its payload is and who published it.
   * The Linked Art API's embedded text has no creation, so the publication's time is on the
   * record's identifier, as the assignment that gave it.
   */
  private citation(v: ProfileVersion): LinkedArtNode {
    const p = v.payload;
    const recordId: LinkedArtNode = {
      type: "Identifier",
      classified_as: [this.term("core.md#registry-record", "registry record")],
      content: `${v.registry}/${v.subjectId.toLowerCase()}/${v.version}`,
    };
    if (v.publishedAt !== undefined)
      recordId["assigned_by"] = [
        {
          type: "AttributeAssignment",
          classified_as: [this.term("core.md#publication", "publication")],
          // Block times are whole seconds; any fraction is dropped.
          timespan: instantTimeSpan(
            new Date(Math.trunc(v.publishedAt) * 1000).toISOString().replace(/\.\d{3}Z$/, "Z"),
          ),
        },
      ];
    const ids: LinkedArtNode[] = [recordId];
    if (v.publisher) {
      const chain = v.registry.split(":").slice(0, 2).join(":");
      ids.push({
        type: "Identifier",
        classified_as: [this.term("core.md#publisher", "publisher account")],
        content: `${chain}:${v.publisher.toLowerCase()}`,
      });
    }
    const node: LinkedArtNode = {
      type: "LinguisticObject",
      _label: `${p.record_type} ${p.subject.ns}/${p.subject.local_id}, version ${v.version}`,
      classified_as: [this.term("core.md#registry-record", "registry record")],
      identified_by: ids,
    };
    if (v.cid)
      node["digitally_carried_by"] = [
        {
          type: "DigitalObject",
          format: "application/json",
          access_point: [{ id: this.url(v.cid), type: "DigitalObject" }],
        },
      ];
    return node;
  }

  private finish(): LinkedArtExport {
    const documents: LinkedArtNode[] = [];
    for (const e of this.entries.values()) {
      for (const v of [e.v, ...e.cited]) push(e.doc, "subject_of", this.citation(v));
      for (const [k, val] of Object.entries(e.doc))
        if (Array.isArray(val) && val.length === 0) delete e.doc[k];
      documents.push(e.doc);
    }
    documents.push(...this.files.values());
    // By UTF-16 code units, as iiif.ts sorts: localeCompare's order depends on the runtime's
    // locale, so the same records would export in another order on another machine.
    documents.sort((a, b) => {
      const x = String(a["id"]);
      const y = String(b["id"]);
      return x < y ? -1 : x > y ? 1 : 0;
    });
    return { documents, skipped: this.skipped, notes: this.notes };
  }
}

/**
 * A decimal amount, such as a V1.3 price's `1500.00`, as the JSON number that states the same
 * decimal value, or undefined when none does. JSON writes a number in the shortest form that reads
 * back as the same 64-bit float, so `1500.00` is written `1500` and `0.1` is written `0.1`, while
 * `0.123456789012345678` would be written `0.12345678901234568`, another amount.
 */
export function exactNumber(amount: string): number | undefined {
  if (!/^\d+(\.\d+)?$/.test(amount)) return undefined;
  const n = Number(amount);
  if (!Number.isFinite(n)) return undefined;
  return plainDecimal(String(n)) === plainDecimal(amount) ? n : undefined;
}

/** A non-negative decimal or JavaScript number text, without exponent and redundant zeros. */
function plainDecimal(text: string): string {
  const m = /^(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i.exec(text);
  if (m === null) return text;
  let digits = `${m[1]!}${m[2] ?? ""}`;
  let point = m[1]!.length + Number(m[3] ?? 0);
  if (point > digits.length) digits = digits.padEnd(point, "0");
  if (point < 0) {
    digits = `${"0".repeat(-point)}${digits}`;
    point = 0;
  }
  const whole = digits.slice(0, point).replace(/^0+/, "") || "0";
  const fraction = digits.slice(point).replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole;
}

/** A Sort Value: a position as six digits, so that values sort as text, as Linked Art's examples write them. */
function sortValue(position: number): string {
  return String(position).padStart(6, "0");
}

// The JSON text of each value in a list `push` has added to, kept with the list, so an insert
// costs one stringify and a lookup, not one stringify per value already there.
const listKeys = new WeakMap<LinkedArtNode[], Set<string>>();

/** Appends to an array property, once: an equal value already there is not added again. */
function push(node: LinkedArtNode, prop: string, value: LinkedArtNode): void {
  const list = Array.isArray(node[prop]) ? (node[prop] as LinkedArtNode[]) : [];
  let keys = listKeys.get(list);
  if (keys === undefined) {
    // A list assigned whole, such as `identified_by` from a label, is read once.
    keys = new Set(list.map((x) => JSON.stringify(x)));
    listKeys.set(list, keys);
  }
  const json = JSON.stringify(value);
  if (!keys.has(json)) {
    keys.add(json);
    list.push(value);
  }
  node[prop] = list;
}

/** A language map's entries whose text is a string; anything else in a payload is not text. */
function textEntries(map: LangMap | undefined): [string, string][] {
  return Object.entries(map ?? {}).filter((e): e is [string, string] => typeof e[1] === "string");
}

/**
 * A value for a note, as JSON text cut to 200 characters. `String` throws on an object whose
 * `toString` is not a function, or one with no prototype, as the strict JSON parser makes.
 */
function shown(value: unknown): string {
  if (typeof value === "string") return value.length > 200 ? `${value.slice(0, 200)}...` : value;
  let text: string | undefined;
  try {
    text = JSON.stringify(value);
  } catch {
    text = undefined;
  }
  text ??= typeof value;
  return text.length > 200 ? `${text.slice(0, 200)}...` : text;
}

function describe(ref: ProfileRef | undefined): string {
  if (ref === undefined) return "(none)";
  if (typeof ref === "string") return ref;
  if ("local_id" in ref) return `${ref.record_type} ${ref.ns ? `${ref.ns}/` : ""}${ref.local_id}`;
  return `${ref.registry} ${ref.subject}`;
}
