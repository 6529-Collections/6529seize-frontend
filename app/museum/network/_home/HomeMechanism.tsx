"use client";

import "@/i18n/namespaces/museum-catalogue";
import Link from "next/link";
import { useId, useRef, useState, type ReactNode } from "react";
import { ArtworkViewer } from "@/components/museum/catalogue/ArtworkViewer";
import { StatusLabel } from "@/components/museum/catalogue/StatusLabel";
import { formatInteger } from "@/i18n/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import type {
  AcquisitionPath,
  CatalogueImage,
  CatalogueStatus,
} from "@/lib/museum/catalogue/types";
import { countText } from "./homeFormat";
import { routeGeometry, type RouteGeometry } from "./mechanismGeometry";

const locale = DEFAULT_LOCALE;

export interface MechanismWork {
  readonly id: string;
  readonly href: string;
  /** "Artist, Title, date", for the accessible name. */
  readonly caption: string;
  readonly artists: string;
  readonly title: string;
  readonly date: string | null;
  readonly image: CatalogueImage;
  readonly acquisitionSlug: string;
  /** Only works in the Collection sit at the Collection stage. */
  readonly stage: "acquisition" | "collection";
  readonly status: CatalogueStatus | null;
  /** Its record states a program selected it and it is not yet minted. */
  readonly selectedUnminted: boolean;
}

export interface MechanismPath {
  readonly path: AcquisitionPath;
  readonly acquisitionSlugs: readonly string[];
  readonly workTotal: number;
  /** Thumbnails, capped. */
  readonly works: readonly MechanismWork[];
  /** Works on the path without a thumbnail here. */
  readonly more: number;
  /** Where "+N" leads: the path's works in the Collection, or Acquisitions. */
  readonly moreHref: string;
  /** Its acquisitions have no status yet: the works are selected, not acquired. */
  readonly selectionOnly: boolean;
  /** The route is drawn to the Collection: an untravelled path, or one with works there. */
  readonly reachesCollection: boolean;
  /** Its acquisitions the 6529 Network voted on, each by itself. */
  readonly votedAcquisitions: number;
  /** Its acquisitions the 6529 Network approved only in advance. */
  readonly advanceAcquisitions: number;
}

interface HomeMechanismProps {
  readonly paths: readonly MechanismPath[];
  /** Server-rendered facts for each acquisition, by slug. */
  readonly acquisitionFacts: Readonly<Record<string, ReactNode>>;
  readonly initialPath: AcquisitionPath;
}

type Selection =
  | { readonly kind: "path"; readonly path: AcquisitionPath }
  | {
      readonly kind: "work";
      readonly path: AcquisitionPath;
      readonly workId: string;
    };

const STAGE_KEYS: readonly MessageKey[] = [
  "museum.catalogue.home.stage.funders",
  "museum.catalogue.home.stage.proposal",
  "museum.catalogue.home.stage.decision",
  "museum.catalogue.home.stage.acquisition",
  "museum.catalogue.home.stage.collection",
];

const PATH_KEYS: Readonly<Record<AcquisitionPath, MessageKey>> = {
  gift: "museum.catalogue.home.path.gift",
  communityPurchase: "museum.catalogue.home.path.communityPurchase",
  memeCardFunding: "museum.catalogue.home.path.memeCardFunding",
  openCall: "museum.catalogue.home.path.openCall",
};

const DEFINITION_KEYS: Readonly<Record<AcquisitionPath, MessageKey>> = {
  gift: "museum.catalogue.home.definition.gift",
  communityPurchase: "museum.catalogue.home.definition.communityPurchase",
  memeCardFunding: "museum.catalogue.home.definition.memeCardFunding",
  openCall: "museum.catalogue.home.definition.openCall",
};

const FOCUS =
  "focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-300 focus-visible:tw-ring-offset-2 focus-visible:tw-ring-offset-black";
const FADE =
  "tw-transition-[opacity,stroke,color,box-shadow] tw-duration-300 motion-reduce:tw-transition-none";
const SMALL_CAPS =
  "tw-text-sm tw-font-medium tw-tracking-[0.06em] tw-text-iron-400 [font-variant-caps:all-small-caps]";

