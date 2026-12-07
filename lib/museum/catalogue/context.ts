import type { OnchainMuseumView } from "@/lib/museum/onchain/presentation";
import { hasClassifiedLots } from "./classify";
import type { Observation, VoteTally } from "./observations";
import {
  entityKind,
  isListed,
  isSuperseded,
  oldRoute,
  supersededByRef,
  type Rec,
} from "./recordFields";
import type { TextHome } from "./textHomes";
import type {
  CatalogueDecision,
  CatalogueLink,
  CatalogueSignedStatement,
  CatalogueText,
} from "./types";

/*
 * The state the catalogue builders share. Each stage adds what later stages
 * read; the two maps collect every page's address as the builders run, in
 * the same order as before, because later steps (essay links, publication
 * redirects) read addresses earlier steps set.
 */

export interface ArtistDraft {
  readonly key: string;
  readonly records: Rec[];
  readonly primary: Rec;
  readonly slug: string;
  readonly href: string;
  readonly name: string;
  readonly isOrganization: boolean;
}

export interface DecisionDraft {
  /** Unique address segment. */
  readonly id: string;
  readonly record: Rec;
  readonly observation: Observation | null;
  /** The Network vote's tally, voter by voter; null for a Museum decision or when none is recorded. */
  readonly tally: VoteTally | null;
  readonly groups: number[];
  /**
   * The acquisitions the decision names in `about` with role `authority`:
   * those it approved in advance, as the Network's preapproval of gifts from
   * a collection names a gift it covered. Each is also in `groups`.
   */
  readonly authorityGroups: readonly number[];
  readonly type: CatalogueDecision["type"];
  readonly decidedBy: CatalogueDecision["decidedBy"];
  readonly outcome: CatalogueDecision["outcome"];
  /** The work records the decision names, directly or through a set or object. */
  readonly works: ReadonlySet<string>;
  /** The record's raw outcome word, such as `accessioned` or `selected`. */
  readonly recordOutcome: string | null;
}

export interface SignedDocument {
  readonly record: Rec;
  readonly statement: CatalogueSignedStatement;
}

export interface BaseContext {
  readonly view: OnchainMuseumView;
  /** Every verified record, superseded subjects included. */
  readonly records: readonly Rec[];
  readonly workRecords: readonly Rec[];
  readonly redirects: Map<string, string>;
  readonly subjectHref: Map<string, string>;
  /** Listed (not superseded or withdrawn) entities of a kind. */
  readonly byKind: (kind: string) => Rec[];
  /** Release 3's classification is on chain: a set carries the lot term. */
  readonly classified: boolean;
  /** Superseded subjects; each is read as the subject it names. */
  readonly superseded: readonly Rec[];
  /** The current subject a superseded one names, following the chain. */
  readonly currentOf: (record: Rec) => Rec;
  /** Gives a record its page and redirects its old address there. */
  readonly mapRoute: (record: Rec, href: string) => void;
}

export interface GroupContext extends BaseContext {
  readonly setRecords: readonly Rec[];
  readonly permanentCollection: Rec | null;
  /** Acquisition sets, merged by shared works or accession numbers. */
  readonly groups: readonly (readonly Rec[])[];
  readonly programs: readonly Rec[];
}

export interface TextContext extends GroupContext {
  readonly documents: readonly Rec[];
  readonly homes: ReadonlyMap<string, TextHome>;
  readonly signedIds: ReadonlySet<string>;
  readonly signed: readonly SignedDocument[];
  readonly textsFor: (
    predicate: (home: TextHome, record: Rec) => boolean
  ) => CatalogueText[];
}

export interface CatalogueContext extends TextContext {
  readonly artistDrafts: readonly ArtistDraft[];
  readonly artistBySubject: ReadonlyMap<string, ArtistDraft>;
  readonly decisionDrafts: readonly DecisionDraft[];
  /** Each acquisition group's unique address segment, by group index. */
  readonly acquisitionSlugs: readonly string[];
  readonly acquisitionLinks: readonly CatalogueLink[];
  readonly seriesRecords: readonly Rec[];
  /** Each series record's unique address segment, by subject. */
  readonly seriesSlugs: ReadonlyMap<string, string>;
}

export function baseContext(view: OnchainMuseumView): BaseContext {
  const records = view.snapshot.records.filter(
    (record) => record.state === "verified"
  );
  const current = records.filter(isListed);
  const byKind = (kind: string) =>
    current.filter((record) => entityKind(record) === kind);
  const redirects = new Map<string, string>();
  const subjectHref = new Map<string, string>();
  const mapRoute = (record: Rec, href: string) => {
    subjectHref.set(record.subjectId, href);
    const route = oldRoute(record);
    if (route !== null && route !== href) redirects.set(route, href);
  };
  const currentOf = (record: Rec): Rec => {
    let found = record;
    for (let hops = 0; hops < 8 && isSuperseded(found); hops += 1) {
      const next = view.recordForRef(supersededByRef(found));
      if (next === null) break;
      found = next;
    }
    return found;
  };
  return {
    view,
    records,
    workRecords: byKind("work"),
    redirects,
    subjectHref,
    byKind,
    classified: hasClassifiedLots(current),
    superseded: records.filter(isSuperseded),
    currentOf,
    mapRoute,
  };
}
