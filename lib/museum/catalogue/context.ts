import type { OnchainMuseumView } from "@/lib/museum/onchain/presentation";
import type { Observation } from "./observations";
import { entityKind, oldRoute, type Rec } from "./recordFields";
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
  readonly record: Rec;
  readonly observation: Observation | null;
  readonly groups: number[];
  readonly type: CatalogueDecision["type"];
}

export interface SignedDocument {
  readonly record: Rec;
  readonly statement: CatalogueSignedStatement;
}

export interface BaseContext {
  readonly view: OnchainMuseumView;
  readonly records: readonly Rec[];
  readonly workRecords: readonly Rec[];
  readonly redirects: Map<string, string>;
  readonly subjectHref: Map<string, string>;
  readonly byKind: (kind: string) => Rec[];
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
  readonly textsFor: (predicate: (home: TextHome, record: Rec) => boolean) => CatalogueText[];
}

export interface CatalogueContext extends TextContext {
  readonly artistDrafts: readonly ArtistDraft[];
  readonly artistBySubject: ReadonlyMap<string, ArtistDraft>;
  readonly decisionDrafts: readonly DecisionDraft[];
  readonly adoptedGroups: ReadonlySet<number>;
  readonly acquisitionLinks: readonly CatalogueLink[];
  readonly seriesRecords: readonly Rec[];
}

export function baseContext(view: OnchainMuseumView): BaseContext {
  const records = view.snapshot.records.filter((record) => record.state === "verified");
  const byKind = (kind: string) => records.filter((record) => entityKind(record) === kind);
  const redirects = new Map<string, string>();
  const subjectHref = new Map<string, string>();
  const mapRoute = (record: Rec, href: string) => {
    subjectHref.set(record.subjectId, href);
    const route = oldRoute(record);
    if (route !== null && route !== href) redirects.set(route, href);
  };
  return { view, records, workRecords: byKind("work"), redirects, subjectHref, byKind, mapRoute };
}
