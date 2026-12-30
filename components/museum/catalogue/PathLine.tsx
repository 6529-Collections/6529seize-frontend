"use client";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
import { formatInteger } from "@/i18n/format";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/museum-catalogue";
import type { CatalogueWork } from "@/lib/museum/catalogue/types";

// In translation, “Meme Card purchase” can describe the item bought.
// The card sale funded the acquisition of a different work.
export function acquisitionLabel(locale: MessageLocale, key: MessageKey) {
  const funded =
    key === "museum.catalogue.shell.path.memeCardFunding" ||
    key === "museum.catalogue.acquisitions.path.memeCardFunding" ||
    key === "museum.catalogue.home.loop.way.memeCardFunding";
  if (funded && locale !== "en-US" && locale !== "en-GB") {
    return t(locale, "museum.catalogue.acquisitions.memeCardProceeds");
  }
  return t(locale, key);
}

export function AcquisitionLabel({
  labelKey,
}: Readonly<{ labelKey: MessageKey }>) {
  return acquisitionLabel(useBrowserLocale(), labelKey);
}

interface PathLineProps {
  readonly fact: NonNullable<CatalogueWork["pathFact"]>;
  readonly className?: string | undefined;
}

/**
 * A gift's line, by how the 6529 Network decided: voted for, with the number
 * of voters who took part when recorded; put to a vote still open, or with
 * no outcome recorded; not adopted; from a collection it approved in
 * advance; or only "Gift" when the records show none of these. Only an
 * adopted vote gives a count.
 */
function giftLineText(
  fact: PathLineProps["fact"],
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  switch (fact.networkDecision) {
    case "advanceApproval":
      return t(locale, "museum.catalogue.shell.path.giftAdvanceApproval");
    case "voteOpen":
      return t(locale, "museum.catalogue.shell.path.giftVoteOpen");
    case "voteNotAdopted":
      return t(locale, "museum.catalogue.shell.path.giftVoteNotAdopted");
    case "voteAdopted":
      if (fact.voters === null) {
        return t(locale, "museum.catalogue.shell.path.giftVote");
      }
      if (fact.voters === 1) {
        return t(locale, "museum.catalogue.shell.path.giftVoteVotersOne");
      }
      return t(locale, "museum.catalogue.shell.path.giftVoteVoters", {
        count: formatInteger(locale, fact.voters),
      });
    case null:
      return t(locale, "museum.catalogue.shell.path.gift");
  }
}

/**
 * The one line on how a work came to the Museum: "Gift, voted for by the
 * 6529 Network; 45 voters took part".
 * @api Exported for its copy test.
 */
export function pathLineText(
  fact: PathLineProps["fact"],
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  switch (fact.path) {
    case "gift":
      return giftLineText(fact, locale);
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
      return acquisitionLabel(
        locale,
        "museum.catalogue.shell.path.memeCardFunding"
      );
    case "openCall":
      return t(locale, "museum.catalogue.shell.path.openCall");
  }
}

/** "Gift, voted for by the 6529 Network; 45 voters took part", as one quiet line. */
export function PathLine({ fact, className = "" }: PathLineProps) {
  const locale = useBrowserLocale();

  return (
    <span
      data-path={fact.path}
      className={`tw-text-sm tw-leading-6 tw-text-iron-400 ${className}`}
    >
      {pathLineText(fact, locale)}
    </span>
  );
}
