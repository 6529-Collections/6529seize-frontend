import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import {
  collectionGroupFor,
  collectionGroups,
  type OnchainCollectionGroup,
} from "@/lib/museum/onchain/collection";
import {
  documentPath,
  ONCHAIN_MUSEUM_BASE_PATH,
  ONCHAIN_MUSEUM_TEXTS_HREF,
} from "@/lib/museum/onchain/fields";
import type { OnchainMuseumRecord } from "@/lib/museum/onchain/museum";
import type { OnchainMuseumView } from "@/lib/museum/onchain/presentation";
import { getOnchainMuseum } from "@/lib/museum/onchain/runtime.server";
import {
  normalizeTitle,
  repeatedTitles,
  textLines,
  type OnchainTextGroup,
  type OnchainTextGroupKind,
  type OnchainTextLine,
} from "@/lib/museum/onchain/texts";
import {
  FilterableGroups,
  type FilterableGroup,
} from "../_components/FilterableGroups";
import { collectionName } from "../_components/indexGroups";
import { codeLabel } from "../_components/labels";
import { onchainMuseumMetadata } from "../_components/metadata";
import {
  filterableItem,
  filterCopy,
  formatCount,
  PageHeading,
  TEXT_LINK,
} from "../_components/OnchainParts";
import { OnchainUnavailable } from "../_components/OnchainUnavailable";
import { SectionChips } from "../_components/SectionChips";
import { onchainMuseumView } from "../_components/view";

const locale = DEFAULT_LOCALE;
/** Entries a group shows before "Show all". */
const GROUP_PREVIEW = 10;

export const metadata: Metadata = onchainMuseumMetadata(
  t(locale, "museum.onchain.texts.title"),
  t(locale, "museum.onchain.texts.description")
);

/** Essays and catalogue entries before the working documents. */
const KIND_ORDER = [
  "essay",
  "catalogue_entry",
  "program_text",
  "dossier",
  "finding_aid",
  "policy_text",
  "report",
];

function kindRank(record: OnchainMuseumRecord): number {
  const index = KIND_ORDER.indexOf(record.profile?.kind ?? "");
  return index === -1 ? KIND_ORDER.length : index;
}

/** A text's kind in plain words; working documents say what they are. */
function kindLabel(view: OnchainMuseumView, line: OnchainTextLine): string {
  if (line.working === "folderGuide") {
    return t(locale, "museum.onchain.texts.kind.folderGuide");
  }
  if (line.working === "processNote") {
    return t(locale, "museum.onchain.texts.kind.processNote");
  }
  return view.kindOf(line.record);
}

/**
 * The folder a text is filed in, as a reader would name it: "Public edition"
 * rather than "Public". Null when the folder only repeats the text's kind, as
 * an essay in "Essays" does.
 */
function folderPhrase(folder: string, kind: string): string | null {
  const noun = folder.toLocaleLowerCase("en-US");
  const kindNoun = kind.toLocaleLowerCase("en-US");
  const singular = noun.endsWith("ies")
    ? `${noun.slice(0, -3)}y`
    : noun.replace(/s$/u, "");
  if (noun === kindNoun || singular === kindNoun) return null;
  return codeLabel("texts.folder", noun.replaceAll(" ", "_"));
}

/** The folder a text is filed in, in words: "public" for ".../public/x.md". */
function folderOf(record: OnchainMuseumRecord): string | null {
  const folder = documentPath(record)?.split("/").at(-2);
  if (folder === undefined) return null;
  const words = folder.replaceAll(/[-_]+/gu, " ").trim();
  return words === "" ? null : words;
}

/** A title with what tells it from a namesake in the same list. */
function qualified(title: string, qualifier: string): string {
  return t(locale, "museum.onchain.texts.titleQualified", {
    title,
    qualifier:
      qualifier.charAt(0).toLocaleLowerCase("en-US") + qualifier.slice(1),
  });
}

/**
 * Titles for one list's texts, each distinct within the list. Texts that
 * share a title are told apart by where they are filed ("Conflict at Its
 * Edges (record description)"), then by kind, then by number.
 */
function listTitles(
  view: OnchainMuseumView,
  lines: readonly OnchainTextLine[]
): ReadonlyMap<string, string> {
  const titles = new Map(
    lines.map((line) => [line.record.subjectId, textTitle(view, line.record)])
  );
  const steps: ((
    line: OnchainTextLine,
    title: string,
    index: number
  ) => string)[] = [
    (line, title) => {
      const folder = folderOf(line.record);
      const phrase =
        folder === null ? null : folderPhrase(folder, kindLabel(view, line));
      return phrase === null ? title : qualified(title, phrase);
    },
    (line, title) => qualified(title, kindLabel(view, line)),
    (_line, title, index) => qualified(title, String(index + 1)),
  ];
  for (const step of steps) {
    const groups = new Map<string, OnchainTextLine[]>();
    for (const line of lines) {
      const key = normalizeTitle(titles.get(line.record.subjectId) ?? "");
      groups.set(key, [...(groups.get(key) ?? []), line]);
    }
    for (const same of groups.values()) {
      if (same.length < 2) continue;
      same.forEach((line, index) => {
        const title = titles.get(line.record.subjectId) ?? "";
        titles.set(line.record.subjectId, step(line, title, index));
      });
    }
  }
  return titles;
}

