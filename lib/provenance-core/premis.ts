// Copied from 6529-Collections/6529-provenance-app src/premis.ts at commit 5b69eeb4e4fb50fc60f36e447ff03636c0543d16.
// Do not edit here: change the package and run ops/scripts/sync-provenance-core.mjs.
// Replaced by @6529-collections/provenance-core from npm once that is published.
// SPDX-License-Identifier: Apache-2.0
//
// PREMIS 3 export: preservation metadata for the versions of a registry's records and the files a
// release's file index lists. Import it from `@6529-collections/provenance-core/premis`; the main
// entry point does not include it. docs/standards/premis.md gives the field mapping.
import type { Address, Hex } from "viem";
import { decodeCidBytes, parseCidV1 } from "./cid";
import {
  type CatalogOmission,
  type CatalogRecord,
  type ContentRef,
  HASH_ALGORITHM_NAMES,
  RecordCatalog,
  bodyOf,
  edtfRange,
  isoTime,
  labelOf,
  pickText,
} from "./recordCatalog";
import { type XmlElement, el, textEl, xmlDocument } from "./xml";
import { isProfileV13 } from "./profileVersions";

/** The PREMIS 3 namespace. */
export const PREMIS_NAMESPACE = "http://www.loc.gov/premis/v3";

/** The PREMIS 3.0 schema, for `xsi:schemaLocation`. */
export const PREMIS_SCHEMA_LOCATION = "https://www.loc.gov/standards/premis/v3/premis-v3-0.xsd";

/** A release's file index, in the format profile/docs/file-index.md gives. */
export interface FileIndex {
  kind?: string;
  catalog?: string;
  files: Readonly<Record<string, { sha256: string; bytes: number; cid: string }>>;
}

/** One owner of a registry and the time it became owner, as the registry's `ownerAt` returns it. */
export interface RegistryOwner {
  owner: Address;
  /** Unix seconds: the block time of the change that made this account owner. */
  since: number;
}

export interface PremisOptions {
  /** The registry the records come from, as a CAIP-10 account ID: `eip155:11155111:0x10e1…`. */
  registry: string;
  /**
   * The registry's owners in order, from `ownerCount` and `ownerAt`. The authorizer of a
   * publication, deletion or sealing is the owner at the event's time; an event in the same second
   * as an ownership change, or with no owners given, names no authorizer.
   */
  owners?: readonly RegistryOwner[];
  /**
   * An owner account with no time. It is listed as an agent and authorizes no event: an owner read
   * at one block says nothing about who owned the registry when an earlier event happened.
   */
  owner?: Address;
  /**
   * The file index of the release, to describe each file it lists. Pass it only after checking its
   * bytes against the release's `rootCid` (`verifyFileIndex`): the export takes its digests as given.
   */
  fileIndex?: FileIndex;
  /**
   * The release the file index belongs to. With `sealedAt`, its sealing becomes an event; `sealedBy`,
   * from the release header, is the account that sealed it.
   */
  release?: { id: number; rootCid?: string; sealedAt?: number; sealedBy?: Address; transactionHash?: Hex };
  /** The language for text taken from language maps; `en` by default. */
  lang?: string;
}

export interface PremisExport {
  /** The PREMIS document: one `premis:premis`. */
  xml: string;
  objects: number;
  events: number;
  agents: number;
  rightsStatements: number;
  /**
   * The newest versions whose statements feed no mapping, and why: deleted, sealed, withdrawn or
   * superseded, or disputed. Each still becomes an object with its identifiers and fixity.
   */
  omitted: CatalogOmission[];
  /** Pinned references (`{registry, subject, version, digest}`) the export does not hold, and why. */
  unresolvedPins: { pin: string; reason: string }[];
}

/**
 * The media roles whose files are the thing itself: a rights statement about the thing can cover
 * them. A documentation file, such as a photograph of an installation, has rights of its own.
 */
const OWN_MEDIA_ROLES: ReadonlySet<string> = new Set(["component", "manifestation", "derivative"]);

