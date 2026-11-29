import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Fragment, type ReactNode } from "react";
import { formatList } from "@/i18n/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t, tRich } from "@/i18n/messages";
import type { OnchainMuseumRecord } from "@/lib/museum/onchain/museum";
import {
  bodyText,
  cleanLabel,
  documentPath,
  familyOf,
  identifiersOf,
  ONCHAIN_MUSEUM_BASE_PATH,
  ONCHAIN_MUSEUM_TEXTS_HREF,
  onchainMuseumRecordHref,
  parseSubjectIdParam,
} from "@/lib/museum/onchain/fields";
import type {
  OnchainEdge,
  OnchainMuseumView,
} from "@/lib/museum/onchain/presentation";
import {
  publishedImageOf,
  publishesFile,
} from "@/lib/museum/onchain/recordData";
import {
  mediaProfile,
  mediaTypeParts,
} from "@/lib/museum/onchain/recordFormat";
import { textsNaming } from "@/lib/museum/onchain/texts";
import { layoutOnchainText } from "@/lib/museum/onchain/textLayout";
import { getOnchainMuseum } from "@/lib/museum/onchain/runtime.server";
import {
  collectionOf,
  creatorsOf,
  creditLineOf,
  memberships,
  workImage,
} from "@/lib/museum/onchain/works";
import { formatRecordDate, registryValueLabel } from "../../_components/labels";
import { onchainMuseumMetadata } from "../../_components/metadata";
import {
  FactList,
  formatCount,
  LIST_LINK,
  PageHeading,
  PayloadTree,
  SectionHeading,
  TEXT_LINK,
} from "../../_components/OnchainParts";
import { OnchainFacts } from "../../_components/OnchainFacts";
import { OnchainUnavailable } from "../../_components/OnchainUnavailable";
import { EntityLink, RecordLinks } from "../../_components/RecordFacts";
import { onchainMuseumView } from "../../_components/view";
import { captionFacts } from "../_components/captionFacts";
import { MediaFigure, RecordFigure } from "../_components/RecordFigure";
import {
  HeadingAside,
  recordTitle,
  sameLabelKinds,
} from "../_components/RecordSummary";
import { noteHref, RecordText } from "../_components/RecordText";

const locale = DEFAULT_LOCALE;
const NO_COMMIT = /^0x0*$/u;

interface OnchainRecordRouteProps {
  readonly params: Promise<{ subjectId: string }>;
}

async function loadRecord(
  params: OnchainRecordRouteProps["params"]
): Promise<
  | { view: OnchainMuseumView; record: OnchainMuseumRecord }
  | "unavailable"
  | null
> {
  const { subjectId } = await params;
  const id = parseSubjectIdParam(subjectId);
  if (id === null) return null;
  const state = await getOnchainMuseum();
  if (state.status !== "ready") return "unavailable";
  const view = onchainMuseumView(state.snapshot);
  const record = view.find(id);
  return record === null ? null : { view, record };
}

export async function generateMetadata({
  params,
}: OnchainRecordRouteProps): Promise<Metadata> {
  await connection();
  const loaded = await loadRecord(params);
  const title =
    loaded === null || loaded === "unavailable"
      ? t(locale, "museum.onchain.title")
      : recordTitle(loaded.view, loaded.record);
  return onchainMuseumMetadata(title, t(locale, "museum.onchain.description"));
}

/** Text groups for the sets and programs a work belongs to. */
function workTextGroups(view: OnchainMuseumView, record: OnchainMuseumRecord) {
  const contexts = new Set(
    ["accession", "acquisition", "program"].flatMap((key) =>
      memberships(view, record, key).map((item) => item.subjectId)
    )
  );
  // One link per context: a program's texts sit in several folders.
  const seen = new Set<string>();
  return view.textGroups.filter((group) => {
    const context = group.contextSubjectId;
    if (context === null || !contexts.has(context) || seen.has(context)) {
      return false;
    }
    seen.add(context);
    return true;
  });
}