function pathSummary(path: MechanismPath): string | null {
  if (path.acquisitionSlugs.length === 0) return null;
  if (path.selectionOnly) {
    return path.workTotal === 0
      ? null
      : countText(
          path.workTotal,
          "museum.catalogue.home.worksSelectedOne",
          "museum.catalogue.home.worksSelected"
        );
  }
  const parts = [
    countText(
      path.acquisitionSlugs.length,
      "museum.catalogue.home.acquisitionCountOne",
      "museum.catalogue.home.acquisitionCount"
    ),
  ];
  if (path.workTotal > 0) {
    parts.push(
      countText(
        path.workTotal,
        "museum.catalogue.home.workCountOne",
        "museum.catalogue.home.workCount"
      )
    );
  }
  return parts.join(" · ");
}

/**
 * Brings the facts panel into view after a work is chosen, at once under
 * reduced motion.
 */
function revealPanel(panel: { readonly current: HTMLElement | null }) {
  requestAnimationFrame(() => {
    const reduced =
      "matchMedia" in window &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    panel.current?.scrollIntoView({
      block: "nearest",
      behavior: reduced ? "auto" : "smooth",
    });
  });
}

/** The line for acquisitions of one kind: all voted on, or all approved in advance. */
function oneKindSummary(
  kind: "voted" | "advance",
  count: number,
  total: number
): string {
  const voted = kind === "voted";
  if (total === 1) {
    return voted
      ? t(locale, "museum.catalogue.home.votedAcquisitionOne")
      : t(locale, "museum.catalogue.home.approvedAcquisitionOne");
  }
  const totalText = formatInteger(locale, total);
  if (count >= total) {
    return voted
      ? t(locale, "museum.catalogue.home.votedAcquisitionsAll", {
          total: totalText,
        })
      : t(locale, "museum.catalogue.home.approvedAcquisitionsAll", {
          total: totalText,
        });
  }
  const shown = formatInteger(locale, count);
  return voted
    ? t(locale, "museum.catalogue.home.votedAcquisitions", {
        voted: shown,
        total: totalText,
      })
    : t(locale, "museum.catalogue.home.approvedAcquisitions", {
        advance: shown,
        total: totalText,
      });
}

/**
 * How many of the path's acquisitions the 6529 Network voted on, and how
 * many more it approved in advance; null for none.
 */
function votedSummary(path: MechanismPath): string | null {
  const total = path.acquisitionSlugs.length;
  const voted = path.votedAcquisitions;
  const advance = path.advanceAcquisitions;
  if (total === 0 || voted + advance <= 0) return null;
  if (voted > 0 && advance > 0) {
    return t(locale, "museum.catalogue.home.votedAcquisitionsAdvance", {
      voted: formatInteger(locale, voted),
      total: formatInteger(locale, total),
      advance: formatInteger(locale, advance),
    });
  }
  return voted > 0
    ? oneKindSummary("voted", voted, total)
    : oneKindSummary("advance", advance, total);
}

/** The path's count of voted acquisitions, under its definition. */
function VotedLine({ path }: { readonly path: MechanismPath }) {
  const text = votedSummary(path);
  if (text === null) return null;
  return (
    <p className="tw-m-0 tw-mt-2 tw-max-w-2xl tw-text-base tw-leading-7 tw-text-iron-300">
      {text}
    </p>
  );
}

type LaneState = "selected" | "preview" | "rest";

function laneStroke(state: LaneState): string {
  if (state === "selected") return "tw-stroke-primary-400";
  if (state === "preview") return "tw-stroke-iron-300";
  return "tw-stroke-iron-600";
}

function labelTone(state: LaneState, dimmed: boolean): string {
  if (state === "selected") return "tw-text-primary-300";
  return dimmed ? "tw-text-iron-400" : "tw-text-iron-100";
}

function laneWidth(state: LaneState, orientation: "horizontal" | "vertical") {
  if (state === "selected") return orientation === "horizontal" ? 2.5 : 2;
  return orientation === "horizontal" ? 1.25 : 1;
}

