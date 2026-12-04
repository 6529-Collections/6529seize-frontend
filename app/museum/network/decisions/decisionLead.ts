import { decisionTitle } from "@/components/museum/catalogue/decisionName";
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
import {
  decisionFilterType,
  type DecisionType,
  type DecisionTypeFilter,
} from "./decisionList";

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
  correction: "museum.catalogue.decisions.action.correction",
};

/** What the Museum itself did, per type: its own acts, not votes. */
const MUSEUM_ACTION_KEYS: Readonly<Partial<Record<DecisionType, MessageKey>>> =
  {
    giftAcceptance: "museum.catalogue.decisions.museumAction.giftAcceptance",
    purchase: "museum.catalogue.decisions.museumAction.purchase",
    selection: "museum.catalogue.decisions.museumAction.selection",
    accession: "museum.catalogue.decisions.museumAction.accession",
    policyAdoption: "museum.catalogue.decisions.museumAction.policyAdoption",
    grantAward: "museum.catalogue.decisions.museumAction.grantAward",
    approval: "museum.catalogue.decisions.museumAction.approval",
    correction: "museum.catalogue.decisions.museumAction.correction",
  };

const DECISION_TYPE_KEYS: Readonly<Record<DecisionTypeFilter, MessageKey>> = {
  giftVote: "museum.catalogue.decisions.type.giftVote",
  giftAcceptance: "museum.catalogue.decisions.type.giftAcceptance",
  purchase: "museum.catalogue.decisions.type.purchase",
  selection: "museum.catalogue.decisions.type.selection",
  accession: "museum.catalogue.decisions.type.accession",
  policyAdoption: "museum.catalogue.decisions.type.policyAdoption",
  grantAward: "museum.catalogue.decisions.type.grantAward",
  governance: "museum.catalogue.decisions.type.governance",
  approval: "museum.catalogue.decisions.type.approval",
  correction: "museum.catalogue.decisions.type.correction",
};

type OutcomeKey = DecisionOutcome | "unknown";

const ADOPTED_FRAMES = {
  dated: "museum.catalogue.decisions.lead.adoptedDate",
  undated: "museum.catalogue.decisions.lead.adopted",
} as const satisfies { dated: MessageKey; undated: MessageKey };

const PLAIN_ADOPTED_FRAMES = {
  dated: "museum.catalogue.decisions.lead.plain.adoptedDate",
  undated: "museum.catalogue.decisions.lead.plain.adopted",
} as const satisfies { dated: MessageKey; undated: MessageKey };

/** Lead sentences with an action ("voted to buy {subject}"); an amendment made reads as adopted. */
const ACTION_FRAMES: Readonly<
  Record<OutcomeKey, { dated: MessageKey; undated: MessageKey }>
