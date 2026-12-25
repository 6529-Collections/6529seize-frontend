import {
  type DisplayLink,
  museumText,
} from "@/components/museum/catalogue/museumText";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Breadcrumbs } from "@/components/museum/catalogue/Breadcrumbs";
import { museumMetadata } from "@/components/museum/catalogue/metadata";
import { LIST_LINK } from "@/components/museum/catalogue/styles";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import { museumRoutes } from "@/lib/museum/catalogue/routes";
import { getCatalogue } from "@/lib/museum/catalogue/runtime.server";
import {
  ReadingHeader,
  ReadingPage,
  ReadingSection,
  ReadingUnavailable,
} from "../../_reading/ReadingParts";
import { standardsAreGrouped, standardsGroups } from "../aboutTexts";

const locale = DEFAULT_LOCALE;

export const metadata: Metadata = museumMetadata({
  title: t(locale, "museum.catalogue.about.standards.title"),
  description: t(locale, "museum.catalogue.about.standards.description"),
  path: museumRoutes.aboutStandards,
});

type StandardsGroup = ReturnType<typeof standardsGroups>[number];

/** Each group's heading, its anchor, and the line under it, if any. */
const GROUP_COPY: Readonly<
  Record<
    StandardsGroup["key"],
    {
      readonly id: string;
      readonly heading: MessageKey;
      readonly gloss: MessageKey | null;
    }
  >
> = {
  adoptedStandard: {
    id: "adopted-standards",
    heading: "museum.catalogue.about.standards.group.adoptedStandard",
    gloss: null,
  },
  museumStandard: {
    id: "written-by-the-museum",
    heading: "museum.catalogue.about.standards.group.museumStandard",
    gloss: null,
  },
  report: {
    id: "reports",
    heading: "museum.catalogue.about.standards.group.report",
    gloss: "museum.catalogue.about.standards.group.reportGloss",
  },
};

/**
 * Titles, one per item, with markers and a gap wider than a wrapped line,
 * so a title's second line never reads as an item of its own.
 */
function TitleList({ links }: Readonly<{ links: readonly DisplayLink[] }>) {
  return (
    <ul className="tw-m-0 tw-max-w-3xl tw-list-disc tw-space-y-4 tw-pl-5 marker:tw-text-iron-500">
      {links.map((link) => (
        <li key={link.href} className="tw-pl-1 tw-text-base tw-leading-7">
          <Link href={link.href} prefetch={false} className={LIST_LINK}>
            {link.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function GroupSection({ group }: Readonly<{ group: StandardsGroup }>) {
  const copy = GROUP_COPY[group.key];
  return (
    <ReadingSection id={copy.id} heading={museumText(copy.heading)}>
      {copy.gloss === null ? null : (
        <p className="tw-m-0 tw-mb-4 tw-text-base tw-leading-7 tw-text-iron-300">
          {museumText(copy.gloss)}
        </p>
      )}
      <TitleList links={group.links} />
    </ReadingSection>
  );
}

/**
 * The Museum's standards, each on its own page under About: the outside
 * standards it adopted, those it wrote, and the reports that measure
 * records against them,
 * each group A to Z under its heading. Until the records class any text as
 * adopted or as a report, the standards are one list with no headings.
 */
export default async function MuseumStandardsPage() {
  await connection();
  const title = museumText("museum.catalogue.about.standards.title");
  const state = await getCatalogue();
  if (state.status !== "ready") {
    return (
      <ReadingUnavailable
        title={title}
        retryHref={museumRoutes.aboutStandards}
      />
    );
  }
  const groups = standardsGroups(state.catalogue.aboutTexts);
  return (
    <ReadingPage>
      <Breadcrumbs
        items={[
          {
            labelKey: "museum.catalogue.shell.name",
            href: museumRoutes.home,
          },
          {
            labelKey: "museum.catalogue.about.title",
            href: museumRoutes.about,
          },
          {
            labelKey: "museum.catalogue.about.standards.title",
            href: museumRoutes.aboutStandards,
          },
        ]}
      />
      <ReadingHeader title={title}>
        <p className="tw-m-0 tw-mt-5 tw-text-lg tw-leading-8 tw-text-iron-200">
          {museumText("museum.catalogue.about.standards.intro")}
        </p>
      </ReadingHeader>
      {standardsAreGrouped(groups) ? (
        groups.map((group) => <GroupSection key={group.key} group={group} />)
      ) : (
        <TitleList links={groups.flatMap((group) => group.links)} />
      )}
    </ReadingPage>
  );
}