function Routes({
  geometry,
  orientation,
  states,
  travelled,
  className,
}: {
  readonly geometry: RouteGeometry;
  readonly orientation: "horizontal" | "vertical";
  readonly states: readonly LaneState[];
  readonly travelled: readonly boolean[];
  readonly className: string;
}) {
  // The selected lane is drawn last so it sits above the others.
  const order = states
    .map((state, lane) => ({ state, lane }))
    .sort(
      (left, right) =>
        Number(left.state === "selected") - Number(right.state === "selected")
    );
  const dot = orientation === "horizontal" ? 9 : 7;
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox={geometry.viewBox}
      preserveAspectRatio="none"
      className={className}
    >
      {order.map(({ state, lane }) => {
        const d = geometry.lanes[lane];
        const dots = geometry.dots[lane] ?? [];
        if (d === undefined) return null;
        const dimmed = state === "rest" && states.includes("selected");
        const stroke = laneStroke(state);
        return (
          <g
            key={lane}
            className={`${FADE} ${dimmed ? "tw-opacity-40" : "tw-opacity-100"}`}
          >
            <path
              d={d}
              fill="none"
              strokeWidth={laneWidth(state, orientation)}
              strokeDasharray={travelled[lane] === true ? undefined : "3 5"}
              vectorEffect="non-scaling-stroke"
              className={`${stroke} ${FADE}`}
            />
            {dots.map(([along, across]) => {
              const [x, y] =
                orientation === "horizontal"
                  ? [along, across]
                  : [across, along];
              const tick = orientation === "horizontal" ? "h 0.01" : "v 0.01";
              return (
                <g key={`${along}-${across}`}>
                  <path
                    d={`M ${x} ${y} ${tick}`}
                    strokeWidth={dot + 3}
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                    className="tw-stroke-black"
                  />
                  <path
                    d={`M ${x} ${y} ${tick}`}
                    strokeWidth={dot}
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                    className={`${stroke} ${FADE}`}
                  />
                </g>
              );
            })}
          </g>
        );
      })}
    </svg>
  );
}

/** The thumbnail's name says what it does: it selects the work's route. */
function routeButtonName(work: MechanismWork): string {
  return work.artists === ""
    ? t(locale, "museum.catalogue.home.showRouteNoArtist", {
        title: work.title,
      })
    : t(locale, "museum.catalogue.home.showRoute", {
        title: work.title,
        artists: work.artists,
      });
}

function Thumbnail({
  work,
  pressed,
  dimmed,
  panelId,
  onSelect,
  onPreview,
}: {
  readonly work: MechanismWork;
  readonly pressed: boolean;
  readonly dimmed: boolean;
  readonly panelId: string;
  readonly onSelect: () => void;
  readonly onPreview: (on: boolean) => void;
}) {
  return (
    <li
      className={`tw-pointer-events-auto tw-relative tw-size-11 tw-shrink-0 tw-overflow-hidden tw-bg-iron-950 ${FADE} ${
        dimmed ? "tw-opacity-40" : "tw-opacity-100"
      }`}
    >
      <div
        inert
        className="tw-absolute tw-inset-0 [&>*]:tw-h-full [&>*]:tw-w-full [&_img]:tw-h-full [&_img]:tw-w-full [&_img]:tw-object-cover"
      >
        <ArtworkViewer image={work.image} caption={work.caption} size="card" />
      </div>
      <button
        type="button"
        aria-pressed={pressed}
        aria-controls={panelId}
        aria-label={routeButtonName(work)}
        title={routeButtonName(work)}
        onClick={onSelect}
        onPointerEnter={() => onPreview(true)}
        onPointerLeave={() => onPreview(false)}
        onFocus={() => onPreview(true)}
        onBlur={() => onPreview(false)}
        className={`tw-absolute tw-inset-0 tw-cursor-pointer tw-border-0 tw-bg-transparent tw-p-0 ${FADE} ${FOCUS} ${
          pressed
            ? "tw-shadow-[inset_0_0_0_2px_#528BFF]"
            : "hover:tw-shadow-[inset_0_0_0_1px_#CECFD4]"
        }`}
      />
    </li>
  );
}

/** Works at the Acquisition stage, by status: a status word heads each group. */
const ACQUISITION_GROUPS: readonly {
  readonly status: CatalogueStatus | null;
  readonly label: MessageKey;
}[] = [
  { status: "coming", label: "museum.catalogue.home.worksComingOnPath" },
  { status: "proposed", label: "museum.catalogue.home.worksProposedOnPath" },
  { status: null, label: "museum.catalogue.home.worksSelectedOnPath" },
];

/**
 * A group's status word; for works with none whose records state they were
 * selected and not yet minted, that fact in plain text.
 */
function GroupLabel({
  status,
  works,
}: Readonly<{
  status: CatalogueStatus | null;
  works: readonly MechanismWork[];
}>) {
  if (status !== null) return <StatusLabel status={status} />;
  if (!works.every((work) => work.selectedUnminted)) return null;
  return (
    <span className="tw-text-xs tw-leading-5 tw-text-iron-300">
      {t(locale, "museum.catalogue.home.selectedNote")}
    </span>
  );
}

