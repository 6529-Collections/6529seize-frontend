import {
  museumDecision,
  museumDay,
  museumText,
  museumInteger,
} from "@/components/museum/catalogue/museumText";
import { DECISION_TYPE_KEYS } from "./decisionLead";
import {
  decisionFilterType,
  decisionFilterOptions,
  filterDecisions,
  filterParamValue,
  OUTCOME_PARAM,
  parseDecisionFilters,
  sortDecisionsNewestFirst,
  TYPE_PARAM,
  visibleFilters,
  type DecisionFilterOptions,
  type DecisionFilters,
  type SearchParams,
} from "./decisionList";
import { MuseumLabel } from "@/components/museum/catalogue/MuseumLanguage";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Breadcrumbs } from "@/components/museum/catalogue/Breadcrumbs";
import { museumMetadata } from "@/components/museum/catalogue/metadata";
import {
  StatusLabel,
  StatusText,
} from "@/components/museum/catalogue/StatusLabel";
import {
  FOCUS_RING,
  LIST_LINK,
  QUIET_BUTTON,
  TEXT_LINK,
} from "@/components/museum/catalogue/styles";
import { compareLocalized } from "@/i18n/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { museumRoutes } from "@/lib/museum/catalogue/routes";
import { getCatalogue } from "@/lib/museum/catalogue/runtime.server";
import type { CatalogueDecision } from "@/lib/museum/catalogue/types";
import {
  LinkList,
  ReadingHeader,
  ReadingPage,
  ReadingSection,
  ReadingUnavailable,
} from "../_reading/ReadingParts";
import { markdownExcerpt } from "../_reading/museumText";
import { decisionNameShowsKind } from "@/components/museum/catalogue/decisionName";

const locale = DEFAULT_LOCALE;

export const metadata: Metadata = museumMetadata({
  title: t(locale, "museum.catalogue.decisions.title"),
  description: t(locale, "museum.catalogue.decisions.description"),
  path: museumRoutes.decisions,
});

interface DecisionsPageProps {
  readonly searchParams: Promise<SearchParams>;
}

const SELECT = `tw-min-h-11 tw-w-full tw-min-w-0 tw-rounded-md tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-950 tw-px-3 tw-text-sm tw-text-iron-100 hover:tw-border-iron-500 sm:tw-w-56 ${FOCUS_RING}`;

function countText(count: number) {
  if (count === 1) return museumText("museum.catalogue.decisions.countOne");
  return museumText("museum.catalogue.decisions.count", {
    count: museumInteger(count),
  });
}

/** Type and outcome, as a form the server reads from the address. */
function DecisionFilterForm({
  options,
  filters,
}: Readonly<{ options: DecisionFilterOptions; filters: DecisionFilters }>) {
  const visible = visibleFilters(options);
  if (!visible.type && !visible.outcome) return null;
  const filtered = filters.type !== null || filters.outcome !== null;
  return (
    <MuseumLabel
      as="form"
      method="get"
      action={museumRoutes.decisions}
      labelKey="museum.catalogue.decisions.filter.label"
      className="tailwind-scope tw-mb-8 tw-flex tw-flex-col tw-gap-4 sm:tw-flex-row sm:tw-flex-wrap sm:tw-items-end"
    >
      {visible.type ? (
        <div className="tw-flex tw-min-w-0 tw-flex-col tw-gap-1.5">
          <label
            htmlFor="decisions-type"
            className="tw-text-sm tw-font-medium tw-text-iron-300"
          >
            {museumText("museum.catalogue.decisions.filter.type")}
          </label>
          <select
            // Screenshot tools restyle form controls before hydration (a
            // hidden caret); their attributes are not the page's to match.
            suppressHydrationWarning
            id="decisions-type"
            name={TYPE_PARAM}
            defaultValue={
              filters.type === null ? "" : filterParamValue(filters.type)
            }
            className={SELECT}
          >
            <option value="">
              {museumText("museum.catalogue.decisions.filter.anyType")}
            </option>
            {options.types.map((type) => (
              <option key={type} value={filterParamValue(type)}>
                {museumText(DECISION_TYPE_KEYS[type])}
              </option>
            ))}
          </select>
        </div>
      ) : null}
      {visible.outcome ? (
        <div className="tw-flex tw-min-w-0 tw-flex-col tw-gap-1.5">
          <label
            htmlFor="decisions-outcome"
            className="tw-text-sm tw-font-medium tw-text-iron-300"
          >
            {museumText("museum.catalogue.decisions.filter.outcome")}
          </label>
          <select
            // Screenshot tools restyle form controls before hydration (a
            // hidden caret); their attributes are not the page's to match.
            suppressHydrationWarning
            id="decisions-outcome"
            name={OUTCOME_PARAM}
            defaultValue={
              filters.outcome === null ? "" : filterParamValue(filters.outcome)
            }
            className={SELECT}
          >
            <option value="">
              {museumText("museum.catalogue.decisions.filter.anyOutcome")}
            </option>
            {options.outcomes.map((outcome) => (
              <option key={outcome} value={filterParamValue(outcome)}>
                <StatusText status={outcome} />
              </option>
            ))}
          </select>
        </div>
      ) : null}
      <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-x-5 tw-gap-y-2">
        <button type="submit" className={QUIET_BUTTON}>
          {museumText("museum.catalogue.decisions.filter.submit")}
        </button>
        {filtered ? (
          <Link
            href={museumRoutes.decisions}
            prefetch={false}
            className={`tw-inline-flex tw-min-h-11 tw-items-center tw-text-sm ${TEXT_LINK}`}
          >
            {museumText("museum.catalogue.decisions.filter.clear")}
          </Link>
        ) : null}
      </div>
    </MuseumLabel>
  );
}

