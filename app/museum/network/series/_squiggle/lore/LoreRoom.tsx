import {
  museumCount,
  museumUnixDay,
  museumText,
  museumInteger,
} from "@/components/museum/catalogue/museumText";
import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { ethereumAddressUrl } from "@/components/museum/catalogue/explorer";
import {
  FOCUS_RING,
  LIST_LINK,
  SCROLL_AREA,
  TEXT_LINK,
} from "@/components/museum/catalogue/styles";
import type { MessageKey } from "@/i18n/messages";
import { museumRoutes } from "@/lib/museum/catalogue/routes";
import { squiggleRoutes } from "@/lib/museum/squiggle/exhibition";
import { proseCount } from "../numbers/numbersText";
import {
  HOLDINGS,
  LORE_SOURCES,
  MUSEUM_WORK_ID,
  SQUIGGLEDAO_TREASURY,
  type HoldingMuseum,
  type LoreChain,
} from "./loreModel";
import {
  CrossLink,
  descriptionSource,
  external,
  Kind,
  mintSource,
  pauseSource,
  rich,
  Story,
  textSource,
  tokenLink,
  TokenFigure,
} from "./storyParts";

const HEADING =
  "tw-m-0 tw-mb-5 tw-scroll-mt-24 tw-break-words tw-text-2xl tw-font-semibold tw-tracking-tight tw-text-iron-50";

const HOLDING_KEYS: Readonly<
  Record<
    HoldingMuseum,
    { readonly name: MessageKey; readonly record: MessageKey }
  >
> = {
  ica: {
    name: "museum.squiggle.lore.museums.ica.name",
    record: "museum.squiggle.lore.museums.ica.record",
  },
  lacma: {
    name: "museum.squiggle.lore.museums.lacma.name",
    record: "museum.squiggle.lore.museums.lacma.record",
  },
  moma: {
    name: "museum.squiggle.lore.museums.moma.name",
    record: "museum.squiggle.lore.museums.moma.record",
  },
  toledo: {
    name: "museum.squiggle.lore.museums.toledo.name",
    record: "museum.squiggle.lore.museums.toledo.record",
  },
};

const CELL =
  "tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-800 tw-py-3 tw-pr-5 tw-align-top";
const HEAD_CELL =
  "tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-700 tw-pb-2 tw-pr-5 tw-text-left tw-align-bottom tw-text-xs tw-font-medium tw-uppercase tw-tracking-wider tw-text-iron-500";

/** The Explorer, filtered to Hyper Pipes in mint order. */
const HYPER_PIPES_HREF = `${squiggleRoutes.room("squiggles")}?type=Pipe&spectrum=HyperRainbow&sort=minted`;

/** Squiggle links: inline in the table, 44 px tall in the phone list. */
function TokenLinks({
  tokens,
  touch = false,
}: Readonly<{ tokens: readonly number[]; touch?: boolean }>) {
  return (
    <>
      {tokens.map((id, index) => (
        <Fragment key={id}>
          {index === 0 ? "" : ", "}
          <Link
            href={squiggleRoutes.token(id)}
            className={
              touch
                ? `${LIST_LINK} tw-inline-flex tw-min-h-11 tw-items-center`
                : LIST_LINK
            }
          >
            {`#${id}`}
          </Link>
        </Fragment>
      ))}
    </>
  );
}

function recordLabel(
  record: ReactNode,
  museum: ReactNode,
  tokens: readonly number[]
): ReactNode {
  return museumText("museum.squiggle.lore.museums.recordLabel", {
    record,
    museum,
    tokens: tokens.map((id) => `#${id}`).join(", "),
  });
}

/** #6529's row, from the Museum's own catalogue. */
export interface MuseumWorkRow {
  readonly objectNumber: string;
  readonly creditLine: string;
  readonly token: number;
}

/** One accession, as both the table and the phone list show it. */
interface AccessionRow {
  readonly key: string;
  readonly accession: ReactNode;
  readonly tokens: readonly number[];
  readonly credit: ReactNode;
  readonly record: ReactNode;
  readonly recordLabel: ReactNode;
  readonly href: string;
  /** The Museum's own work page, linked inside the site. */
  readonly internal: boolean;
}

interface MuseumEntry {
  readonly key: string;
  readonly name: ReactNode;
  readonly rows: readonly AccessionRow[];
}

