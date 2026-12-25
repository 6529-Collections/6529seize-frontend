import {
  cleanLabel,
  documentPath,
  familyOf,
  museumExt,
} from "@/lib/museum/onchain/fields";
import type { GroupContext, SignedDocument, TextContext } from "./context";
import {
  catalogueSlug,
  isListed,
  localIdOf,
  proofOf,
  uniqueSlugs,
  type Rec,
} from "./recordFields";
import { textOf } from "./recordViews";
import { museumRoutes } from "./routes";
import { signedStatementOf } from "./statements";
import { fileSlug, policySlugOf, textHome, type TextHome } from "./textHomes";
import type {
  AboutTextClass,
  CatalogueAboutText,
  CatalogueEssay,
  CatalogueLink,
  CataloguePolicy,
  CatalogueText,
} from "./types";

/* Texts: where each document lives, policies, About texts and essays. */

/**
 * A unique address segment among `used`: the base, else the base with its
 * parent folder (`readme-keys-and-gates`), else a number.
 */
function uniqueTextSlug(used: Set<string>, base: string, record: Rec): string {
  let candidate = base;
  if (used.has(candidate)) {
    const parent = (documentPath(record) ?? "").split("/").at(-2) ?? "";
    candidate = catalogueSlug(
      `${base} ${parent}`,
      `${base} ${localIdOf(record) ?? ""}`
    );
  }
  for (let count = 2; used.has(candidate); count += 1)
    candidate = `${base}-${count}`;
  used.add(candidate);
  return candidate;
}

export function textContext(context: GroupContext): TextContext {
  const { view } = context;
  // A withdrawn or superseded text is never listed; a superseded one's address follows its successor.
  const documents = context.records.filter(
    (record) => familyOf(record) === "PRV_DOCUMENT" && isListed(record)
  );
  const homes = new Map<string, TextHome>();
  for (const record of documents)
    homes.set(record.subjectId, textHome(view, record, context.workRecords));
  // A signed statement has one home: the statement block of its acquisition.
  const signed = documents
    .map((record) => ({
      record,
      statement: signedStatementOf(
        record,
        proofOf(record),
        view.labelOf(record)
      ),
    }))
    .filter((item): item is SignedDocument => item.statement !== null);
  const signedIds = new Set(signed.map(({ record }) => record.subjectId));
  const textsFor = (
    predicate: (home: TextHome, record: Rec) => boolean
  ): CatalogueText[] =>
    documents
      .filter((record) => !signedIds.has(record.subjectId))
      .filter((record) =>
        predicate(homes.get(record.subjectId) ?? { kind: "none" }, record)
      )
      .map((record) => textOf(view, record))
      .filter((text): text is CatalogueText => text !== null);
  return { ...context, documents, homes, signedIds, signed, textsFor };
}

/**
 * Policies: the policy texts a policy-adoption decision adopts; `adoptions`
 * maps each one's subject to that decision. Other policy texts are essays.
 */
export function buildPolicies(
  context: TextContext,
  adoptions: ReadonlyMap<string, CatalogueLink>
): CataloguePolicy[] {
  const { view, subjectHref } = context;
  const used = new Set<string>();
  return context.documents
    .filter(
      (record) =>
        record.profile?.kind === "policy_text" &&
        adoptions.has(record.subjectId)
    )
    .map((record): CataloguePolicy | null => {
      const text = textOf(view, record);
      if (text === null) return null;
      const policySlug = uniqueTextSlug(
        used,
        policySlugOf(view, record),
        record
      );
      const href = museumRoutes.policy(policySlug);
      subjectHref.set(record.subjectId, href);
      return {
        slug: policySlug,
        href,
        title: text.title,
        text,
        adoptedBy: adoptions.get(record.subjectId) ?? null,
        proof: proofOf(record),
      };
    })
    .filter((item): item is CataloguePolicy => item !== null);
}

/**
 * Essays: any other writing. A policy text no decision adopts is a working
 * standard of the Museum's repository (a frontend standard, a publication
 * contract), not a policy and not an essay, so it has no page.
 */
export function buildEssays(context: TextContext): CatalogueEssay[] {
  const { view, subjectHref } = context;
  const used = new Set<string>();
  const isEssay = (record: Rec) => {
    const home = context.homes.get(record.subjectId)?.kind;
    return home === "essay";
  };
  return context.documents
    .filter(
      (record) => isEssay(record) && !context.signedIds.has(record.subjectId)
    )
    .map((record): CatalogueEssay | null => {
      const text = textOf(view, record);
      if (text === null) return null;
      const base = catalogueSlug(
        fileSlug(documentPath(record) ?? text.title),
        localIdOf(record) ?? ""
      );
      const essaySlug = uniqueTextSlug(used, base, record);
      const href = museumRoutes.essay(essaySlug);
      subjectHref.set(record.subjectId, href);
      const about = view
        .aboutOf(record)
        .map((item): CatalogueLink | null => {
          const target = subjectHref.get(item.subjectId);
          return target === undefined
            ? null
            : { label: cleanLabel(view.labelOf(item)), href: target };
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

/** `ext.6529networkmuseum.document_class` values of the texts filed under About. */
const ABOUT_TEXT_CLASSES: ReadonlyMap<string, AboutTextClass> = new Map([
  ["founding_note", "foundingNote"],
  ["institutional_statement", "institutionalStatement"],
  ["museum_standard", "museumStandard"],
  ["adopted_standard", "adoptedStandard"],
  ["report", "report"],
]);

/** A text's class under About; one that names no class it knows is a standard. */
function aboutTextClassOf(record: Rec): AboutTextClass {
  const value = museumExt(record)?.["document_class"];
  return (
    (typeof value === "string" ? ABOUT_TEXT_CLASSES.get(value) : undefined) ??
    "museumStandard"
  );
}

/**
 * About texts: the texts on how the Museum works that the records file
 * under About (`about_museum`), each with its own page. Superseded and
 * withdrawn subjects are never among them.
 */
export function buildAboutTexts(context: TextContext): CatalogueAboutText[] {
  const { view, subjectHref } = context;
  const drafts = context.documents
    .filter(
      (record) =>
        context.homes.get(record.subjectId)?.kind === "about" &&
        !context.signedIds.has(record.subjectId)
    )
    .map((record) => ({ record, text: textOf(view, record) }))
    .filter(
      (draft): draft is { record: Rec; text: CatalogueText } =>
        draft.text !== null
    );
  const slugs = uniqueSlugs(
    drafts.map(({ record, text }) => ({
      slug: catalogueSlug(
        fileSlug(documentPath(record) ?? text.title),
        localIdOf(record) ?? ""
      ),
      fixed: false,
      localId: localIdOf(record),
    }))
  );
  return drafts.map(({ record, text }, index): CatalogueAboutText => {
    const slug = slugs[index]!;
    const href = museumRoutes.aboutText(slug);
    subjectHref.set(record.subjectId, href);
    return {
      slug,
      href,
      title: text.title,
      documentClass: aboutTextClassOf(record),
      text,
      proof: proofOf(record),
    };
  });
}