/**
 * The first sentence of what was decided, under a decision its name does not
 * explain: one nothing titles, a correction or an amendment.
 */
function rowSummary(decision: CatalogueDecision): string | null {
  if (
    decision.titled &&
    decision.type !== "correction" &&
    decision.type !== "amendment"
  ) {
    return null;
  }
  // The record's own summary first; else the opening of its statement.
  return (
    decision.summary ??
    (decision.statement === null
      ? null
      : markdownExcerpt(decision.statement, 220))
  );
}

/**
 * One decision: its name, then outcome, date, voters and type, each said
 * once. The type follows only a name that does not open with it ("Preapproval
 * of gifts of Grifters by XCOPY"); the date only a name that does not hold
 * it ("Decision of 5 June 2026"). Two decisions of one name are told apart
 * by the date beside them.
 */
function DecisionRow({ decision }: Readonly<{ decision: CatalogueDecision }>) {
  const date = decision.titled ? museumDay(decision.date) : null;
  const voters =
    decision.decidedBy === "museum" ||
    decision.voters === null ||
    decision.voters < 0
      ? null
      : museumText(
          decision.voters === 1
            ? "museum.catalogue.decisions.votersOne"
            : "museum.catalogue.decisions.voters",
          { count: museumInteger(decision.voters) }
        );
  const summary = rowSummary(decision);
  return (
    <li className="tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-py-5">
      <Link
        href={decision.href}
        prefetch={false}
        className={`tw-text-lg tw-font-semibold tw-leading-7 ${LIST_LINK}`}
      >
        {museumDecision(decision)}
      </Link>
      {summary === null ? null : (
        <p className="tw-m-0 tw-mt-1 tw-max-w-3xl tw-break-words tw-text-sm tw-leading-6 tw-text-iron-300">
          {summary}
        </p>
      )}
      <p className="tw-m-0 tw-mt-2 tw-flex tw-flex-wrap tw-items-center tw-gap-x-4 tw-gap-y-1 tw-text-sm tw-leading-6 tw-text-iron-400">
        {decision.outcome === null ? null : (
          <StatusLabel status={decision.outcome} />
        )}
        {date === null ? null : (
          <time dateTime={decision.date ?? ""}>{date}</time>
        )}
        {voters === null ? null : <span>{voters}</span>}
        {decisionNameShowsKind(decision) ? null : (
          <span>
            {museumText(DECISION_TYPE_KEYS[decisionFilterType(decision)])}
          </span>
        )}
      </p>
    </li>
  );
}

export default async function DecisionsPage({
  searchParams,
}: DecisionsPageProps) {
  await connection();
  const title = museumText("museum.catalogue.decisions.title");
  const state = await getCatalogue();
  if (state.status !== "ready") {
    return (
      <ReadingUnavailable title={title} retryHref={museumRoutes.decisions} />
    );
  }
  const { catalogue } = state;
  const params = await searchParams;
  const decisions = sortDecisionsNewestFirst(catalogue.decisions);
  const options = decisionFilterOptions(decisions);
  const filters = parseDecisionFilters(params, options);
  const shown = filterDecisions(decisions, filters);
  const policies = [...catalogue.policies].sort((left, right) =>
    compareLocalized(locale, left.title, right.title)
  );

  return (
    <ReadingPage>
      <Breadcrumbs
        items={[
          {
            labelKey: "museum.catalogue.shell.name",
            href: museumRoutes.home,
          },
          {
            labelKey: "museum.catalogue.decisions.title",
            href: museumRoutes.decisions,
          },
        ]}
      />
      <ReadingHeader title={title} />
      {decisions.length === 0 ? null : (
        <div className="tw-max-w-4xl">
          <DecisionFilterForm options={options} filters={filters} />
          <p
            id="decisions-count"
            className="tw-m-0 tw-mb-2 tw-text-sm tw-text-iron-400"
          >
            {countText(shown.length)}
          </p>
          {shown.length === 0 ? (
            <p className="tw-m-0 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-py-5 tw-text-base tw-text-iron-300">
              {museumText("museum.catalogue.decisions.none")}
            </p>
          ) : (
            <ol
              aria-labelledby="decisions-count"
              className="tw-m-0 tw-list-none tw-p-0"
            >
              {shown.map((decision) => (
                <DecisionRow key={decision.id} decision={decision} />
              ))}
            </ol>
          )}
        </div>
      )}
      {policies.length === 0 ? null : (
        <ReadingSection
          id="policies"
          heading={museumText("museum.catalogue.decisions.policies")}
        >
          <LinkList
            links={policies.map((policy) => ({
              label: policy.title,
              href: policy.href,
            }))}
            linkClassName={LIST_LINK}
          />
        </ReadingSection>
      )}
    </ReadingPage>
  );
}
