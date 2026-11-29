import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { formatList } from "@/i18n/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import {
  collectionGroups,
  type OnchainCollectionGroup,
} from "@/lib/museum/onchain/collection";
import {
  bodyText,
  identifiersOf,
  ONCHAIN_MUSEUM_TEXTS_HREF,
  onchainMuseumRecordHref,
} from "@/lib/museum/onchain/fields";
import type { OnchainMuseumRecord } from "@/lib/museum/onchain/museum";
import {
  membershipStatusOf,
  mintFactOf,
} from "@/lib/museum/onchain/statements";
import type { OnchainMuseumView } from "@/lib/museum/onchain/presentation";
import {
  collectionOf,
  creatorsOf,
  isGenerative,
  liveGeneratorOf,
  mediumOf,
  workImage,
} from "@/lib/museum/onchain/works";
import type { FilterableGroup, FilterableItem } from "./FilterableGroups";
import { filterableItem, formatCount, TEXT_LINK } from "./OnchainParts";

const locale = DEFAULT_LOCALE;

/** The work's artists, in the record's order, as one phrase. */
function workArtists(
  view: OnchainMuseumView,
  record: OnchainMuseumRecord
): string | undefined {
  const names = creatorsOf(view, record).map((item) => view.labelOf(item));
  return names.length === 0 ? undefined : formatList(locale, names);
}

/**
 * The note on works selected but not held, saying only what their own records
 * state: that the Museum does not hold them, and that their mints are pending.
 */
function selectedNote(selected: readonly OnchainMuseumRecord[]): string {
  return [
    t(locale, "museum.onchain.index.selectedNote"),
    ...(selected.every(
      (record) => membershipStatusOf(record) === "not_in_collection"
    )
      ? [t(locale, "museum.onchain.index.selectedNotHeld")]
      : []),
    ...(selected.every((record) => mintFactOf(record)?.status === "pending")
      ? [t(locale, "museum.onchain.index.selectedMintPending")]
      : []),
  ].join(" ");
}

/** Entity groups whose lists stay closed until asked for or filtered. */
const COLLAPSED_GROUPS = new Set(["agent", "digital_object"]);
/** List-only groups this long open behind a disclosure that shows the count. */
const COLLAPSE_AT = 30;

/**
 * The plain name an accession's works share: their artists, else the
 * acquisition they came through, else the accession's own label.
 */
export function collectionName(
  view: OnchainMuseumView,
  group: OnchainCollectionGroup
): string | null {
  if (group.sharedCreators.length > 0) {
    return formatList(
      locale,
      group.sharedCreators.map((creator) => view.labelOf(creator))
    );
  }
  if (group.sharedAcquisition !== null) {
    return view.labelOf(group.sharedAcquisition);
  }
  return group.accession === null ? null : view.labelOf(group.accession);
}

/** A collection group's heading: its plain name, saying when it is software. */
function collectionHeading(
  view: OnchainMuseumView,
  group: OnchainCollectionGroup
): string {
  const name = collectionName(view, group);
  if (name === null) return t(locale, "museum.onchain.works.collection");
  return group.generative
    ? t(locale, "museum.onchain.index.generativeHeading", { name })
    : name;
}

/** A sentence-case first letter, for a stored fragment shown on its own. */
function sentenceStart(value: string): string {
  return value.charAt(0).toLocaleUpperCase(locale) + value.slice(1);
}

/** A card's second line: the artists and, when recorded, the year. */
function workCaption(
  view: OnchainMuseumView,
  record: OnchainMuseumRecord
): string | undefined {
  const parts = [workArtists(view, record), bodyText(record, "date")].filter(
    (part): part is string => part !== undefined && part !== null
  );
  return parts.length === 0 ? undefined : parts.join(", ");
}

/**
 * A generative work's line: the medium its record states (to the first
 * semicolon, as the work page splits it) and the date when recorded.
 */
function generativeCaption(record: OnchainMuseumRecord): string | undefined {
  const medium = mediumOf(record)?.split(";")[0]?.trim();
  if (medium === undefined || medium === "") return undefined;
  const date = bodyText(record, "date");
  return date === null
    ? sentenceStart(medium)
    : t(locale, "museum.onchain.index.mediumDate", {
        medium: sentenceStart(medium),
        date,
      });
}

function workItem(
  view: OnchainMuseumView,
  record: OnchainMuseumRecord,
  plain: boolean
): FilterableItem {
  const generative = isGenerative(record) && workImage(view, record) === null;
  const caption = plain && generative ? generativeCaption(record) : undefined;
  const generator = generative ? liveGeneratorOf(view, record) : null;
  const item = filterableItem(
    view,
    record,
    caption ?? workCaption(view, record)
  );
  return generator === null
    ? item
    : {
        ...item,
        action: {
          href: generator,
          label: t(locale, "museum.onchain.index.liveGenerator"),
          accessibleName: t(locale, "museum.onchain.index.liveGeneratorFor", {
            title: item.label,
          }),
        },
      };
}