const STAGE_LABEL =
  "tw-text-xs tw-font-medium tw-tracking-[0.06em] tw-text-iron-500 [font-variant-caps:all-small-caps] lg:tw-hidden";

function MoreWorks({ path }: { readonly path: MechanismPath }) {
  if (path.more <= 0) return null;
  return (
    <Link
      href={path.moreHref}
      className={`hover:tw-text-primary-200 tw-pointer-events-auto tw-inline-flex tw-min-h-11 tw-min-w-11 tw-items-center tw-justify-center tw-rounded-sm tw-px-1 tw-text-sm tw-font-medium tw-text-primary-300 tw-underline tw-decoration-primary-300/40 tw-underline-offset-4 ${FOCUS}`}
    >
      <span aria-hidden="true">
        {t(locale, "museum.catalogue.home.moreWorksVisible", {
          count: formatInteger(locale, path.more),
        })}
      </span>
      <span className="tw-sr-only">
        {countText(
          path.more,
          "museum.catalogue.home.moreWorksOne",
          "museum.catalogue.home.moreWorks"
        )}
      </span>
    </Link>
  );
}

/**
 * The four paths into the Collection drawn through the five stages. Each
 * path and each work is a toggle button; the selected route lights up in
 * the accent color, the others dim, and the facts panel shows what the
 * records establish for it. Only works in the Collection sit at the
 * Collection stage; works coming or selected sit at the Acquisition stage,
 * and a route with none in the Collection stops there.
 */
