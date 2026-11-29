import { formatInteger, formatList } from "@/i18n/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import type {
  CatalogueDecision,
  CatalogueLink,
  DecisionOutcome,
} from "@/lib/museum/catalogue/types";
import {
  fitDescription,
  isoDay,
  markdownExcerpt,
  museumDate,
} from "../_reading/museumText";
import type { DecisionType } from "./decisionList";

const locale = DEFAULT_LOCALE;

/** What the Network voted to do, per type; governance has no single verb. */
const ACTION_KEYS: Readonly<Partial<Record<DecisionType, MessageKey>>> = {
  giftAcceptance: "museum.catalogue.decisions.action.giftAcceptance",
  purchase: "museum.catalogue.decisions.action.purchase",
  selection: "museum.catalogue.decisions.action.selection",
  accession: "museum.catalogue.decisions.action.accession",
  policyAdoption: "museum.catalogue.decisions.action.policyAdoption",
  grantAward: "museum.catalogue.decisions.action.grantAward",
  approval: "museum.catalogue.decisions.action.approval",
};

const DECISION_TYPE_KEYS: Readonly<Record<DecisionType, MessageKey>> = {
  giftAcceptance: "museum.catalogue.decisions.type.giftAcceptance",
  purchase: "museum.catalogue.decisions.type.purchase",
  selection: "museum.catalogue.decisions.type.selection",
  accession: "museum.catalogue.decisions.type.accession",
  policyAdoption: "museum.catalogue.decisions.type.policyAdoption",
  grantAward: "museum.catalogue.decisions.type.grantAward",
  governance: "museum.catalogue.decisions.type.governance",
  approval: "museum.catalogue.decisions.type.approval",
};

type OutcomeKey = DecisionOutcome | "unknown";

/** Lead sentences with an action ("voted to buy {subject}"). */
const ACTION_FRAMES: Readonly<
  Record<OutcomeKey, { dated: MessageKey; undated: MessageKey }>
> = {
  adopted: {
    dated: "museum.catalogue.decisions.lead.adoptedDate",
    undated: "museum.catalogue.decisions.lead.adopted",
  },
  notAdopted: {
    dated: "museum.catalogue.decisions.lead.notAdoptedDate",
    undated: "museum.catalogue.decisions.lead.notAdopted",
  },
  open: {
    dated: "museum.catalogue.decisions.lead.open",
    undated: "museum.catalogue.decisions.lead.open",
  },
  unknown: {
    dated: "museum.catalogue.decisions.lead.votedDate",
    undated: "museum.catalogue.decisions.lead.voted",
  },
};

/** Lead sentences when the records name nothing the vote was about. */
const PLAIN_FRAMES: Readonly<
  Record<OutcomeKey, { dated: MessageKey; undated: MessageKey | null }>
> = {
  adopted: {
    dated: "museum.catalogue.decisions.lead.plain.adoptedDate",
    undated: "museum.catalogue.decisions.lead.plain.adopted",
  },
  notAdopted: {
    dated: "museum.catalogue.decisions.lead.plain.notAdoptedDate",
    undated: "museum.catalogue.decisions.lead.plain.notAdopted",
  },
  open: {
    dated: "museum.catalogue.decisions.lead.plain.open",
    undated: "museum.catalogue.decisions.lead.plain.open",
  },
  unknown: {
    dated: "museum.catalogue.decisions.lead.plain.votedDate",
    undated: null,
  },
};

/**
 * The opening sentence of a decision page, as message keys and data:
 * `frame` holds `{date}` and `{action}`; `action` holds `{subject}`, the
 * acquisitions or policies the vote was about.
 */
export interface DecisionLead {
  readonly frame: MessageKey;
  readonly action: MessageKey | null;
  /** The decision's calendar day, when the frame names it. */
  readonly date: string | null;
  readonly subjects: readonly CatalogueLink[];
}

/** What the vote was about: the policy for a policy, else the acquisitions. */
function subjectsOf(decision: CatalogueDecision): readonly CatalogueLink[] {
  if (decision.type === "policyAdoption") return decision.policies;
  if (decision.type === "approval" && decision.acquisitions.length === 0) {
    return decision.policies;
  }
  return decision.acquisitions;
}

/**
 * "On 18 November 2026 the 6529 Network voted to accept the gift of …",
 * from the decision's type, outcome, date and links. Each missing part has
 * its own sentence; null when the records establish nothing to say.
 */
export function decisionLead(decision: CatalogueDecision): DecisionLead | null {
  const action = ACTION_KEYS[decision.type] ?? null;
  const subjects = action === null ? [] : subjectsOf(decision);
  const hasSubject = action !== null && subjects.length > 0;
  const day = isoDay(decision.date);
  const outcome: OutcomeKey = decision.outcome ?? "unknown";
  const frames = hasSubject ? ACTION_FRAMES[outcome] : PLAIN_FRAMES[outcome];
  const frame = day === null ? frames.undated : frames.dated;
  if (frame === null) return null;
  const named = outcome !== "open" && day !== null;
  return {
    frame,
    action: hasSubject ? action : null,
    date: named ? day : null,
    subjects: hasSubject ? subjects : [],
  };
}

/** The lead sentence as plain text, for the meta description. */
export function decisionLeadText(lead: DecisionLead): string {
  const action =
    lead.action === null
      ? ""
      : t(locale, lead.action, {
          subject: formatList(
            locale,
            lead.subjects.map((subject) => subject.label)
          ),
        });
  return t(locale, lead.frame, {
    date: museumDate(lead.date) ?? "",
    action,
  });
}

/** "45 voters" or "1 voter"; null when not recorded. */
export function votersText(voters: number | null): string | null {
  if (voters === null || voters < 0) return null;
  if (voters === 1) return t(locale, "museum.catalogue.decisions.votersOne");
  return t(locale, "museum.catalogue.decisions.voters", {
    count: formatInteger(locale, voters),
  });
}

export function decisionTypeWord(type: DecisionType): string {
  return t(locale, DECISION_TYPE_KEYS[type]);
}

/** A 110 to 160 character description of a decision page. */
export function decisionDescription(decision: CatalogueDecision): string {
  const lead = decisionLead(decision);
  const leadText = lead === null ? null : decisionLeadText(lead);
  // The lead sentence is the description, filled out with the proposal's
  // first sentence or the number of voters; a decision without one is named.
  const proposal =
    decision.text === null ? null : markdownExcerpt(decision.text.markdown);
  const voters = votersText(decision.voters);
  return fitDescription([
    leadText === null || proposal === null ? null : `${leadText} ${proposal}`,
    leadText === null || voters === null
      ? null
      : `${leadText} ${t(locale, "museum.catalogue.decisions.meta.voters", { voters })}`,
    leadText,
    t(locale, "museum.catalogue.decisions.meta.withTitle", {
      title: decision.title,
    }),
  ]);
}
