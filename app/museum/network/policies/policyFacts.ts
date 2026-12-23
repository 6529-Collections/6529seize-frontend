import {
  type DisplayLink,
  museumDecision,
} from "@/components/museum/catalogue/museumText";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import type {
  CatalogueDecision,
  CataloguePolicy,
} from "@/lib/museum/catalogue/types";
import {
  fitDescription,
  isoDay,
  markdownExcerpt,
  museumDate,
} from "../_reading/museumText";

const locale = DEFAULT_LOCALE;

export interface PolicyAdoption {
  readonly decision: DisplayLink;
  /** The adopting decision's calendar day, when recorded. */
  readonly date: string | null;
}

/**
 * The decision that adopted a policy, always with its kind in front
 * ("Policy adoption: …"), so a decision titled like the policy it adopts
 * does not read as adopted by itself; with its date from the decision.
 */
export function policyAdoption(
  policy: CataloguePolicy,
  decisions: readonly CatalogueDecision[]
): PolicyAdoption | null {
  const adoptedBy = policy.adoptedBy;
  if (adoptedBy === null) return null;
  const decision = decisions.find((item) => item.href === adoptedBy.href);
  return {
    decision:
      decision === undefined
        ? adoptedBy
        : {
            label: museumDecision({ ...decision, ownTitle: false }),
            href: adoptedBy.href,
          },
    date: isoDay(decision?.date ?? null),
  };
}

/** A 110 to 160 character description of a policy page. */
export function policyDescription(
  policy: CataloguePolicy,
  adoption: PolicyAdoption | null
): string {
  const title = policy.title;
  const date = museumDate(adoption?.date ?? null);
  let lead: string;
  if (adoption === null) {
    lead = t(locale, "museum.catalogue.policy.meta.plain", { title });
  } else if (date === null) {
    lead = t(locale, "museum.catalogue.policy.meta.adopted", { title });
  } else {
    lead = t(locale, "museum.catalogue.policy.meta.adoptedDate", {
      title,
      date,
    });
  }
  // The rule's own first sentence fills out the description, not a stock tail.
  const excerpt = markdownExcerpt(policy.text.markdown);
  return fitDescription([excerpt === null ? null : `${lead} ${excerpt}`, lead]);
}
