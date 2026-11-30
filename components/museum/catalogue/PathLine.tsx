import { formatInteger } from "@/i18n/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/museum-catalogue";
import type { CatalogueWork } from "@/lib/museum/catalogue/types";

interface PathLineProps {
  readonly fact: NonNullable<CatalogueWork["pathFact"]>;
  readonly className?: string | undefined;
}

const locale = DEFAULT_LOCALE;

/**
 * The one line on how a work came to the Museum: "Gift, accepted by 45 voters".
 * @api Exported for its copy test.
 */
export function pathLineText(fact: PathLineProps["fact"]): string {
  switch (fact.path) {
    case "gift":
      if (fact.voters === null)
        return t(locale, "museum.catalogue.shell.path.gift");
      if (fact.voters === 1) {
        return t(locale, "museum.catalogue.shell.path.giftVotersOne");
      }
      return t(locale, "museum.catalogue.shell.path.giftVoters", {
        count: formatInteger(locale, fact.voters),
      });
    case "communityPurchase":
      if (fact.contributors === null) {
        return t(locale, "museum.catalogue.shell.path.communityPurchase");
      }
      if (fact.contributors === 1) {
        return t(
          locale,
          "museum.catalogue.shell.path.communityPurchaseCollectorsOne"
        );
      }
      return t(
        locale,
        "museum.catalogue.shell.path.communityPurchaseCollectors",
        {
          count: formatInteger(locale, fact.contributors),
        }
      );
    case "memeCardFunding":
      return t(locale, "museum.catalogue.shell.path.memeCardFunding");
    case "openCall":
      return t(locale, "museum.catalogue.shell.path.openCall");
  }
}

/** "Gift, accepted by 45 voters", as one quiet line. */
export function PathLine({ fact, className = "" }: PathLineProps) {
  return (
    <span
      data-path={fact.path}
      className={`tw-text-sm tw-leading-6 tw-text-iron-400 ${className}`}
    >
      {pathLineText(fact)}
    </span>
  );
}