/** The museums in table order, the Museum's own #6529 last. */
function museumEntries(museumWork: MuseumWorkRow | null): MuseumEntry[] {
  const entries: MuseumEntry[] = HOLDINGS.map((holding) => {
    const keys = HOLDING_KEYS[holding.museum];
    const name = museumText(keys.name);
    const record = museumText(keys.record);
    return {
      key: holding.museum,
      name,
      rows: holding.rows.map((row) => ({
        key: row.accession ?? row.tokens.join("-"),
        accession:
          row.accession ??
          museumText("museum.squiggle.lore.museums.yearOnly", {
            year: row.year,
          }),
        tokens: row.tokens,
        credit: museumText(row.credit),
        record,
        recordLabel: recordLabel(record, name, row.tokens),
        href: row.href,
        internal: false,
      })),
    };
  });
  if (museumWork !== null) {
    const name = museumText("museum.squiggle.lore.museums.nm.name");
    const record = museumText("museum.squiggle.lore.museums.nm.record");
    entries.push({
      key: "nm",
      name,
      rows: [
        {
          key: museumWork.objectNumber,
          accession: museumWork.objectNumber,
          tokens: [museumWork.token],
          credit: museumWork.creditLine,
          record,
          recordLabel: recordLabel(record, name, [museumWork.token]),
          href: museumRoutes.work(MUSEUM_WORK_ID),
          internal: true,
        },
      ],
    });
  }
  return entries;
}

function RecordLink({
  row,
  className,
}: Readonly<{ row: AccessionRow; className: string }>) {
  const label = (
    <>
      <span aria-hidden="true">{row.record}</span>
      <span className="tw-sr-only">{row.recordLabel}</span>
    </>
  );
  return row.internal ? (
    <Link href={row.href} className={className}>
      {label}
    </Link>
  ) : (
    <a href={row.href} className={className} rel="noopener noreferrer">
      {label}
    </a>
  );
}

function MuseumRowHeader({
  name,
  rows,
}: Readonly<{ name: ReactNode; rows: number }>) {
  return (
    <th
      scope="rowgroup"
      rowSpan={rows}
      className={`${CELL} tw-text-left tw-font-medium tw-text-iron-100`}
    >
      {name}
    </th>
  );
}

const LIST_LABEL = "tw-text-xs tw-leading-6 tw-text-iron-500";
/** A label beside a 44 px link, set on the link's first line. */
const LIST_LABEL_TALL = `${LIST_LABEL} tw-pt-2.5`;

/**
 * Below the small breakpoint: each museum, then each accession's number,
 * Squiggles, credit line and record, so nothing hides behind a sideways
 * scroll.
 */
function MuseumList({
  entries,
  captionId,
}: Readonly<{ entries: readonly MuseumEntry[]; captionId: string }>) {
  return (
    <ul
      aria-labelledby={captionId}
      className="tw-m-0 tw-list-none tw-p-0 sm:tw-hidden"
    >
      {entries.map((entry) => (
        <li
          key={entry.key}
          className="tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-700 tw-py-4"
        >
          <h3 className="tw-m-0 tw-text-base tw-font-semibold tw-leading-6 tw-text-iron-100">
            {entry.name}
          </h3>
          {entry.rows.map((row) => (
            <dl
              key={row.key}
              className="tw-m-0 tw-mt-3 tw-grid tw-grid-cols-[repeat(auto-fit,minmax(min(100%,max(8rem,45%)),1fr))] tw-gap-x-3 tw-text-sm tw-leading-6 tw-text-iron-200"
            >
              <dt className={LIST_LABEL}>
                {museumText("museum.squiggle.lore.museums.col.accession")}
              </dt>
              <dd className="tw-m-0 tw-tabular-nums">{row.accession}</dd>
              <dt className={LIST_LABEL_TALL}>
                {museumText("museum.squiggle.lore.museums.col.tokens")}
              </dt>
              <dd className="tw-m-0">
                <TokenLinks tokens={row.tokens} touch />
              </dd>
              <dt className={LIST_LABEL}>
                {museumText("museum.squiggle.lore.museums.col.credit")}
              </dt>
              <dd className="tw-m-0">{row.credit}</dd>
              <dt className={LIST_LABEL_TALL}>
                {museumText("museum.squiggle.lore.museums.col.record")}
              </dt>
              <dd className="tw-m-0">
                <RecordLink
                  row={row}
                  className={`${LIST_LINK} tw-inline-flex tw-min-h-11 tw-items-center`}
                />
              </dd>
            </dl>
          ))}
        </li>
      ))}
    </ul>
  );
}