/** Texts that name this work or artist, and the text groups it belongs to. */
function RelatedTexts({
  view,
  record,
}: Readonly<{ view: OnchainMuseumView; record: OnchainMuseumRecord }>) {
  const groupKey = view.groupKeyOf(record);
  if (groupKey !== "work" && groupKey !== "artist") return null;
  const texts = textsNaming(
    view,
    bodyText(record, "label") ?? record.label,
    groupKey === "work" ? "equals" : "includes"
  );
  const groups = groupKey === "work" ? workTextGroups(view, record) : [];
  if (texts.length === 0 && groups.length === 0) return null;
  return (
    <section aria-labelledby="record-texts" className="tw-mb-10">
      <SectionHeading id="record-texts">
        {t(locale, "museum.onchain.record.texts")}
      </SectionHeading>
      <div className="tw-mt-4 tw-space-y-2 tw-text-base">
        <RecordLinks view={view} records={texts.slice(0, 12)} />
        {groups.length === 0 ? null : (
          <ul className="tw-m-0 tw-list-none tw-space-y-1 tw-p-0">
            {groups.map((group) => (
              <li key={group.key}>
                <Link
                  href={`${ONCHAIN_MUSEUM_TEXTS_HREF}#${group.anchor}`}
                  className={LIST_LINK}
                >
                  {t(locale, "museum.onchain.record.allTexts", {
                    group: group.heading,
                  })}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

/** The record's relations, by kind and direction. */
function connectionGroups(
  view: OnchainMuseumView,
  record: OnchainMuseumRecord
): Map<string, OnchainEdge[]> {
  const groups = new Map<string, OnchainEdge[]>();
  for (const edge of view.edgesOf(record)) {
    // What an artist created splits into works and everything else.
    const works =
      edge.kind === "created_by" &&
      edge.direction === "in" &&
      edge.other !== null &&
      view.groupKeyOf(edge.other) === "work";
    const key = works ? "created_by.in.work" : `${edge.kind}.${edge.direction}`;
    groups.set(key, [...(groups.get(key) ?? []), edge]);
  }
  return groups;
}

/** A work's year and accession number, beside its name in a list. */
function WorkDetail({
  view,
  record,
}: Readonly<{ view: OnchainMuseumView; record: OnchainMuseumRecord }>) {
  if (view.groupKeyOf(record) !== "work") return null;
  const date = bodyText(record, "date");
  const parts = [
    date === null ? null : formatRecordDate(date),
    identifiersOf(record, "accession_number")[0] ?? null,
  ].filter((part): part is string => part !== null);
  return parts.length === 0 ? null : (
    <span className="tw-text-iron-400">{parts.join(" · ")}</span>
  );
}

/** A still image a work's media record catalogues without publishing its file. */
function isUnpublishedStill(record: OnchainMuseumRecord): boolean {
  return (
    familyOf(record) === "PRV_ENTITY" &&
    record.profile?.kind === "digital_object" &&
    mediaTypeParts(mediaProfile(record)?.["media_type"])?.kind === "image" &&
    !publishesFile(record)
  );
}

function ConnectionItem({
  view,
  edge,
  kind,
  stillNote,
}: Readonly<{
  view: OnchainMuseumView;
  edge: OnchainEdge;
  kind: string | undefined;
  stillNote: boolean;
}>) {
  return (
    <li className="tw-flex tw-flex-wrap tw-items-baseline tw-gap-x-3 tw-gap-y-1 tw-text-sm tw-leading-6">
      <EntityLink link={view.resolveRef(edge.otherRef)} />
      {kind === undefined ? null : (
        <span className="tw-text-iron-400">{kind}</span>
      )}
      {edge.other === null ? null : (
        <WorkDetail view={view} record={edge.other} />
      )}
      {stillNote ? (
        <span className="tw-text-iron-400">
          {t(locale, "museum.onchain.record.stillNotPublished")}
        </span>
      ) : null}
      <Link
        href={onchainMuseumRecordHref(edge.relation.subjectId)}
        aria-label={t(locale, "museum.onchain.record.relationRecordFor", {
          relation: view.labelOf(edge.relation),
        })}
        className="hover:tw-text-primary-200 tw-text-xs tw-text-iron-400 tw-underline tw-decoration-iron-600 tw-underline-offset-4 focus-visible:tw-rounded-sm focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
      >
        {t(locale, "museum.onchain.record.relationRecord")}
      </Link>
    </li>
  );
}

function Connections({
  view,
  record,
}: Readonly<{ view: OnchainMuseumView; record: OnchainMuseumRecord }>) {
  if (familyOf(record) !== "PRV_ENTITY") return null;
  const groups = connectionGroups(view, record);
  if (groups.size === 0) return null;
  const noImage =
    view.groupKeyOf(record) === "work" && workImage(view, record) === null;
  return (
    <section aria-labelledby="record-connections" className="tw-mb-10">
      <SectionHeading id="record-connections">
        {t(locale, "museum.onchain.record.relations")}
      </SectionHeading>
      <div className="tw-mt-4 tw-grid tw-gap-x-10 tw-gap-y-6 md:tw-grid-cols-2">
        {[...groups.entries()].map(([key, edges]) => {
          const headingId = `connections-${key.replaceAll(/[^a-z]+/gu, "-")}`;
          const kinds = sameLabelKinds(
            view,
            edges.map((edge) => edge.other)
          );
          return (
            <div key={key} className="tw-min-w-0">
              <h3
                id={headingId}
                className="tw-m-0 tw-mb-2 tw-text-base tw-font-semibold tw-text-iron-100"
              >
                {registryValueLabel("connection", key)}{" "}
                <span className="tw-text-sm tw-font-normal tw-text-iron-400">
                  ({edges.length})
                </span>
              </h3>
              <ul
                aria-labelledby={headingId}
                className="tw-m-0 tw-list-none tw-space-y-2 tw-p-0"
              >
                {edges.map((edge) => (
                  <ConnectionItem
                    key={edge.relation.subjectId}
                    view={view}
                    edge={edge}
                    kind={
                      edge.other === null
                        ? undefined
                        : kinds.get(edge.other.subjectId)
                    }
                    stillNote={
                      key === "documents.in" &&
                      noImage &&
                      edge.other !== null &&
                      isUnpublishedStill(edge.other)
                    }
                  />
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/**
 * An artist's place in the Museum, for the opening of the artist's record:
 * the works in the collection and the accessions they came through, then the
 * works selected but not held.
 */
function artistStanding(
  view: OnchainMuseumView,
  record: OnchainMuseumRecord
): string | null {
  if (view.groupKeyOf(record) !== "artist") return null;
  const works = view.snapshot.records.filter(
    (item) =>
      view.groupKeyOf(item) === "work" &&
      creatorsOf(view, item).some(
        (creator) => creator.subjectId === record.subjectId
      )
  );
  const held = works.filter((item) => collectionOf(view, item) !== null);
  const selected = works.length - held.length;
  const accessions = [
    ...new Set(
      held.flatMap((item) =>
        memberships(view, item, "accession").map((a) => view.labelOf(a))
      )
    ),
  ];
  const parts: string[] = [];
  if (held.length > 0) {
    parts.push(
      t(
        locale,
        held.length === 1
          ? "museum.onchain.artist.heldOne"
          : "museum.onchain.artist.held",
        {
          count: formatCount(held.length),
          accessions: formatList(locale, accessions),
        }
      )
    );
  }
  if (selected > 0) {
    parts.push(
      t(
        locale,
        selected === 1
          ? "museum.onchain.artist.selectedOne"
          : "museum.onchain.artist.selected",
        { count: formatCount(selected) }
      )
    );
  }
  return parts.length === 0 ? null : parts.join(" ");
}

/** A media record's file, shown when it is the published image of a work. */
function PublishedMedia({
  view,
  record,
}: Readonly<{ view: OnchainMuseumView; record: OnchainMuseumRecord }>) {
  const published = publishedImageOf(view, record);
  if (published === null) return null;
  const parts = tRich<ReactNode>(
    locale,
    "museum.onchain.media.publishedImage",
    {
      work: (
        <Link
          href={onchainMuseumRecordHref(published.work.subjectId)}
          className={TEXT_LINK}
        >
          {view.labelOf(published.work)}
        </Link>
      ),
    }
  );
  return (
    <MediaFigure
      image={published.image.image}
      caption={parts.map((part, index) => (
        // The parts are a fixed template's pieces, in order.
        <Fragment key={index}>{part}</Fragment>
      ))}
    />
  );
}

export default async function OnchainMuseumRecordPage({
  params,
}: OnchainRecordRouteProps) {
  await connection();
  const loaded = await loadRecord(params);
  if (loaded === "unavailable") {
    const { subjectId } = await params;
    return (
      <OnchainUnavailable
        retryHref={`${ONCHAIN_MUSEUM_BASE_PATH}/records/${encodeURIComponent(subjectId)}`}
      />
    );
  }
  if (loaded === null) notFound();
  const { view, record } = loaded;
  const isDocument = familyOf(record) === "PRV_DOCUMENT";
  const release = view.snapshot.registry.releases.find(
    (item) => item.releaseId === record.version.releaseId
  );
  const sourceCommit =
    release === undefined || NO_COMMIT.test(release.sourceCommit)
      ? null
      : release.sourceCommit.slice(2);
  const image = workImage(view, record);
  const creditShown =
    image !== null &&
    image.recordedCredit !== null &&
    image.recordedCredit === creditLineOf(view, record);
  const caption = captionFacts(view, record, { creditShown });
  const text = record.text?.state === "verified" ? record.text.text : null;
  const layout = text === null ? null : layoutOnchainText(text, noteHref);
  const subtitle =
    layout?.subtitle === null || layout?.subtitle === undefined
      ? artistStanding(view, record)
      : cleanLabel(layout.subtitle);
  const sourcePath = documentPath(record);

  return (
    <article data-verification-state={record.state}>
      <p className="tw-m-0 tw-mb-6 tw-text-sm">
        <Link
          href={
            isDocument ? ONCHAIN_MUSEUM_TEXTS_HREF : ONCHAIN_MUSEUM_BASE_PATH
          }
          className={TEXT_LINK}
        >
          {t(
            locale,
            isDocument
              ? "museum.onchain.record.backToTexts"
              : "museum.onchain.record.backToIndex"
          )}
        </Link>
      </p>
      <PageHeading
        eyebrow={view.kindOf(record)}
        title={recordTitle(view, record)}
        intro={
          subtitle === null ? undefined : (
            <p className="tw-m-0 tw-text-lg tw-leading-7 tw-text-iron-200 sm:tw-text-xl sm:tw-leading-8">
              {subtitle}
            </p>
          )
        }
        aside={<HeadingAside view={view} record={record} />}
      />
      {image === null ? (
        <PublishedMedia view={view} record={record} />
      ) : (
        <RecordFigure view={image} eager />
      )}

      {layout === null ? null : (
        <RecordText
          layout={layout}
          sourceCommit={sourceCommit}
          sourcePath={sourcePath ?? undefined}
        />
      )}

      {caption.length === 0 ? null : (
        <section aria-labelledby="record-caption" className="tw-mb-10">
          <SectionHeading id="record-caption">
            {t(locale, "museum.onchain.record.caption")}
          </SectionHeading>
          <div className="tw-mt-4">
            <FactList facts={caption} />
          </div>
        </section>
      )}
      <RelatedTexts view={view} record={record} />
      <Connections view={view} record={record} />
      <OnchainFacts
        record={record}
        fixture={view.snapshot.source === "fixture"}
        sourceCommit={sourceCommit}
        sourcePath={sourcePath}
      />

      {record.content === null ? null : (
        <section aria-labelledby="record-payload" className="tw-mb-10">
          <SectionHeading id="record-payload">
            {t(locale, "museum.onchain.record.payload")}
          </SectionHeading>
          <details className="tw-mt-4">
            <summary className="tw-cursor-pointer tw-text-sm tw-text-primary-300 focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400">
              {t(locale, "museum.onchain.record.payloadSummary")}
            </summary>
            <div className="tw-mt-4">
              <PayloadTree payload={record.content.payload} />
            </div>
          </details>
        </section>
      )}
    </article>
  );
}