export function HomeMechanism({
  paths,
  acquisitionFacts,
  initialPath,
}: HomeMechanismProps) {
  const id = useId();
  const panelId = `${id}-facts`;
  const headingId = `${id}-facts-heading`;
  const [selection, setSelection] = useState<Selection>({
    kind: "path",
    path: initialPath,
  });
  const [preview, setPreview] = useState<AcquisitionPath | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const panel = useRef<HTMLDivElement>(null);

  const selectedPath =
    paths.find((path) => path.path === selection.path) ?? paths[0];
  const selectedWork =
    selection.kind === "work"
      ? (selectedPath?.works.find((work) => work.id === selection.workId) ??
        null)
      : null;

  const states: LaneState[] = paths.map((path) => {
    if (path.path === selection.path) return "selected";
    if (path.path === preview) return "preview";
    return "rest";
  });
  const travelled = paths.map((path) => path.acquisitionSlugs.length > 0);
  const reaches = paths.map((path) => path.reachesCollection);
  const horizontal = routeGeometry("horizontal", paths.length, reaches);
  const vertical = routeGeometry("vertical", paths.length, reaches);

  const selectPath = (path: MechanismPath) => {
    setSelection({ kind: "path", path: path.path });
    const label = t(locale, PATH_KEYS[path.path]);
    const summary = pathSummary(path);
    setAnnouncement(
      summary === null
        ? t(locale, "museum.catalogue.home.announcePathEmpty", {
            path: label,
            definition: t(locale, DEFINITION_KEYS[path.path]),
          })
        : t(locale, "museum.catalogue.home.announcePath", {
            path: label,
            summary,
          })
    );
  };

  const selectWork = (path: MechanismPath, work: MechanismWork) => {
    setSelection({ kind: "work", path: path.path, workId: work.id });
    revealPanel(panel);
    setAnnouncement(
      t(locale, "museum.catalogue.home.announceWork", {
        work: work.caption,
        path: t(locale, PATH_KEYS[path.path]),
      })
    );
  };

  const thumbnails = (
    path: MechanismPath,
    works: readonly MechanismWork[],
    label: MessageKey,
    dimmed: boolean
  ) => (
    <ul
      aria-label={t(locale, label, { path: t(locale, PATH_KEYS[path.path]) })}
      className="tw-m-0 tw-flex tw-list-none tw-flex-wrap tw-gap-1.5 tw-p-0"
    >
      {works.map((work) => (
        <Thumbnail
          key={work.id}
          work={work}
          pressed={
            selection.kind === "work" &&
            selection.workId === work.id &&
            selection.path === path.path
          }
          dimmed={dimmed}
          panelId={panelId}
          onSelect={() => selectWork(path, work)}
          onPreview={(on) => setPreview(on ? path.path : null)}
        />
      ))}
    </ul>
  );

  /** The path's thumbnails at the Acquisition and Collection stages. */
  const renderStages = (path: MechanismPath, dimmed: boolean) => {
    const atAcquisition = ACQUISITION_GROUPS.flatMap((group) => {
      const works = path.works.filter(
        (work) => work.stage === "acquisition" && work.status === group.status
      );
      return works.length === 0 ? [] : [{ ...group, works }];
    });
    const inCollection = path.works.filter(
      (work) => work.stage === "collection"
    );
    const showCollection =
      inCollection.length > 0 ||
      (atAcquisition.length === 0 && path.reachesCollection);
    return (
      <>
        {atAcquisition.length === 0 && showCollection ? null : (
          <div className="tw-flex tw-flex-col tw-gap-2 tw-pl-9 lg:tw-relative lg:tw-z-10 lg:tw-col-start-5 lg:tw-justify-self-center lg:tw-bg-black lg:tw-p-2">
            <span aria-hidden="true" className={STAGE_LABEL}>
              {t(locale, "museum.catalogue.home.stage.acquisition")}
            </span>
            {atAcquisition.map((group) => (
              <div
                key={group.status ?? "none"}
                className="tw-flex tw-flex-col tw-items-start tw-gap-1.5"
              >
                <GroupLabel status={group.status} works={group.works} />
                {thumbnails(path, group.works, group.label, dimmed)}
              </div>
            ))}
            {showCollection ? null : <MoreWorks path={path} />}
          </div>
        )}
        {showCollection ? (
          <div className="tw-flex tw-flex-col tw-gap-2 tw-pl-9 lg:tw-col-start-6 lg:tw-pl-4">
            <span aria-hidden="true" className={STAGE_LABEL}>
              {t(locale, "museum.catalogue.home.stage.collection")}
            </span>
            <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-1.5">
              {inCollection.length === 0
                ? null
                : thumbnails(
                    path,
                    inCollection,
                    "museum.catalogue.home.worksInCollectionOnPath",
                    dimmed
                  )}
              <MoreWorks path={path} />
            </div>
          </div>
        ) : null}
      </>
    );
  };

  const shownSlugs =
    selectedWork === null
      ? (selectedPath?.acquisitionSlugs ?? [])
      : [selectedWork.acquisitionSlug];

  return (
    <div>
      <div className="lg:tw-grid lg:tw-grid-cols-[10.5rem_repeat(4,minmax(0,1fr))_minmax(15rem,1.4fr)] lg:tw-grid-rows-[auto_repeat(4,minmax(5rem,1fr))_auto] lg:tw-gap-x-0">
        <div className="tw-relative lg:tw-contents">
          <Routes
            geometry={vertical}
            orientation="vertical"
            states={states}
            travelled={travelled}
            className="tw-absolute tw-left-0 tw-top-0 tw-h-full tw-w-24 lg:tw-hidden"
          />
          <ol
            aria-label={t(locale, "museum.catalogue.home.stagesLabel")}
            className="tw-m-0 tw-list-none tw-p-0 tw-pl-28 lg:tw-col-span-5 lg:tw-col-start-2 lg:tw-row-start-1 lg:tw-grid lg:tw-grid-cols-subgrid lg:tw-pb-5 lg:tw-pl-0"
          >
            {STAGE_KEYS.map((key, index) => (
              <li
                key={key}
                className={`tw-flex tw-h-14 tw-items-center lg:tw-h-auto lg:tw-items-end lg:tw-px-2 ${
                  index === STAGE_KEYS.length - 1
                    ? "lg:tw-justify-start"
                    : "lg:tw-justify-center lg:tw-text-center"
                }`}
              >
                <span className={SMALL_CAPS}>{t(locale, key)}</span>
              </li>
            ))}
          </ol>
        </div>
        <Routes
          geometry={horizontal}
          orientation="horizontal"
          states={states}
          travelled={travelled}
          className="tw-hidden tw-h-full tw-min-h-0 tw-w-full lg:tw-col-span-4 lg:tw-col-start-2 lg:tw-row-span-4 lg:tw-row-start-2 lg:tw-block"
        />
        <ul
          aria-label={t(locale, "museum.catalogue.home.pathsLabel")}
          className="tw-m-0 tw-mt-8 tw-list-none tw-space-y-6 tw-p-0 lg:tw-col-span-full lg:tw-row-span-4 lg:tw-row-start-2 lg:tw-mt-0 lg:tw-grid lg:tw-grid-cols-subgrid lg:tw-grid-rows-subgrid lg:tw-space-y-0"
        >
          {paths.map((path, lane) => {
            const state = states[lane] ?? "rest";
            const selected = state === "selected";
            const dimmed = !selected && states.includes("selected");
            const summary = pathSummary(path);
            return (
              <li
                key={path.path}
                className="tw-flex tw-flex-col tw-gap-3 lg:tw-pointer-events-none lg:tw-col-span-full lg:tw-grid lg:tw-grid-cols-subgrid lg:tw-items-center lg:tw-gap-0"
              >
                <button
                  type="button"
                  aria-pressed={selected}
                  aria-controls={panelId}
                  onClick={() => selectPath(path)}
                  onPointerEnter={() => setPreview(path.path)}
                  onPointerLeave={() => setPreview(null)}
                  onFocus={() => setPreview(path.path)}
                  onBlur={() => setPreview(null)}
                  className={`tw-pointer-events-auto tw-flex tw-min-h-11 tw-w-full tw-cursor-pointer tw-items-center tw-gap-3 tw-rounded-sm tw-border-0 tw-bg-transparent tw-px-0 tw-py-1 tw-text-left lg:tw-col-start-1 lg:tw-pr-4 ${FOCUS}`}
                >
                  <span
                    aria-hidden="true"
                    className={`tw-block tw-h-0.5 tw-w-6 tw-shrink-0 ${FADE} ${
                      selected ? "tw-bg-primary-400" : "tw-bg-iron-600"
                    }`}
                  />
                  <span className="tw-min-w-0">
                    <span
                      className={`tw-block tw-text-base tw-font-semibold tw-leading-6 ${FADE} ${labelTone(state, dimmed)}`}
                    >
                      {t(locale, PATH_KEYS[path.path])}
                    </span>
                    {summary === null ? null : (
                      <span className="tw-block tw-text-xs tw-leading-5 tw-text-iron-500">
                        {summary}
                      </span>
                    )}
                  </span>
                </button>
                {path.works.length === 0 && path.more === 0
                  ? null
                  : renderStages(path, dimmed)}
              </li>
            );
          })}
        </ul>
        <p className="tw-m-0 tw-mt-10 tw-max-w-3xl tw-text-sm tw-leading-6 tw-text-iron-300 lg:tw-col-span-5 lg:tw-col-start-2 lg:tw-row-start-6 lg:tw-mt-6 lg:tw-border-x-0 lg:tw-border-b-0 lg:tw-border-t lg:tw-border-solid lg:tw-border-iron-800 lg:tw-pt-4">
          {t(locale, "museum.catalogue.home.runsCaption")}
        </p>
      </div>

      {selectedPath === undefined ? null : (
        <div
          ref={panel}
          id={panelId}
          role="region"
          aria-labelledby={headingId}
          className="tw-mt-10 tw-scroll-mb-6 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-primary-400/50 tw-pt-6"
        >
          <h3
            id={headingId}
            className="tw-m-0 tw-text-xl tw-font-semibold tw-leading-tight tw-text-iron-50"
          >
            {t(locale, PATH_KEYS[selectedPath.path])}
          </h3>
          <p className="tw-m-0 tw-mt-2 tw-max-w-2xl tw-text-base tw-leading-7 tw-text-iron-300">
            {t(locale, DEFINITION_KEYS[selectedPath.path])}
          </p>
          {selectedWork === null ? <VotedLine path={selectedPath} /> : null}
          {selectedWork === null ? null : (
            <p className="tw-m-0 tw-mt-5 tw-text-base tw-leading-7 tw-text-iron-100">
              <Link
                href={selectedWork.href}
                className={`hover:tw-text-primary-200 tw-text-iron-50 tw-underline tw-decoration-primary-300/50 tw-underline-offset-4 ${FOCUS}`}
              >
                {selectedWork.artists === "" ? null : (
                  <>{selectedWork.artists}, </>
                )}
                <i>{selectedWork.title}</i>
                {selectedWork.date === null ? null : <>, {selectedWork.date}</>}
              </Link>
            </p>
          )}
          {shownSlugs.length === 0 ? null : (
            <ul className="tw-m-0 tw-mt-6 tw-grid tw-list-none tw-gap-x-10 tw-gap-y-8 tw-p-0 md:tw-grid-cols-2">
              {shownSlugs.map((slug) => (
                <li key={slug} className="tw-min-w-0">
                  {acquisitionFacts[slug]}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <p aria-live="polite" className="tw-sr-only">
        {announcement}
      </p>
    </div>
  );
}