/** V1.3 rights kinds whose rights statement has basis `other`, named by the kind. */
const OWN_BASIS_KINDS: ReadonlySet<string> = new Set(["moral_rights", "cultural_protocol"]);

const premis = (name: string): string => `premis:${name}`;

/** Identifier element pairs: PREMIS names them `<x>IdentifierType` and `<x>IdentifierValue`. */
function idPair(prefix: string, type: string, value: string, extra?: XmlElement): XmlElement[] {
  return [
    el(premis(`${prefix}Type`), undefined, type),
    el(premis(`${prefix}Value`), undefined, value),
    ...(extra === undefined ? [] : [extra]),
  ];
}

interface Ident {
  type: string;
  value: string;
}

const EXTENSION_TYPES: Readonly<Record<string, string>> = {
  json: "application/json",
  md: "text/markdown",
  txt: "text/plain",
  html: "text/html",
  csv: "text/csv",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  svg: "image/svg+xml",
  pdf: "application/pdf",
  mp4: "video/mp4",
};

/** The media type of a file from its extension, or `application/octet-stream`. */
export function mediaTypeOfPath(path: string): string {
  const ext = /\.([A-Za-z0-9]+)$/.exec(path)?.[1]?.toLowerCase();
  // An own property only: a file named `x.constructor` has no media type.
  return ext !== undefined && Object.prototype.hasOwnProperty.call(EXTENSION_TYPES, ext)
    ? EXTENSION_TYPES[ext]!
    : "application/octet-stream";
}

/** The SHA-256 a raw CID carries in its multihash, as hex without `0x`, or `undefined`. */
export function sha256OfRawCid(cid: string): string | undefined {
  try {
    const d = decodeCidBytes(parseCidV1(cid));
    if (d.codec !== 0x55 || d.hashCode !== 0x12) return undefined;
    return [...d.digest].map((b) => b.toString(16).padStart(2, "0")).join("");
  } catch {
    return undefined;
  }
}

const strip0x = (h: string): string => h.replace(/^0x/, "").toLowerCase();

interface FileObject {
  ids: Ident[];
  sha256: string;
  bytes: number;
  format: string;
  name?: string;
  events: Ident[];
  rights: Ident[];
}

/**
 * Writes PREMIS 3 for record versions and files. Every version given becomes a file object with
 * its CID and registry identifiers and its fixity: the registry's digest and, for a raw CID, the
 * SHA-256 the CID carries. A sealed, withdrawn or disputed version keeps its object; only its
 * statement feeds no mapping. A version whose payload lacks the profile's types
 * (`payloadShapeProblem`) gets no object, and `omitted` lists it with the reason. Each publication with a known time becomes an `ingestion` event, and
 * each deletion with a known time a `deletion` event, with the owner at that time as authorizer.
 * Each file the file index lists, and each file a current entity names in `body.media`, becomes a
 * file object with its SHA-256.
 *
 * Each current `PRV_RIGHTS` record becomes a rights statement with its scope as the act granted and
 * the thing it is about in a note. A statement links only the files it covers: a current licence,
 * permission or restriction with scope `image_reproduction` covers the image files of the thing
 * itself (`body.media` roles `component`, `manifestation` and `derivative`). It links no record
 * version: a statement about a thing grants nothing over the record that describes it. A pinned
 * `about` reference names only the version it pins, and only when the digest matches. The caller
 * checks each payload against the registry's digest first; this function reads no chain and
 * fetches nothing.
 */
