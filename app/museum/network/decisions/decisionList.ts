import { compareLocalized } from "@/i18n/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import type {
  Catalogue,
  CatalogueDecision,
  CatalogueWork,
  DecisionOutcome,
} from "@/lib/museum/catalogue/types";
import { compareDatesNewestFirst } from "../_reading/museumText";

export type DecisionType = CatalogueDecision["type"];

/**
 * A type as the filter offers it: a gift the 6529 Network voted on is a
 * "Gift vote", apart from the Museum's own "Gift acceptance".
 */
export type DecisionTypeFilter = DecisionType | "giftVote";

/** Types in the order the filter lists them. */
const DECISION_TYPES: readonly DecisionTypeFilter[] = [
  "giftVote",
  "giftAcceptance",
  "purchase",
  "selection",
  "accession",
  "policyAdoption",
  "grantAward",
  "governance",
  "approval",
  "correction",
  "amendment",
];

const DECISION_OUTCOMES: readonly DecisionOutcome[] = [
  "adopted",
  "notAdopted",
  "open",
];

export const TYPE_PARAM = "type";
export const OUTCOME_PARAM = "outcome";

export interface DecisionFilters {
  readonly type: DecisionTypeFilter | null;
  readonly outcome: DecisionOutcome | null;
}

export interface DecisionFilterOptions {
  readonly types: readonly DecisionTypeFilter[];
  readonly outcomes: readonly DecisionOutcome[];
}

export type SearchParams = Readonly<
  Record<string, string | readonly string[] | undefined>
>;

/** `giftAcceptance` as it appears in the address: `gift-acceptance`. */
export function filterParamValue(
  value: DecisionTypeFilter | DecisionOutcome
): string {
  return value.replaceAll(/[A-Z]/gu, (letter) => `-${letter.toLowerCase()}`);
}

/** The type filter a decision falls under: `giftVote` for a Network gift vote. */
export function decisionFilterType(
  decision: Pick<CatalogueDecision, "type"> &
    Partial<Pick<CatalogueDecision, "decidedBy">>
): DecisionTypeFilter {
  return decision.type === "giftAcceptance" && decision.decidedBy === "network"
    ? "giftVote"
    : decision.type;
}

/** Newest first; undated decisions last, then by title. */
export function sortDecisionsNewestFirst(
  decisions: readonly CatalogueDecision[]
): CatalogueDecision[] {
  return [...decisions].sort(
    (left, right) =>
      compareDatesNewestFirst(left.date, right.date) ||
      compareLocalized(DEFAULT_LOCALE, left.title, right.title)
  );
}

/** The types and outcomes the decisions have, in the filter's order. */
export function decisionFilterOptions(
  decisions: readonly CatalogueDecision[]
): DecisionFilterOptions {
  const types = new Set(decisions.map(decisionFilterType));
  const outcomes = new Set(decisions.map((decision) => decision.outcome));
  return {
    types: DECISION_TYPES.filter((type) => types.has(type)),
    outcomes: DECISION_OUTCOMES.filter((outcome) => outcomes.has(outcome)),
  };
}

/** A filter is offered only when it has a choice to make. */
export function visibleFilters(options: DecisionFilterOptions): {
  readonly type: boolean;
  readonly outcome: boolean;
} {
  return {
    type: options.types.length >= 2,
    outcome: options.outcomes.length >= 2,
  };
}

function paramOf(params: SearchParams, name: string): string | null {
  const value = params[name];
  if (typeof value === "string") return value;
  return value?.[0] ?? null;
}

function pick<T extends DecisionTypeFilter | DecisionOutcome>(
  value: string | null,
  allowed: readonly T[]
): T | null {
  if (value === null) return null;
  return allowed.find((option) => filterParamValue(option) === value) ?? null;
}

/**
 * The filters the address asks for. A value that is unknown, or that no
 * decision has, or that belongs to a hidden filter, is ignored.
 */
export function parseDecisionFilters(
  params: SearchParams,
  options: DecisionFilterOptions
): DecisionFilters {
  const visible = visibleFilters(options);
  return {
    type: visible.type
      ? pick(paramOf(params, TYPE_PARAM), options.types)
      : null,
    outcome: visible.outcome
      ? pick(paramOf(params, OUTCOME_PARAM), options.outcomes)
      : null,
  };
}

export function filterDecisions(
  decisions: readonly CatalogueDecision[],
  filters: DecisionFilters
): CatalogueDecision[] {
  return decisions.filter(
    (decision) =>
      (filters.type === null ||
        decisionFilterType(decision) === filters.type) &&
      (filters.outcome === null || decision.outcome === filters.outcome)
  );
}

/**
 * The works a decision concerns: a selection's own works, else those of the
 * acquisitions it links, in the order the acquisitions list them, each once.
 */
export function decisionWorks(
  catalogue: Pick<Catalogue, "acquisitions">,
  decision: Pick<CatalogueDecision, "acquisitions"> &
    Partial<Pick<CatalogueDecision, "works">>
): CatalogueWork[] {
  const hrefs = new Set(decision.acquisitions.map((link) => link.href));
  const named = new Set((decision.works ?? []).map((link) => link.href));
  const seen = new Set<string>();
  const works: CatalogueWork[] = [];
  for (const acquisition of catalogue.acquisitions) {
    if (!hrefs.has(acquisition.href)) continue;
    for (const work of acquisition.works) {
      if (seen.has(work.id)) continue;
      if (named.size > 0 && !named.has(work.href)) continue;
      seen.add(work.id);
      works.push(work);
    }
  }
  return works;
}
