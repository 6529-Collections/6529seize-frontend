import { cleanLabel, documentPath, familyOf, slug } from "@/lib/museum/onchain/fields";
import type { GroupContext, SignedDocument, TextContext } from "./context";
import { proofOf, type Rec } from "./recordFields";
import { textOf, titleOf } from "./recordViews";
import { museumRoutes } from "./routes";
import { signedStatementOf } from "./statements";
import { fileSlug, textHome, type TextHome } from "./textHomes";
import type {
  CatalogueEssay,
  CatalogueLink,
  CataloguePolicy,
  CatalogueText,
} from "./types";

/* Texts: where each document lives, policies and essays. */

export function textContext(context: GroupContext): TextContext {
  const { view } = context;
  const documents = context.records.filter((record) => familyOf(record) === "PRV_DOCUMENT");
  const homes = new Map<string, TextHome>();
  for (const record of documents) homes.set(record.subjectId, textHome(view, record, context.workRecords));
  // A signed statement has one home: the statement block of its acquisition.
  const signed = documents
    .map((record) => ({
      record,
      statement: signedStatementOf(record, proofOf(record), view.labelOf(record)),
    }))
    .filter((item): item is SignedDocument => item.statement !== null);
  const signedIds = new Set(signed.map(({ record }) => record.subjectId));
  const textsFor = (predicate: (home: TextHome, record: Rec) => boolean): CatalogueText[] =>
    documents
      .filter((record) => !signedIds.has(record.subjectId))
      .filter((record) => predicate(homes.get(record.subjectId) ?? { kind: "none" }, record))
      .map((record) => textOf(view, record))
      .filter((text): text is CatalogueText => text !== null);
  return { ...context, documents, homes, signedIds, signed, textsFor };
}

export function buildPolicies(context: TextContext): CataloguePolicy[] {
  const { view, subjectHref } = context;
  const policySlugOf = (record: Rec) => slug(fileSlug(documentPath(record) ?? titleOf(view, record)));
  return context.documents
    .filter((record) => record.profile?.kind === "policy_text")
    .map((record): CataloguePolicy | null => {
      const text = textOf(view, record);
      if (text === null) return null;
      const href = museumRoutes.policy(policySlugOf(record));
      subjectHref.set(record.subjectId, href);
      return { slug: policySlugOf(record), href, title: text.title, text, adoptedBy: null, proof: proofOf(record) };
    })
    .filter((item): item is CataloguePolicy => item !== null);
}

export function buildEssays(context: TextContext): CatalogueEssay[] {
  const { view, subjectHref } = context;
  return context.documents
    .filter((record) => context.homes.get(record.subjectId)?.kind === "essay" && !context.signedIds.has(record.subjectId))
    .map((record): CatalogueEssay | null => {
      const text = textOf(view, record);
      if (text === null) return null;
      const essaySlug = slug(fileSlug(documentPath(record) ?? text.title));
      const href = museumRoutes.essay(essaySlug);
      subjectHref.set(record.subjectId, href);
      const about = view
        .aboutOf(record)
        .map((item): CatalogueLink | null => {
          const target = subjectHref.get(item.subjectId);
          return target === undefined ? null : { label: cleanLabel(view.labelOf(item)), href: target };
        })
        .filter((item): item is CatalogueLink => item !== null);
      return {
        slug: essaySlug,
        href,
        title: text.title,
        text,
        about,
        proof: proofOf(record),
      };
    })
    .filter((item): item is CatalogueEssay => item !== null);
}