export function toPremis(records: readonly CatalogRecord[], options: PremisOptions): PremisExport {
  if (records.length === 0) throw new Error("PREMIS needs at least one object: no records were given");
  const catalog = new RecordCatalog(records, options.registry);
  if (catalog.records.length === 0)
    throw new Error(
      `PREMIS needs at least one object: no payload given has the profile's types (${catalog.omitted()[0]?.reason ?? "none given"})`,
    );
  const registry = catalog.registry;
  const chain = registry.split(":").slice(0, 2).join(":");
  const lang = options.lang ?? "en";
  const account = (a: Address): Ident => ({ type: "CAIP-10", value: `${chain}:${a.toLowerCase()}` });
  const versionId = (r: CatalogRecord): Ident => ({
    type: "ProvenanceRegistry version",
    value: `${registry}/${r.subjectId}/${r.version}`,
  });
  const objectId = (r: CatalogRecord): Ident =>
    r.cid !== undefined ? { type: "IPFS CID", value: r.cid } : versionId(r);

  // Rights statements, the things each one is about, and the files each one covers.
  const rightsRecords = catalog.ofType("PRV_RIGHTS");
  const rightsId = (r: CatalogRecord): Ident => ({
    type: "ProvenanceRegistry version",
    value: `${registry}/${r.subjectId}/${r.version}`,
  });
  // The things a rights record is about in the primary role, deleted or not: a statement about a
  // subject whose versions are all deleted still stands. A pin names only its own version.
  const aboutOf = (r: CatalogRecord): CatalogRecord[] => {
    const out = new Map<string, CatalogRecord>();
    for (const a of r.payload.about ?? []) {
      if (a.role !== "primary") continue;
      const hit = catalog.resolveAny(a.ref, r);
      if (hit !== undefined) out.set(`${hit.subjectId.toLowerCase()}/${hit.version}`, hit);
    }
    return [...out.values()];
  };
  // The files a statement covers: see the function comment.
  const coveredFiles = (r: CatalogRecord): ContentRef[] => {
    const b = bodyOf(r);
    if (b["scope"] !== "image_reproduction") return [];
    if (!["licence", "permission", "restriction", "takedown"].includes(r.payload.kind)) return [];
    const out: ContentRef[] = [];
    for (const t of aboutOf(r))
      for (const m of (bodyOf(t)["media"] as { role: string; content: ContentRef }[] | undefined) ?? [])
        if (OWN_MEDIA_ROLES.has(m.role) && m.content.media_type.startsWith("image/")) out.push(m.content);
    return out;
  };
  const mediaRights = new Map<string, Ident[]>();
  for (const r of rightsRecords)
    for (const c of coveredFiles(r)) {
      const list = mediaRights.get(c.cid) ?? [];
      if (!list.some((i) => i.value === rightsId(r).value)) list.push(rightsId(r));
      mediaRights.set(c.cid, list);
    }

  // Events and agents.
  const events: XmlElement[] = [];
  const agents = new Map<string, { id: Ident; names: Set<string> }>();
  const addAgent = (a: Address, name: string): Ident => {
    const id = account(a);
    const seen = agents.get(id.value) ?? { id, names: new Set<string>() };
    seen.names.add(name);
    agents.set(id.value, seen);
    return id;
  };
  if (options.owner !== undefined) addAgent(options.owner, "Registry owner when the export was read");
  const owners = [...(options.owners ?? [])].sort((a, b) => a.since - b.since);
  // The owner at a time, or undefined when no owner is known then or an ownership change happened in
  // the same second, which the block time alone cannot order.
  const ownerAt = (seconds: number): Ident | undefined => {
    let at: RegistryOwner | undefined;
    for (const o of owners) if (o.since <= seconds) at = o;
    if (at === undefined || (at.since === seconds && owners[0] !== at)) return undefined;
    return addAgent(at.owner, "Registry owner");
  };
  const authorizer = (seconds: number): { agent: Ident; role: string }[] => {
    const o = ownerAt(seconds);
    return o === undefined ? [] : [{ agent: o, role: "authorizer" }];
  };
  const event = (
    id: Ident,
    type: string,
    seconds: number,
    detail: string,
    linked: { agent: Ident; role: string }[],
    objects: Ident[],
  ): void => {
    events.push(
      el(
        premis("event"),
        undefined,
        el(premis("eventIdentifier"), undefined, idPair("eventIdentifier", id.type, id.value)),
        el(premis("eventType"), undefined, type),
        el(premis("eventDateTime"), undefined, isoTime(seconds)),
        el(premis("eventDetailInformation"), undefined, el(premis("eventDetail"), undefined, detail)),
        el(premis("eventOutcomeInformation"), undefined, el(premis("eventOutcome"), undefined, "success")),
        linked.map((l) =>
          el(
            premis("linkingAgentIdentifier"),
            undefined,
            idPair(
              "linkingAgentIdentifier",
              l.agent.type,
              l.agent.value,
              el(premis("linkingAgentRole"), undefined, l.role),
            ),
          ),
        ),
        objects.map((o) =>
          el(
            premis("linkingObjectIdentifier"),
            undefined,
            idPair("linkingObjectIdentifier", o.type, o.value),
          ),
        ),
      ),
    );
  };

  // Record versions.
  const recordObjects: XmlElement[] = [];
  for (const r of catalog.records) {
    const ids = r.cid !== undefined ? [objectId(r), versionId(r)] : [versionId(r)];
    const linkedEvents: Ident[] = [];
    const tx = (hash: Hex | undefined): string => (hash === undefined ? "" : ` in transaction ${hash}`);
    if (r.publishedAt !== undefined) {
      const id = { type: "ProvenanceRegistry event", value: `${versionId(r).value}/RecordPublished` };
      const linked: { agent: Ident; role: string }[] = [];
      if (r.publisher !== undefined)
        linked.push({ agent: addAgent(r.publisher, "Publisher"), role: "implementer" });
      linked.push(...authorizer(r.publishedAt));
      event(
        id,
        "ingestion",
        r.publishedAt,
        `RecordPublished on ${registry}${tx(r.transactionHash)}`,
        linked,
        [ids[0]!],
      );
      linkedEvents.push(id);
    }
    if (r.deleted && r.deletedAt !== undefined) {
      const id = { type: "ProvenanceRegistry event", value: `${versionId(r).value}/deleted` };
      event(
        id,
        "deletion",
        r.deletedAt,
        `The registry ${registry} cleared the version's CID, Arweave ID and label${tx(r.deletionTransactionHash)}; its hash stays`,
        authorizer(r.deletedAt),
        [ids[0]!],
      );
      linkedEvents.push(id);
    }
    const fixity: XmlElement[] = [];
    if (r.contentHash !== undefined)
      fixity.push(
        el(
          premis("fixity"),
          undefined,
          el(
            premis("messageDigestAlgorithm"),
            undefined,
            HASH_ALGORITHM_NAMES[r.contentHash.algorithm] ?? `registry algorithm ${r.contentHash.algorithm}`,
          ),
          el(premis("messageDigest"), undefined, strip0x(r.contentHash.digest)),
          el(premis("messageDigestOriginator"), undefined, registry),
        ),
      );
    const cidSha = r.cid === undefined ? undefined : sha256OfRawCid(r.cid);
    if (cidSha !== undefined && r.contentHash?.algorithm !== 2)
      fixity.push(
        el(
          premis("fixity"),
          undefined,
          el(premis("messageDigestAlgorithm"), undefined, "SHA-256"),
          el(premis("messageDigest"), undefined, cidSha),
          el(premis("messageDigestOriginator"), undefined, "IPFS CID"),
        ),
      );
    recordObjects.push(
      el(
        premis("object"),
        { "xsi:type": "premis:file" },
        ids.map((i) =>
          el(premis("objectIdentifier"), undefined, idPair("objectIdentifier", i.type, i.value)),
        ),
        el(
          premis("objectCharacteristics"),
          undefined,
          el(premis("compositionLevel"), undefined, "0"),
          fixity,
          textEl(premis("size"), r.size),
          el(
            premis("format"),
            undefined,
            el(
              premis("formatDesignation"),
              undefined,
              el(premis("formatName"), undefined, "application/json"),
            ),
          ),
        ),
        el(premis("originalName"), undefined, r.payload.subject.local_id),
        linkedEvents.map((e) =>
          el(premis("linkingEventIdentifier"), undefined, idPair("linkingEventIdentifier", e.type, e.value)),
        ),
      ),
    );
  }

  // Files: the file index first, by path; then files entities name that the index does not list.
  const files = new Map<string, FileObject>();
  const mediaTypes = new Map<string, string>();
  const named: ContentRef[] = [];
  for (const e of catalog.ofType("PRV_ENTITY"))
    for (const m of (bodyOf(e)["media"] as { content: ContentRef }[] | undefined) ?? []) {
      mediaTypes.set(m.content.cid, m.content.media_type);
      named.push(m.content);
    }
  const releaseEvent: Ident | undefined =
    options.release?.sealedAt === undefined
      ? undefined
      : {
          type: "ProvenanceRegistry event",
          value: `${registry}/release/${options.release.id}/ReleaseSealed`,
        };
  const indexEntries = Object.entries(options.fileIndex?.files ?? {}).sort(([a], [b]) =>
    a < b ? -1 : a > b ? 1 : 0,
  );
  // One object per CID: identical content at two paths is one file, identified by both paths.
  for (const [path, f] of indexEntries) {
    const seen = files.get(f.cid);
    if (seen !== undefined) {
      seen.ids.push({ type: "file index path", value: path });
      continue;
    }
    files.set(f.cid, {
      ids: [
        { type: "IPFS CID", value: f.cid },
        { type: "file index path", value: path },
      ],
      sha256: strip0x(f.sha256),
      bytes: f.bytes,
      format: mediaTypes.get(f.cid) ?? mediaTypeOfPath(path),
      name: path,
      events: releaseEvent === undefined ? [] : [releaseEvent],
      rights: mediaRights.get(f.cid) ?? [],
    });
  }
  for (const c of named)
    if (!files.has(c.cid))
      files.set(c.cid, {
        ids: [{ type: "IPFS CID", value: c.cid }],
        sha256: strip0x(c.sha256),
        bytes: c.bytes,
        format: c.media_type,
        events: [],
        rights: mediaRights.get(c.cid) ?? [],
      });
  if (releaseEvent !== undefined && options.release?.sealedAt !== undefined) {
    const root =
      options.release.rootCid === undefined ? "" : ` names the file index ${options.release.rootCid}, which`;
    event(
      releaseEvent,
      "ingestion",
      options.release.sealedAt,
      `Release ${options.release.id} of ${registry} was sealed${options.release.transactionHash === undefined ? "" : ` in transaction ${options.release.transactionHash}`}; the release${root} lists the file`,
      [
        ...(options.release.sealedBy === undefined
          ? []
          : [{ agent: addAgent(options.release.sealedBy, "Sealer"), role: "implementer" }]),
        ...authorizer(options.release.sealedAt),
      ],
      [...new Set(indexEntries.map(([, f]) => f.cid))].map((cid) => ({ type: "IPFS CID", value: cid })),
    );
  }
  const fileObjects = [...files.values()].map((f) =>
    el(
      premis("object"),
      { "xsi:type": "premis:file" },
      f.ids.map((i) =>
        el(premis("objectIdentifier"), undefined, idPair("objectIdentifier", i.type, i.value)),
      ),
      el(
        premis("objectCharacteristics"),
        undefined,
        el(premis("compositionLevel"), undefined, "0"),
        el(
          premis("fixity"),
          undefined,
          el(premis("messageDigestAlgorithm"), undefined, "SHA-256"),
          el(premis("messageDigest"), undefined, f.sha256),
        ),
        el(premis("size"), undefined, String(f.bytes)),
        el(
          premis("format"),
          undefined,
          el(premis("formatDesignation"), undefined, el(premis("formatName"), undefined, f.format)),
        ),
      ),
      textEl(premis("originalName"), f.name),
      f.events.map((e) =>
        el(premis("linkingEventIdentifier"), undefined, idPair("linkingEventIdentifier", e.type, e.value)),
      ),
      f.rights.map((ri) =>
        el(
          premis("linkingRightsStatementIdentifier"),
          undefined,
          idPair("linkingRightsStatementIdentifier", ri.type, ri.value),
        ),
      ),
    ),
  );

  // Rights statements.
  const rights = rightsRecords.map((r) => {
    const b = bodyOf(r);
    const licence = b["licence"] as { name: string; uri?: string } | undefined;
    // Every PRV_RIGHTS schema requires status and scope, but a payload that breaks its schema can
    // still match its digest; a missing one is left out of the text.
    const status = typeof b["status"] === "string" ? b["status"] : undefined;
    const scope = typeof b["scope"] === "string" ? b["scope"] : undefined;
    const scoped = scope === undefined ? "" : `; scope ${scope}`;
    const things = aboutOf(r);
    // What the statement is about and the use it covers, so a reader does not take it as a
    // blanket grant over the files it is linked to or the records that describe the thing.
    const about =
      things.length === 0
        ? `About a thing this export does not hold${scoped}.`
        : `About ${things
            .map((t) => `${labelOf(t, lang)} (${registry}/${t.subjectId}/${t.version})`)
            .join(", ")}${scoped}.`;
    const jurisdiction = b["jurisdiction"] as string | undefined;
    const terms = pickText(b["terms"], r.payload.lang ?? lang);
    const valid = b["valid"] as string | undefined;
    const range = valid === undefined ? undefined : edtfRange(valid, isProfileV13(r.payload));
    // PREMIS needs a start date; an interval open at its start gets none.
    const dates =
      range?.earliest === undefined
        ? undefined
        : [el(premis("startDate"), undefined, range.earliest), textEl(premis("endDate"), range.latest)];
    // A restriction, a takedown or a restricted status limits the use in `scope`; a licence,
    // permission or consent with status licensed or public_domain permits it. Anything else, such
    // as a copyright status, states a position and grants nothing, so it has no rightsGranted.
    // PREMIS requires the act, so a statement that names no scope has no rightsGranted either; a
    // note in its basis then says what it restricts or permits, so a restriction does not read as
    // the licence it cites.
    const restricts =
      r.payload.kind === "restriction" || r.payload.kind === "takedown" || status === "restricted";
    const permits =
      !restricts &&
      ["licence", "permission", "consent"].includes(r.payload.kind) &&
      (status === "licensed" || status === "public_domain");
    const words = (s: string): string => s.replace(/_/g, " ");
    const named = `${words(r.payload.kind)} statement${status === undefined ? "" : `, status ${words(status)}`}`;
    const unscoped =
      scope !== undefined || !(restricts || permits)
        ? undefined
        : `A ${named}, which ${restricts ? "restricts" : "permits"} a use it does not name.`;
    let basis: string;
    let info: XmlElement;
    // V1.3: an author's moral rights and a community's protocol rest on neither a licence nor
    // copyright, whatever their status, so their basis is `other`, named by the kind.
    const ownBasis = OWN_BASIS_KINDS.has(r.payload.kind);
    if (ownBasis) {
      const cited = b["protocol"] as { name?: unknown; uri?: unknown; labels?: unknown } | undefined;
      const labels = Array.isArray(cited?.labels)
        ? cited.labels.filter((l): l is string => typeof l === "string")
        : [];
      const protocol =
        typeof cited?.name === "string"
          ? [
              `Protocol: ${cited.name}${typeof cited.uri === "string" ? ` (${cited.uri})` : ""}`,
              ...(labels.length > 0 ? [`labels ${labels.join(", ")}`] : []),
            ].join("; ") + "."
          : undefined;
      basis = "other";
      info = el(
        premis("otherRightsInformation"),
        undefined,
        el(premis("otherRightsBasis"), undefined, r.payload.kind.replace(/_/g, " ")),
        dates !== undefined && el(premis("otherRightsApplicableDates"), undefined, dates),
        textEl(premis("otherRightsNote"), terms),
        textEl(premis("otherRightsNote"), protocol),
        textEl(premis("otherRightsNote"), unscoped),
        textEl(
          premis("otherRightsNote"),
          status !== undefined
            ? `Status ${status}${jurisdiction === undefined ? "" : `; jurisdiction ${jurisdiction}`}.`
            : jurisdiction !== undefined
              ? `Jurisdiction ${jurisdiction}.`
              : undefined,
        ),
        el(premis("otherRightsNote"), undefined, about),
      );
    } else if (licence !== undefined || status === "licensed") {
      basis = "license";
      info = el(
        premis("licenseInformation"),
        undefined,
        licence?.uri !== undefined &&
          el(
            premis("licenseDocumentationIdentifier"),
            undefined,
            idPair("licenseDocumentationIdentifier", "URI", licence.uri),
          ),
        textEl(premis("licenseTerms"), terms),
        textEl(premis("licenseNote"), licence?.name),
        textEl(premis("licenseNote"), unscoped),
        el(premis("licenseNote"), undefined, about),
        dates !== undefined && el(premis("licenseApplicableDates"), undefined, dates),
      );
    } else if ((status === "in_copyright" || status === "public_domain") && jurisdiction !== undefined) {
      basis = "copyright";
      info = el(
        premis("copyrightInformation"),
        undefined,
        el(premis("copyrightStatus"), undefined, status === "in_copyright" ? "copyrighted" : "publicdomain"),
        el(premis("copyrightJurisdiction"), undefined, jurisdiction.toLowerCase()),
        textEl(premis("copyrightNote"), terms),
        textEl(premis("copyrightNote"), unscoped),
        el(premis("copyrightNote"), undefined, about),
        dates !== undefined && el(premis("copyrightApplicableDates"), undefined, dates),
      );
    } else {
      basis = "other";
      info = el(
        premis("otherRightsInformation"),
        undefined,
        el(premis("otherRightsBasis"), undefined, status ?? r.payload.kind.replace(/_/g, " ")),
        dates !== undefined && el(premis("otherRightsApplicableDates"), undefined, dates),
        textEl(premis("otherRightsNote"), terms),
        textEl(premis("otherRightsNote"), unscoped),
        el(premis("otherRightsNote"), undefined, about),
      );
    }
    const linked = new Map<string, Ident>();
    for (const c of coveredFiles(r)) linked.set(c.cid, { type: "IPFS CID", value: c.cid });
    const granted =
      (restricts || permits) &&
      scope !== undefined &&
      el(
        premis("rightsGranted"),
        undefined,
        el(premis("act"), undefined, scope),
        restricts &&
          el(premis("restriction"), undefined, r.payload.kind === "licence" ? status : r.payload.kind),
        permits && dates !== undefined && el(premis("termOfGrant"), undefined, dates),
        restricts && dates !== undefined && el(premis("termOfRestriction"), undefined, dates),
        el(
          premis("rightsGrantedNote"),
          undefined,
          status === undefined ? r.payload.kind : `${r.payload.kind}, status ${status}`,
        ),
      );
    const id = rightsId(r);
    return el(
      premis("rights"),
      undefined,
      el(
        premis("rightsStatement"),
        undefined,
        el(
          premis("rightsStatementIdentifier"),
          undefined,
          idPair("rightsStatementIdentifier", id.type, id.value),
        ),
        el(premis("rightsBasis"), undefined, basis),
        info,
        granted,
        [...linked.values()].map((o) =>
          el(
            premis("linkingObjectIdentifier"),
            undefined,
            idPair("linkingObjectIdentifier", o.type, o.value),
          ),
        ),
      ),
    );
  });

  const agentEls = [...agents.values()].map((a) =>
    el(
      premis("agent"),
      undefined,
      el(premis("agentIdentifier"), undefined, idPair("agentIdentifier", a.id.type, a.id.value)),
      [...a.names].map((n) => el(premis("agentName"), undefined, n)),
      el(premis("agentNote"), undefined, "An Ethereum account."),
    ),
  );

  const root = el(
    premis("premis"),
    {
      "xmlns:premis": PREMIS_NAMESPACE,
      "xmlns:xsi": "http://www.w3.org/2001/XMLSchema-instance",
      "xsi:schemaLocation": `${PREMIS_NAMESPACE} ${PREMIS_SCHEMA_LOCATION}`,
      version: "3.0",
    },
    recordObjects,
    fileObjects,
    events,
    agentEls,
    rights,
  );
  return {
    xml: xmlDocument(root),
    objects: recordObjects.length + fileObjects.length,
    events: events.length,
    agents: agentEls.length,
    rightsStatements: rights.length,
    omitted: catalog.omitted(),
    unresolvedPins: catalog.unresolvedPins(),
  };
}

export type { CatalogRecord, ContentRef, LangMap, ProfileRecord, ProfileRef } from "./recordCatalog";