/** Links separated by a middle dot, as one line. */
function DotLine({ parts }: Readonly<{ parts: readonly ReactNode[] }>) {
  return (
    <p className="tw-m-0">
      {parts.map((part, index) => (
        // Parts are fixed in order for the line; they have no other identity.
        <Fragment key={index}>
          {index > 0 ? <span aria-hidden="true"> · </span> : null}
          {part}
        </Fragment>
      ))}
    </p>
  );
}

/**
 * Under a collection group's heading: the accession its works are part of,
 * and the records that state how they entered the collection, or that the
 * registry publishes none.
 */
function CollectionProvenance({
  view,
  group,
  labelId,
}: Readonly<{
  view: OnchainMuseumView;
  group: OnchainCollectionGroup;
  labelId: string;
}>) {
  const { accession, accessionNumber, lot, entryRecords, textGroup } = group;
  if (accession === null || accessionNumber === null) return null;
  const records = [...(lot === null ? [] : [lot]), ...entryRecords];
  return (
    <DotLine
      parts={[
        <Link
          key="accession"
          href={onchainMuseumRecordHref(accession.subjectId)}
          className={TEXT_LINK}
        >
          <span id={labelId}>
            {t(locale, "museum.onchain.index.accessionLine", {
              number: accessionNumber,
            })}
          </span>
        </Link>,
        ...(records.length === 0
          ? [t(locale, "museum.onchain.index.entryNone")]
          : records.map((record) => (
              <Link
                key={record.subjectId}
                href={onchainMuseumRecordHref(record.subjectId)}
                className={TEXT_LINK}
              >
                {view.kindOf(record) || view.labelOf(record)}
              </Link>
            ))),
        ...(textGroup === null
          ? []
          : [
              <Link
                key="texts"
                href={`${ONCHAIN_MUSEUM_TEXTS_HREF}#${textGroup.anchor}`}
                className={TEXT_LINK}
              >
                {t(locale, "museum.onchain.index.accessionTexts", {
                  count: formatCount(textGroup.records.length),
                })}
              </Link>,
            ]),
      ]}
    />
  );
}

/**
 * Works in the collection by accession, pictured accessions first, then the
 * works the Museum selected but does not hold, in smaller frames.
 */
function workGroups(
  view: OnchainMuseumView,
  records: readonly OnchainMuseumRecord[]
): FilterableGroup[] {
  const collectionKicker = t(locale, "museum.onchain.works.collection");
  const held = collectionGroups(view, records).map(
    (group, index): FilterableGroup => {
      const anchor =
        index === 0
          ? "entities-work-collection"
          : `entities-work-collection-${index + 1}`;
      return {
        key: index === 0 ? "work-collection" : `work-collection-${index + 1}`,
        anchor,
        heading: collectionHeading(view, group),
        kicker: collectionKicker,
        intro:
          index === 0
            ? t(locale, "museum.onchain.index.collectionIntro")
            : undefined,
        description: (
          <CollectionProvenance
            view={view}
            group={group}
            labelId={`${anchor}-accession`}
          />
        ),
        descriptionLabelId:
          group.accessionNumber === null ? undefined : `${anchor}-accession`,
        layout: "gallery",
        noImageNote: t(
          locale,
          group.generative
            ? "museum.onchain.index.generativeCaption"
            : "museum.onchain.image.noneList"
        ),
        items: group.works.map((work) =>
          workItem(view, work, group.generative)
        ),
      };
    }
  );
  const selected = records.filter(
    (record) => collectionOf(view, record) === null
  );
  return [
    ...held,
    ...(selected.length === 0
      ? []
      : [
          {
            key: "work-selected",
            anchor: "entities-work-selected",
            heading: t(locale, "museum.onchain.works.selected"),
            description: selectedNote(selected),
            layout: "thumbnails" as const,
            divider: true,
            noImageNote: t(locale, "museum.onchain.image.noneList"),
            items: selected.map((record) => workItem(view, record, false)),
          },
        ]),
  ];
}

/** Every group on the index: works, the other entities, then statements. */
export function indexGroups(view: OnchainMuseumView): FilterableGroup[] {
  const recordsKicker = t(locale, "museum.onchain.records.heading");
  return [
    ...view.entityGroups.flatMap((group): FilterableGroup[] =>
      group.key === "work"
        ? workGroups(view, group.records)
        : [
            {
              key: `entities:${group.key}`,
              anchor: group.anchor,
              heading: group.heading,
              preview:
                COLLAPSED_GROUPS.has(group.key) ||
                group.records.length >= COLLAPSE_AT
                  ? 0
                  : undefined,
              divider: group.key === "artist",
              items: group.records.map((record) =>
                filterableItem(
                  view,
                  record,
                  group.key === "object"
                    ? identifiersOf(record, "accession_number")[0]
                    : undefined
                )
              ),
            },
          ]
    ),
    ...view.recordGroups.map(
      (group): FilterableGroup => ({
        key: `records:${group.key}`,
        anchor: group.anchor,
        heading: group.heading,
        kicker: recordsKicker,
        preview: group.records.length >= COLLAPSE_AT ? 0 : undefined,
        items: group.records.map((record) => filterableItem(view, record)),
      })
    ),
  ];
}
