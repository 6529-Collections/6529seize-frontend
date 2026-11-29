import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import type { CatalogueDecision, CatalogueLink } from "@/lib/museum/catalogue/types";

const locale = DEFAULT_LOCALE;

/**
 * A decision's name: what was decided and about what ("Gift acceptance: The
 * System in Seven States"). An acquisition can carry several decisions (its
 * gift acceptance and its accession), so its title alone does not name one.
 */
export function decisionName(decision: Pick<CatalogueDecision, "type" | "title">): string {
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
