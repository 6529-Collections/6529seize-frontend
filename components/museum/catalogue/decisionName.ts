import "@/i18n/namespaces/museum-catalogue";
import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";

import { t, type MessageKey } from "@/i18n/messages";
import type {
  CatalogueDecision,
  CatalogueLink,
} from "@/lib/museum/catalogue/types";
import { museumDate } from "./museumDate";

type NamedDecision = Pick<CatalogueDecision, "type" | "title"> &
  Partial<
    Pick<CatalogueDecision, "decidedBy" | "titled" | "ownTitle" | "date">
  >;

/**
 * A decision's title as a reader sees it: its own, or for a decision that
 * nothing titles, its date ("Decision of 5 June 2026"), never its identifier.
 */
export function decisionTitle(
  decision: NamedDecision,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  if (decision.titled !== false) return decision.title;
  const date = museumDate(decision.date ?? null, locale);
  return date === null
    ? t(locale, "museum.catalogue.shell.decisionUntitled.undated")
    : t(locale, "museum.catalogue.shell.decisionUntitled.dated", { date });
}

/** "Decision: Permanent Pepe": a title that names itself a decision. */
const DECISION_LABEL = /^Decision:\s+/u;

/**
 * The decision's kind before its title: "Gift acceptance: The System in
 * Seven States". A gift the 6529 Network voted on is a "Gift vote"; the
 * Museum's own acceptance of a gift keeps "Gift acceptance". A title that
 * opens "Decision:" gives way to the kind ("Approval: Permanent Pepe", not
 * "Approval: Decision: Permanent Pepe"); a kind with no word of its own
 * (governance) keeps the title whole.
 */
export function decisionKindName(
  decision: NamedDecision,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  const parts = decisionKindParts(decision, locale);
  return parts.key === null
    ? parts.title
    : t(locale, parts.key, { title: parts.title });
}

export function decisionKindParts(
  decision: NamedDecision,
  locale: MessageLocale
): Readonly<{ key: MessageKey | null; title: string }> {
  const title = decisionTitle(decision, locale);
  const bare = title.replace(DECISION_LABEL, "");
  const key =
    decision.type === "giftAcceptance" && decision.decidedBy === "network"
      ? "museum.catalogue.shell.decisionName.giftVote"
      : (`museum.catalogue.shell.decisionName.${decision.type}` as const);
  return t(locale, key, { title: bare }) === bare
    ? { key: null, title }
    : { key, title: bare };
}

/**
 * True when the decision's name already says its kind ("Accession: The
 * Assembly Collection"), so a list need not repeat it beside the name; false
 * for a title the record gives itself, or a kind with no word of its own.
 */
export function decisionNameShowsKind(
  decision: NamedDecision,
  locale: MessageLocale = DEFAULT_LOCALE
): boolean {
  return (
    decision.ownTitle !== true &&
    decisionKindName(decision, locale) !== decisionTitle(decision, locale)
  );
}

/**
 * A decision's name: what was decided and about what. An acquisition can
 * carry several decisions (its gift acceptance and its accession), so a
 * title taken from it takes the decision's kind in front ("Gift acceptance:
 * The System in Seven States"). A title the decision's record gives itself
 * ("Preapproval of gifts of Autoglyphs") already names it and stands alone.
 */
export function decisionName(
  decision: NamedDecision,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  return decision.ownTitle === true
    ? decisionTitle(decision, locale)
    : decisionKindName(decision, locale);
}

/** The name of the decision a link points to, or the link's own label. */
export function decisionLinkName(
  decisions: readonly CatalogueDecision[],
  link: CatalogueLink,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  const decision = decisions.find((item) => item.href === link.href);
  return decision === undefined ? link.label : decisionName(decision, locale);
}