/** A title of one or two words, such as "Alt text", says nothing on its own. */
function isBareTitle(title: string): boolean {
  return !title.includes(":") && title.split(/\s+/u).length <= 2;
}

/**
 * A text's title in the list. A bare title names the record the text is
 * about, as the other titles do: "Alt text: Themes and Variations #210".
 */
function textTitle(
  view: OnchainMuseumView,
  record: OnchainMuseumRecord
): string {
  const title = view.labelOf(record);
  if (!isBareTitle(title.trim())) return title;
  const subject = view
    .aboutOf(record)
    .find((item) => item.subjectId !== record.subjectId);
  if (subject === undefined) return title;
  const name = view.labelOf(subject);
  // An essay titled "Larry Towell" about Larry Towell already names its subject.
  const folded = (value: string) => value.toLocaleLowerCase("en-US");
  if (
    folded(name).includes(folded(title)) ||
    folded(title).includes(folded(name))
  ) {
    return title;
  }
  return t(locale, "museum.onchain.texts.titleWithSubject", {
    title,
    subject: name,
  });
}

/** A list's items: each text's title, distinct within the list, and its kind. */
function listItems(view: OnchainMuseumView, lines: readonly OnchainTextLine[]) {
  const titles = listTitles(view, lines);
  return lines.map((line) =>
    filterableItem(
      view,
      line.record,
      kindLabel(view, line),
      titles.get(line.record.subjectId)
    )
  );
}

const PROGRAM_KINDS: readonly OnchainTextGroupKind[] = [
  "program",
  "programWorks",
  "programArtists",
];

/** A program's texts, works and artists sit together, in that order. */
function inReadingOrder(
  groups: readonly OnchainTextGroup[]
): OnchainTextGroup[] {
  const bucketOf = (group: OnchainTextGroup) =>
    PROGRAM_KINDS.includes(group.kind)
      ? `program:${group.contextId ?? ""}`
      : group.key;
  const firstIndex = new Map<string, number>();
  groups.forEach((group, index) => {
    const bucket = bucketOf(group);
    if (!firstIndex.has(bucket)) firstIndex.set(bucket, index);
  });
  return groups
    .map((group, index) => ({ group, index }))
    .sort(
      (left, right) =>
        (firstIndex.get(bucketOf(left.group)) ?? 0) -
          (firstIndex.get(bucketOf(right.group)) ?? 0) ||
        PROGRAM_KINDS.indexOf(left.group.kind) -
          PROGRAM_KINDS.indexOf(right.group.kind) ||
        left.index - right.index
    )
    .map(({ group }) => group);
}

interface GroupWords {
  readonly kicker?: string | undefined;
  readonly heading: string;
  readonly chip: string;
  readonly description?: string | undefined;
  readonly headingHref?: string | undefined;
}

/** An accession's texts, named as the index names its works. */
function accessionWords(
  view: OnchainMuseumView,
  group: OnchainTextGroup,
  collection: OnchainCollectionGroup | null
): GroupWords {
  const name = collection === null ? null : collectionName(view, collection);
  const heading = name ?? group.heading;
  return {
    kicker: t(locale, "museum.onchain.texts.kicker.accessions"),
    heading,
    chip: heading,
    description:
      name === null || group.contextId === null
        ? undefined
        : t(locale, "museum.onchain.texts.accessionLine", {
            number: group.contextId,
          }),
    headingHref: group.contextHref ?? undefined,
  };
}

function programWords(group: OnchainTextGroup): GroupWords {
  const name = group.heading;
  const headingKeys = {
    program: "museum.onchain.texts.heading.programTexts",
    programWorks: "museum.onchain.texts.heading.programWorks",
    programArtists: "museum.onchain.texts.heading.programArtists",
  } as const;
  const heading = t(
    locale,
    headingKeys[group.kind as keyof typeof headingKeys]
  );
  return {
    kicker: t(locale, "museum.onchain.texts.kicker.program", { name }),
    heading,
    chip: t(locale, "museum.onchain.texts.chip.named", { name, heading }),
    headingHref:
      group.kind === "program" ? (group.contextHref ?? undefined) : undefined,
  };
}

/**
 * A gift proposal's texts. When the works the proposal's acquisition holds
 * are in the collection, the group says which accession they are part of, so
 * the page states the status the index does.
 */
