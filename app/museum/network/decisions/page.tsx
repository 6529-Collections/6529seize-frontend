import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Breadcrumbs } from "@/components/museum/catalogue/Breadcrumbs";
import { museumMetadata } from "@/components/museum/catalogue/metadata";
import {
  StatusLabel,
  statusWord,
} from "@/components/museum/catalogue/StatusLabel";
import {
  FOCUS_RING,
  LIST_LINK,
  QUIET_BUTTON,
  TEXT_LINK,
} from "@/components/museum/catalogue/styles";
import { compareLocalized, formatInteger } from "@/i18n/format";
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
import { markdownExcerpt, museumDate } from "../_reading/museumText";
import {
  decisionKindWord,
  decisionTypeWord,
  decisionVotersText,
} from "./decisionLead";
import {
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
import { decisionName } from "@/components/museum/catalogue/decisionName";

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

function countText(count: number): string {
  if (count === 1) return t(locale, "museum.catalogue.decisions.countOne");
  return t(locale, "museum.catalogue.decisions.count", {
    count: formatInteger(locale, count),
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
    <form
      method="get"
      action={museumRoutes.decisions}
      aria-label={t(locale, "museum.catalogue.decisions.filter.label")}
      className="tailwind-scope tw-mb-8 tw-flex tw-flex-col tw-gap-4 sm:tw-flex-row sm:tw-flex-wrap sm:tw-items-end"
    >
      {visible.type ? (
        <div className="tw-flex tw-min-w-0 tw-flex-col tw-gap-1.5">
          <label
            htmlFor="decisions-type"
            className="tw-text-sm tw-font-medium tw-text-iron-300"
          >
            {t(locale, "museum.catalogue.decisions.filter.type")}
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
              {t(locale, "museum.catalogue.decisions.filter.anyType")}
            </option>
            {options.types.map((type) => (
              <option key={type} value={filterParamValue(type)}>
                {decisionTypeWord(type)}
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
            {t(locale, "museum.catalogue.decisions.filter.outcome")}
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
              {t(locale, "museum.catalogue.decisions.filter.anyOutcome")}
            </option>
            {options.outcomes.map((outcome) => (
              <option key={outcome} value={filterParamValue(outcome)}>
                {statusWord(outcome)}
              </option>
            ))}
          </select>
        </div>
      ) : null}
      <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-x-5 tw-gap-y-2">
        <button type="submit" className={QUIET_BUTTON}>
          {t(locale, "museum.catalogue.decisions.filter.submit")}
        </button>
        {filtered ? (
          <Link
            href={museumRoutes.decisions}
            prefetch={false}
            className={`tw-inline-flex tw-min-h-11 tw-items-center tw-text-sm ${TEXT_LINK}`}
          >
            {t(locale, "museum.catalogue.decisions.filter.clear")}
          </Link>
        ) : null}
      </div>
    </form>
  );
}

/**
 * Each decision's name in the list; a name two decisions share (two
 * corrections of one acquisition) takes the decision's date.
 */
function listNames(
  decisions: readonly CatalogueDecision[]
): ReadonlyMap<string, string> {
  const counts = new Map<string, number>();
  for (const decision of decisions) {
    const name = decisionName(decision);
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return new Map(
    decisions.map((decision) => {
      const name = decisionName(decision);
      const date = museumDate(decision.date);
      return [
        decision.id,
        (counts.get(name) ?? 0) > 1 && date !== null && decision.titled
          ? t(locale, "museum.catalogue.decisions.nameDated", { name, date })
          : name,
      ];
    })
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
  return decision.statement === null
    ? null
    : markdownExcerpt(decision.statement, 220);
}

/** One decision: its name, then outcome, date, voters and type. */
function DecisionRow({
  decision,
  name,
}: Readonly<{ decision: CatalogueDecision; name: string }>) {
  const date = museumDate(decision.date);
  const voters = decisionVotersText(decision);
  const summary = rowSummary(decision);
  return (
    <li className="tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-py-5">
      <Link
        href={decision.href}
        prefetch={false}
        className={`tw-text-lg tw-font-semibold tw-leading-7 ${LIST_LINK}`}
      >
        {name}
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
        <span>{decisionKindWord(decision)}</span>
      </p>
    </li>
  );
}

export default async function DecisionsPage({
  searchParams,
}: DecisionsPageProps) {
  await connection();
  const title = t(locale, "museum.catalogue.decisions.title");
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
  const names = listNames(decisions);
  const policies = [...catalogue.policies].sort((left, right) =>
    compareLocalized(locale, left.title, right.title)
  );

  return (
    <ReadingPage>
      <Breadcrumbs
        items={[
          {
            label: t(locale, "museum.catalogue.shell.name"),
            href: museumRoutes.home,
          },
          { label: title, href: museumRoutes.decisions },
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
              {t(locale, "museum.catalogue.decisions.none")}
            </p>
          ) : (
            <ol
              aria-labelledby="decisions-count"
              className="tw-m-0 tw-list-none tw-p-0"
            >
              {shown.map((decision) => (
                <DecisionRow
                  key={decision.id}
                  decision={decision}
                  name={names.get(decision.id) ?? decisionName(decision)}
                />
              ))}
            </ol>
          )}
        </div>
      )}
      {policies.length === 0 ? null : (
        <ReadingSection
          id="policies"
          heading={t(locale, "museum.catalogue.decisions.policies")}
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
