import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import type {
  CatalogueDecision,
  CatalogueLink,
} from "@/lib/museum/catalogue/types";

const locale = DEFAULT_LOCALE;

/**
 * A decision's name: what was decided and about what ("Gift acceptance: The
 * System in Seven States"). An acquisition can carry several decisions (its
 * gift acceptance and its accession), so its title alone does not name one.
 * A gift the 6529 Network voted on is a "Gift vote"; the Museum's own
 * acceptance of a gift keeps "Gift acceptance".
 */
export function decisionName(
  decision: Pick<CatalogueDecision, "type" | "title"> &
    Partial<Pick<CatalogueDecision, "decidedBy">>
): string {
  if (decision.type === "giftAcceptance" && decision.decidedBy === "network") {
    return t(locale, "museum.catalogue.shell.decisionName.giftVote", {
      title: decision.title,
    });
  }
  return t(locale, `museum.catalogue.shell.decisionName.${decision.type}`, {
    title: decision.title,
  });
}

/** The name of the decision a link points to, or the link's own label. */
export function decisionLinkName(
  decisions: readonly CatalogueDecision[],
  link: CatalogueLink
): string {
  const decision = decisions.find((item) => item.href === link.href);
  return decision === undefined ? link.label : decisionName(decision);
}