function MuseumTable({
  museumWork,
}: Readonly<{ museumWork: MuseumWorkRow | null }>) {
  const captionId = "lore-museums-caption";
  const entries = museumEntries(museumWork);
  return (
    <section
      aria-labelledby="lore-museums"
      className="tw-min-w-0 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-pt-10"
    >
      <h2 id="lore-museums" className={HEADING}>
        {museumText("museum.squiggle.lore.museums.heading")}
      </h2>
      <p
        id={captionId}
        className="tw-m-0 tw-mb-4 tw-max-w-3xl tw-text-sm tw-leading-6 tw-text-iron-300"
      >
        <Kind kind="museum" />
        {museumText("museum.squiggle.lore.museums.caption")}
      </p>
      <MuseumList entries={entries} captionId={captionId} />
      {/* From the small breakpoint up, a table. Where it is wider than the
          page it scrolls sideways inside its box, which takes focus so a
          keyboard can scroll it; relative, so the box clips what it holds
          instead of widening the page. */}
      <div
        role="region"
        aria-labelledby={captionId}
        tabIndex={0}
        className={`tw-relative tw-hidden tw-min-w-0 tw-overflow-x-auto tw-pb-2 sm:tw-block ${SCROLL_AREA} ${FOCUS_RING}`}
      >
        <table
          aria-labelledby={captionId}
          className="tw-w-full tw-min-w-[54rem] tw-border-collapse tw-text-sm tw-leading-6 tw-text-iron-200"
        >
          <thead>
            <tr>
              <th scope="col" className={`${HEAD_CELL} tw-w-[12rem]`}>
                {museumText("museum.squiggle.lore.museums.col.museum")}
              </th>
              <th scope="col" className={`${HEAD_CELL} tw-w-[9.5rem]`}>
                {museumText("museum.squiggle.lore.museums.col.accession")}
              </th>
              <th scope="col" className={`${HEAD_CELL} tw-w-[12rem]`}>
                {museumText("museum.squiggle.lore.museums.col.tokens")}
              </th>
              <th scope="col" className={HEAD_CELL}>
                {museumText("museum.squiggle.lore.museums.col.credit")}
              </th>
              <th scope="col" className={`${HEAD_CELL} tw-w-[10rem] tw-pr-0`}>
                {museumText("museum.squiggle.lore.museums.col.record")}
              </th>
            </tr>
          </thead>
          {entries.map((entry) => (
            <tbody key={entry.key}>
              {entry.rows.map((row, index) => (
                <tr key={row.key}>
                  {index === 0 ? (
                    <MuseumRowHeader
                      name={entry.name}
                      rows={entry.rows.length}
                    />
                  ) : null}
                  <td
                    className={`${CELL} tw-whitespace-nowrap tw-tabular-nums`}
                  >
                    {row.accession}
                  </td>
                  <td className={CELL}>
                    <TokenLinks tokens={row.tokens} />
                  </td>
                  <td className={CELL}>{row.credit}</td>
                  <td className={`${CELL} tw-pr-0`}>
                    <RecordLink row={row} className={LIST_LINK} />
                  </td>
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>
      <p className="tw-m-0 tw-mt-4 tw-max-w-3xl tw-text-sm tw-leading-6 tw-text-iron-400">
        {museumText("museum.squiggle.lore.museums.momaNote")}
      </p>
      <div className="tw-mt-4">
        <CrossLink href={`${squiggleRoutes.room("snowfro")}#snowfro-museums`}>
          {museumText("museum.squiggle.lore.museums.snowfroLink")}
        </CrossLink>
      </div>
    </section>
  );
}

/**
 * The Lore room: the pause as the chain records it, the project's own text,
 * SquiggleDAO and the collectors' names for traits, the Hyper Pipes, and the
 * museums whose own records list Squiggles. Without the token set the
 * stories keep their sourced text and drop what the chain gives.
 */
export function LoreRoom({
  chain,
  museumWork,
}: Readonly<{ chain: LoreChain | null; museumWork: MuseumWorkRow | null }>) {
  const pause = chain?.pause;
  const dao = chain?.dao;
  const firstHyperPipe = chain?.hyperPipes[0];

  return (
    <div className="tw-flex tw-min-w-0 tw-flex-col tw-gap-14">
      <Story
        id="lore-pause"
        heading={museumText("museum.squiggle.lore.pause.heading")}
        sources={[
          ...(pause === undefined ? [] : [pauseSource(pause)]),
          descriptionSource(),
        ]}
      >
        {pause === undefined ? null : (
          <p>
            {museumText("museum.squiggle.lore.pause.chain", {
              date: museumUnixDay(pause.unix),
              block: museumInteger(pause.block),
              minted: museumInteger(pause.publicCount),
              total: museumInteger(pause.total),
            })}
          </p>
        )}
        <p>{museumText("museum.squiggle.lore.pause.description")}</p>
        {pause === undefined ? null : (
          <p>
            {museumText("museum.squiggle.lore.pause.after", {
              count: museumInteger(pause.reservedCount),
              date: museumUnixDay(pause.lastMintUnix),
            })}
          </p>
        )}
        <CrossLink href={`${squiggleRoutes.room("snowfro")}#snowfro-pause`}>
          {museumText("museum.squiggle.lore.pause.snowfroLink")}
        </CrossLink>
      </Story>

      <Story
        id="lore-signature"
        heading={museumText("museum.squiggle.lore.signature.heading")}
        sources={[descriptionSource(), textSource(LORE_SOURCES.coindesk)]}
      >
        <p>{museumText("museum.squiggle.lore.signature.p1")}</p>
      </Story>

      <Story
        id="lore-squiggledao"
        heading={museumText("museum.squiggle.lore.dao.heading")}
        sources={[
          textSource(LORE_SOURCES.daoAbout),
          textSource(LORE_SOURCES.daoTreasury),
          ...(dao === undefined ? [] : [mintSource(dao)]),
          textSource(LORE_SOURCES.daoTimes),
          textSource(LORE_SOURCES.daoPodcast),
        ]}
        {...(dao === undefined
          ? {}
          : { figures: [<TokenFigure key={dao.id} token={dao} />] })}
      >
        <p>{museumText("museum.squiggle.lore.dao.p1")}</p>
        <p>
          {rich("museum.squiggle.lore.dao.liveMint", {
            token: tokenLink(9139),
          })}
          {dao === undefined ? null : (
            <>
              {" "}
              {rich(
                dao.recipient === SQUIGGLEDAO_TREASURY
                  ? "museum.squiggle.lore.dao.mintTreasury"
                  : "museum.squiggle.lore.dao.mintOther",
                {
                  token: tokenLink(dao.id),
                  date: museumUnixDay(dao.mintUnix),
                  address: external(
                    ethereumAddressUrl(dao.recipient),
                    dao.recipient === SQUIGGLEDAO_TREASURY
                      ? museumText("museum.squiggle.lore.dao.treasuryName")
                      : `${dao.recipient.slice(0, 8)}…${dao.recipient.slice(-6)}`
                  ),
                }
              )}
            </>
          )}
        </p>
        <p>{museumText("museum.squiggle.lore.dao.media")}</p>
      </Story>

      <Story
        id="lore-curated-traits"
        heading={museumText("museum.squiggle.lore.curated.heading")}
        sources={[
          textSource(LORE_SOURCES.curatedTraits),
          textSource(LORE_SOURCES.times015),
        ]}
      >
        <p>
          {rich("museum.squiggle.lore.curated.p1", {
            spectrums: (
              <Link
                href={`${squiggleRoutes.room("types")}#spectrums`}
                className={TEXT_LINK}
              >
                {museumText("museum.squiggle.lore.curated.spectrums")}
              </Link>
            ),
          })}
        </p>
        <p>{museumText("museum.squiggle.lore.curated.p2")}</p>
      </Story>

      <Story
        id="lore-hyper-pipes"
        heading={museumText("museum.squiggle.lore.hyperPipes.heading")}
        sources={[
          textSource(LORE_SOURCES.podcast),
          ...(firstHyperPipe === undefined ? [] : [mintSource(firstHyperPipe)]),
        ]}
        {...(chain === null || chain.hyperPipes.length === 0
          ? {}
          : {
              figures: chain.hyperPipes.map((token) => (
                <TokenFigure key={token.id} token={token} />
              )),
            })}
      >
        <p>{museumText("museum.squiggle.lore.hyperPipes.p1")}</p>
        {firstHyperPipe === undefined ? null : (
          <p>
            {rich("museum.squiggle.lore.hyperPipes.first", {
              token: tokenLink(firstHyperPipe.id),
              date: museumUnixDay(firstHyperPipe.mintUnix),
            })}
          </p>
        )}
        {chain === null || chain.hyperPipeCount === 0 ? null : (
          <CrossLink href={HYPER_PIPES_HREF}>
            {museumText("museum.squiggle.lore.hyperPipes.all", {
              count: museumCount(
                chain.hyperPipeCount,
                proseCount(chain.hyperPipeCount)
              ),
            })}
          </CrossLink>
        )}
      </Story>

      <MuseumTable museumWork={museumWork} />
    </div>
  );
}
