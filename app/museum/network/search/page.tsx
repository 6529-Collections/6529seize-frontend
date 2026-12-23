import {
  museumText,
  museumInteger,
} from "@/components/museum/catalogue/museumText";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Breadcrumbs } from "@/components/museum/catalogue/Breadcrumbs";
import { museumMetadata } from "@/components/museum/catalogue/metadata";
import { SearchBox } from "@/components/museum/catalogue/SearchBox";
import { LIST_LINK } from "@/components/museum/catalogue/styles";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import type { MessageKey } from "@/i18n/messages/en-US.complete";
import { museumRoutes } from "@/lib/museum/catalogue/routes";
import { getCatalogue } from "@/lib/museum/catalogue/runtime.server";
import {
  searchCatalogue,
  searchQueryOf,
  type SearchGroup,
  type SearchKind,
} from "./searchCatalogue";

const locale = DEFAULT_LOCALE;

// Results pages stay out of search engines; the box itself is everywhere.
export const metadata: Metadata = museumMetadata({
  title: t(locale, "museum.catalogue.shell.search.title"),
  description: t(locale, "museum.catalogue.shell.search.description"),
  path: museumRoutes.search,
  robots: { index: false, follow: true },
});

const GROUP_KEYS: Readonly<Record<SearchKind, MessageKey>> = {
  works: "museum.catalogue.shell.search.group.works",
  artists: "museum.catalogue.shell.search.group.artists",
  organizations: "museum.catalogue.shell.search.group.organizations",
  acquisitions: "museum.catalogue.shell.search.group.acquisitions",
  series: "museum.catalogue.shell.search.group.series",
  decisions: "museum.catalogue.shell.search.group.decisions",
  policies: "museum.catalogue.shell.search.group.policies",
  essays: "museum.catalogue.shell.search.group.essays",
  about: "museum.catalogue.shell.search.group.about",
};

function resultCount(groups: readonly SearchGroup[], query: string) {
  const count = groups.reduce((total, group) => total + group.hits.length, 0);
  if (count === 1) {
    return museumText("museum.catalogue.shell.search.resultsOne", { query });
  }
  return museumText("museum.catalogue.shell.search.results", {
    count: museumInteger(count),
    query,
  });
}

function Results({
  groups,
  query,
}: Readonly<{ groups: readonly SearchGroup[]; query: string }>) {
  if (groups.length === 0) {
    return (
      <p className="tw-m-0 tw-text-base tw-leading-7 tw-text-iron-300">
        {museumText("museum.catalogue.shell.search.none", { query })}
      </p>
    );
  }
  return (
    <>
      <p className="tw-m-0 tw-text-sm tw-text-iron-400">
        {resultCount(groups, query)}
      </p>
      <div className="tw-mt-8 tw-flex tw-flex-col tw-gap-10">
        {groups.map((group) => (
          <section key={group.kind} aria-labelledby={`search-${group.kind}`}>
            <h2
              id={`search-${group.kind}`}
              className="tw-m-0 tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-800 tw-pb-2 tw-text-lg tw-font-semibold tw-tracking-tight tw-text-iron-50"
            >
              {museumText(GROUP_KEYS[group.kind])}
            </h2>
            <ul className="tw-m-0 tw-mt-2 tw-list-none tw-p-0">
              {group.hits.map((hit) => (
                <li
                  key={hit.href}
                  className="tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-900 tw-py-2.5"
                >
                  <Link
                    href={hit.href}
                    prefetch={false}
                    className={`tw-text-base ${LIST_LINK}`}
                  >
                    {group.kind === "works" ? <i>{hit.title}</i> : hit.title}
                  </Link>
                  {hit.detail === null ? null : (
                    <span className="tw-ml-2 tw-text-sm tw-text-iron-400">
                      {hit.detail}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}

export default async function MuseumSearchPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<{ q?: string | string[] }>;
}>) {
  await connection();
  const query = searchQueryOf((await searchParams).q);
  const state = query === "" ? null : await getCatalogue();

  let body = null;
  if (state?.status === "unavailable") {
    body = (
      <p className="tw-m-0 tw-text-base tw-leading-7 tw-text-iron-300">
        {museumText("museum.catalogue.shell.search.unavailable")}
      </p>
    );
  } else if (state?.status === "ready") {
    body = (
      <Results groups={searchCatalogue(state.catalogue, query)} query={query} />
    );
  }

  return (
    <div className="tw-max-w-4xl">
      <Breadcrumbs
        items={[
          {
            labelKey: "museum.catalogue.shell.name",
            href: museumRoutes.home,
          },
          {
            labelKey: "museum.catalogue.shell.search.title",
            href: museumRoutes.search,
          },
        ]}
      />
      <h1 className="tw-m-0 tw-text-3xl tw-font-semibold tw-leading-tight tw-tracking-tight tw-text-iron-50 sm:tw-text-5xl">
        {museumText("museum.catalogue.shell.search.title")}
      </h1>
      <div className="tw-mt-6 tw-@container/museum-search">
        <SearchBox
          id="museum-search-page"
          defaultValue={query}
          size="large"
          landmark={false}
        />
      </div>
      {body === null ? null : <div className="tw-mt-8">{body}</div>}
    </div>
  );
}