function proposalWords(
  group: OnchainTextGroup,
  collection: readonly OnchainCollectionGroup[]
): GroupWords {
  const accessioned = collection.find(
    (item) =>
      item.accessionNumber !== null &&
      group.contextSubjectId !== null &&
      item.sharedAcquisition?.subjectId === group.contextSubjectId
  );
  return {
    kicker: t(locale, "museum.onchain.texts.kicker.proposals"),
    heading: group.heading,
    chip: t(locale, "museum.onchain.texts.chip.proposal", {
      name: group.heading,
    }),
    description:
      accessioned?.accessionNumber === null || accessioned === undefined
        ? undefined
        : t(locale, "museum.onchain.texts.proposalAccessioned", {
            number: accessioned.accessionNumber,
          }),
    headingHref: group.contextHref ?? undefined,
  };
}

/**
 * Plain headings for a group: a group within a larger one carries that one
 * as its kicker, so headings read as phrases rather than dotted paths.
 */
function groupWords(
  view: OnchainMuseumView,
  group: OnchainTextGroup,
  collection: readonly OnchainCollectionGroup[]
): GroupWords {
  switch (group.kind) {
    case "accession":
      return accessionWords(
        view,
        group,
        collectionGroupFor(collection, group.contextId)
      );
    case "proposedGift":
      return proposalWords(group, collection);
    case "program":
    case "programWorks":
    case "programArtists":
      return programWords(group);
    case "institutionalPractice": {
      const heading = t(locale, "museum.onchain.texts.heading.practice");
      return { heading, chip: heading };
    }
    case "institutionalProfiles": {
      const heading = t(locale, "museum.onchain.texts.heading.profiles");
      return {
        kicker: t(locale, "museum.onchain.texts.heading.practice"),
        heading,
        chip: heading,
      };
    }
    case "documentation":
      return {
        heading: group.heading,
        chip: group.heading,
        description: t(locale, "museum.onchain.texts.workingDescription"),
      };
    case "policies":
    case "dataArchitecture":
    case "contributing":
    case "other":
      return {
        heading: group.heading,
        chip: group.heading,
        headingHref: group.contextHref ?? undefined,
      };
  }
}

/** The texts page's groups, and a chip for each. */
function textGroups(view: OnchainMuseumView): {
  readonly groups: FilterableGroup[];
  readonly chips: { readonly href: string; readonly label: string }[];
} {
  const repeated = repeatedTitles(view);
  const works = view.entityGroups.find((group) => group.key === "work");
  const collection = collectionGroups(view, works?.records ?? []);
  const ordered = inReadingOrder(view.textGroups).map((group) => ({
    group,
    words: groupWords(view, group, collection),
  }));
  return {
    groups: ordered.map(({ group, words }) => {
      const records = [...group.records].sort(
        (left, right) => kindRank(left) - kindRank(right)
      );
      return {
        key: group.key,
        anchor: group.anchor,
        heading: words.heading,
        kicker: words.kicker,
        headingHref: words.headingHref,
        description: words.description,
        preview: GROUP_PREVIEW,
        items: listItems(view, textLines(view, records, repeated)),
      };
    }),
    chips: ordered.map(({ group, words }) => ({
      href: `#${group.anchor}`,
      label: words.chip,
    })),
  };
}

export default async function OnchainMuseumTextsPage() {
  await connection();
  const state = await getOnchainMuseum();
  if (state.status !== "ready") {
    return <OnchainUnavailable retryHref={ONCHAIN_MUSEUM_TEXTS_HREF} />;
  }
  const view = onchainMuseumView(state.snapshot);
  const { groups, chips } = textGroups(view);

  return (
    <>
      <p className="tw-m-0 tw-mb-6 tw-text-sm">
        <Link href={ONCHAIN_MUSEUM_BASE_PATH} className={TEXT_LINK}>
          {t(locale, "museum.onchain.record.backToIndex")}
        </Link>
      </p>
      <PageHeading
        eyebrow={t(locale, "museum.onchain.eyebrow")}
        title={t(locale, "museum.onchain.texts.heading")}
        intro={
          <>
            <p className="tw-m-0">
              {t(locale, "museum.onchain.texts.summary", {
                count: formatCount(view.texts.length),
              })}
            </p>
            <p className="tw-m-0 tw-mt-2 tw-text-sm tw-text-iron-400">
              {t(locale, "museum.onchain.texts.sourceLanguage")}
            </p>
          </>
        }
      />
      <FilterableGroups
        groups={groups}
        copy={{
          ...filterCopy(),
          showFewer: t(locale, "museum.onchain.index.showFewer"),
        }}
        headingLevel={2}
        afterFilter={<SectionChips links={chips} />}
      />
    </>
  );
}