> = {
  adopted: ADOPTED_FRAMES,
  amended: ADOPTED_FRAMES,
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
  adopted: PLAIN_ADOPTED_FRAMES,
  amended: PLAIN_ADOPTED_FRAMES,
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

/**
 * What the vote was about: the policy for a policy, the work a selection
 * names, else the acquisitions.
 */
function subjectsOf(decision: CatalogueDecision): readonly CatalogueLink[] {
  if (decision.type === "policyAdoption") return decision.policies;
  if (decision.type === "selection" && decision.works.length > 0) {
    return decision.works;
  }
  if (decision.type === "approval" && decision.acquisitions.length === 0) {
    return decision.policies;
  }
  return decision.acquisitions;
}

/**
 * What the Museum did when it did not act: declined, still deciding, or (for
 * an outcome the site doesn't know) only recorded a decision.
 */
function unactedAction(decision: CatalogueDecision): MessageKey {
  if (decision.outcome === "notAdopted") {
    return "museum.catalogue.decisions.museumAction.declined";
  }
  if (decision.outcome === "open") {
    return "museum.catalogue.decisions.museumAction.open";
  }
  return "museum.catalogue.decisions.museumAction.recorded";
}

/**
 * "On 1 August 2026 the Museum accepted the gift of …": a decision the
 * Museum made itself names the Museum and its act, never a vote. A decision
 * the Museum did not adopt says so: it "declined …" or "took up … and has
 * not yet decided"; an outcome the site doesn't know reads "recorded a
 * decision on …".
 */
function museumLead(decision: CatalogueDecision): DecisionLead | null {
  const acted =
    decision.museumActed &&
    (decision.outcome === null ||
      decision.outcome === "adopted" ||
      decision.outcome === "amended");
  const typeAction = MUSEUM_ACTION_KEYS[decision.type] ?? null;
  const action: MessageKey | null =
    typeAction === null || acted ? typeAction : unactedAction(decision);
  const subjects = action === null ? [] : subjectsOf(decision);
  const day = isoDay(decision.date);
  if (action === null || subjects.length === 0) {
    return day === null
      ? null
      : {
          frame: "museum.catalogue.decisions.museumLead.plainDated",
          action: null,
          date: day,
          subjects: [],
        };
  }
  return {
    frame:
      day === null
        ? "museum.catalogue.decisions.museumLead.undated"
        : "museum.catalogue.decisions.museumLead.dated",
    action,
    date: day,
    subjects,
  };
}

/**
 * The opening sentence of a decision page, by who decided. A vote of the
 * 6529 Network: "On 18 November 2026 the 6529 Network voted for the gift of
 * …", from the decision's type, outcome, date and links. A decision of the
 * Museum: "On 1 August 2026 the Museum accepted the gift of …". Each missing
 * part has its own sentence; null when the records establish nothing to say.
 */
export function decisionLead(decision: CatalogueDecision): DecisionLead | null {
  if (decision.decidedBy === "museum") return museumLead(decision);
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

/** A title that ends a sentence itself: "Take the Key!", "Dichotomy.". */
const ENDS_IN_STOP = /[.!?…]["'”’)\]]*$/u;
const MARKER = "\u0001";

/**
 * True when the sentence ends with its last subject and that subject's own
 * stop ("Take the Key!"), so the sentence's full stop is left off rather
 * than doubled ("Take the Key!.").
 */
export function leadEndsInSubjectStop(lead: DecisionLead): boolean {
  if (lead.action === null) return false;
  if (!ENDS_IN_STOP.test(lead.subjects.at(-1)?.label ?? "")) return false;
  const action = t(locale, lead.action, { subject: MARKER });
  const frame = t(locale, lead.frame, { date: "", action: MARKER });
  return action.endsWith(MARKER) && frame.endsWith(`${MARKER}.`);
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
  const text = t(locale, lead.frame, {
    date: museumDate(lead.date) ?? "",
    action,
  });
  return leadEndsInSubjectStop(lead) ? text.slice(0, -1) : text;
}

/** "45 voters" or "1 voter"; null when not recorded. */
export function votersText(voters: number | null): string | null {
  if (voters === null || voters < 0) return null;
  if (voters === 1) return t(locale, "museum.catalogue.decisions.votersOne");
  return t(locale, "museum.catalogue.decisions.voters", {
    count: formatInteger(locale, voters),
  });
}

/** The type as the filter names it ("Gift vote" apart from "Gift acceptance"). */
export function decisionTypeWord(type: DecisionTypeFilter): string {
  return t(locale, DECISION_TYPE_KEYS[type]);
}

/**
 * The kind of one decision: a gift the 6529 Network voted on is a "Gift
 * vote"; the Museum's own acceptance of a gift is a "Gift acceptance".
 */
export function decisionKindWord(
  decision: Pick<CatalogueDecision, "type" | "decidedBy">
): string {
  return decisionTypeWord(decisionFilterType(decision));
}

/** Voters are shown only for a vote of the 6529 Network. */
export function decisionVotersText(decision: CatalogueDecision): string | null {
  return decision.decidedBy === "museum" ? null : votersText(decision.voters);
}

/** A 110 to 160 character description of a decision page. */
export function decisionDescription(decision: CatalogueDecision): string {
  const lead = decisionLead(decision);
  const leadText = lead === null ? null : decisionLeadText(lead);
  // The lead sentence is the description, filled out with the decision's own
  // text, the proposal's first sentence or the number of voters; a decision
  // without one is named.
  const statement =
    decision.statement === null ? null : markdownExcerpt(decision.statement);
  const proposal =
    decision.text === null ? null : markdownExcerpt(decision.text.markdown);
  const voters = decisionVotersText(decision);
  return fitDescription([
    leadText === null || statement === null ? null : `${leadText} ${statement}`,
    leadText === null || proposal === null ? null : `${leadText} ${proposal}`,
    leadText === null || voters === null
      ? null
      : `${leadText} ${t(locale, "museum.catalogue.decisions.meta.voters", { voters })}`,
    leadText,
    t(
      locale,
      decision.decidedBy === "museum"
        ? "museum.catalogue.decisions.meta.withTitleMuseum"
        : "museum.catalogue.decisions.meta.withTitle",
      { title: decisionTitle(decision) }
    ),
  ]);
}
