import Link from "next/link";
import { Fragment } from "react";
import { ethereumAddressUrl } from "@/components/museum/catalogue/explorer";
import {
  FOCUS_RING,
  LIST_LINK,
  SCROLL_AREA,
  TEXT_LINK,
} from "@/components/museum/catalogue/styles";
import { formatInteger } from "@/i18n/format";
import { t, type MessageKey } from "@/i18n/messages";
import { museumRoutes } from "@/lib/museum/catalogue/routes";
import { squiggleRoutes } from "@/lib/museum/squiggle/exhibition";
import { unixDay } from "@/lib/museum/squiggle/format";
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
  locale,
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

function TokenLinks({ tokens }: Readonly<{ tokens: readonly number[] }>) {
  return (
    <>
      {tokens.map((id, index) => (
        <Fragment key={id}>
          {index === 0 ? "" : ", "}
          <Link href={squiggleRoutes.token(id)} className={LIST_LINK}>
            {`#${id}`}
          </Link>
        </Fragment>
      ))}
    </>
  );
}

function recordLabel(
  record: string,
  museum: string,
  tokens: readonly number[]
): string {
  return t(locale, "museum.squiggle.lore.museums.recordLabel", {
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

function MuseumRowHeader({
  name,
  rows,
}: Readonly<{ name: string; rows: number }>) {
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

function MuseumTable({
  museumWork,
}: Readonly<{ museumWork: MuseumWorkRow | null }>) {
  const captionId = "lore-museums-caption";
  const nmName = t(locale, "museum.squiggle.lore.museums.nm.name");
  const nmRecord = t(locale, "museum.squiggle.lore.museums.nm.record");
  return (
    <section
      aria-labelledby="lore-museums"
      className="tw-min-w-0 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-pt-10"
    >
      <h2 id="lore-museums" className={HEADING}>
        {t(locale, "museum.squiggle.lore.museums.heading")}
      </h2>
      <p
        id={captionId}
        className="tw-m-0 tw-mb-4 tw-max-w-3xl tw-text-sm tw-leading-6 tw-text-iron-300"
      >
        <Kind kind="museumRecord" />
        {t(locale, "museum.squiggle.lore.museums.caption")}
      </p>
      {/* On a phone the table scrolls sideways inside its box; the box takes
          focus so a keyboard can scroll it. */}
      <div
        role="region"
        aria-labelledby={captionId}
        tabIndex={0}
        className={`tw-min-w-0 tw-overflow-x-auto tw-pb-2 ${SCROLL_AREA} ${FOCUS_RING}`}
      >
        <table
          aria-labelledby={captionId}
          className="tw-w-full tw-min-w-[54rem] tw-border-collapse tw-text-sm tw-leading-6 tw-text-iron-200"
        >
          <thead>
            <tr>
              <th scope="col" className={`${HEAD_CELL} tw-w-[12rem]`}>
                {t(locale, "museum.squiggle.lore.museums.col.museum")}
              </th>
              <th scope="col" className={`${HEAD_CELL} tw-w-[9.5rem]`}>
                {t(locale, "museum.squiggle.lore.museums.col.accession")}
              </th>
              <th scope="col" className={`${HEAD_CELL} tw-w-[12rem]`}>
                {t(locale, "museum.squiggle.lore.museums.col.tokens")}
              </th>
              <th scope="col" className={HEAD_CELL}>
                {t(locale, "museum.squiggle.lore.museums.col.credit")}
              </th>
              <th scope="col" className={`${HEAD_CELL} tw-w-[10rem] tw-pr-0`}>
                {t(locale, "museum.squiggle.lore.museums.col.record")}
              </th>
            </tr>
          </thead>
          {HOLDINGS.map((holding) => {
            const keys = HOLDING_KEYS[holding.museum];
            const name = t(locale, keys.name);
            const record = t(locale, keys.record);
            return (
              <tbody key={holding.museum}>
                {holding.rows.map((row, index) => (
                  <tr key={row.accession ?? row.tokens.join("-")}>
                    {index === 0 ? (
                      <MuseumRowHeader name={name} rows={holding.rows.length} />
                    ) : null}
                    <td
                      className={`${CELL} tw-whitespace-nowrap tw-tabular-nums`}
                    >
                      {row.accession ??
                        t(locale, "museum.squiggle.lore.museums.yearOnly", {
                          year: row.year,
                        })}
                    </td>
                    <td className={CELL}>
                      <TokenLinks tokens={row.tokens} />
                    </td>
                    <td className={CELL}>{t(locale, row.credit)}</td>
                    <td className={`${CELL} tw-pr-0`}>
                      <a
                        href={row.href}
                        className={LIST_LINK}
                        rel="noopener noreferrer"
                        aria-label={recordLabel(record, name, row.tokens)}
                      >
                        {record}
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            );
          })}
          {museumWork === null ? null : (
            <tbody>
              <tr>
                <MuseumRowHeader name={nmName} rows={1} />
                <td className={`${CELL} tw-whitespace-nowrap tw-tabular-nums`}>
                  {museumWork.objectNumber}
                </td>
                <td className={CELL}>
                  <TokenLinks tokens={[museumWork.token]} />
                </td>
                <td className={CELL}>{museumWork.creditLine}</td>
                <td className={`${CELL} tw-pr-0`}>
                  <Link
                    href={museumRoutes.work(MUSEUM_WORK_ID)}
                    className={LIST_LINK}
                    aria-label={recordLabel(nmRecord, nmName, [
                      museumWork.token,
                    ])}
                  >
                    {nmRecord}
                  </Link>
                </td>
              </tr>
            </tbody>
          )}
        </table>
      </div>
      <p className="tw-m-0 tw-mt-4 tw-max-w-3xl tw-text-sm tw-leading-6 tw-text-iron-400">
        {t(locale, "museum.squiggle.lore.museums.momaNote")}
      </p>
      <div className="tw-mt-4">
        <CrossLink href={`${squiggleRoutes.room("snowfro")}#snowfro-museums`}>
          {t(locale, "museum.squiggle.lore.museums.snowfroLink")}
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
        heading={t(locale, "museum.squiggle.lore.pause.heading")}
        sources={[
          ...(pause === undefined ? [] : [pauseSource(pause)]),
          descriptionSource(),
        ]}
      >
        {pause === undefined ? null : (
          <p>
            {t(locale, "museum.squiggle.lore.pause.chain", {
              date: unixDay(pause.unix),
              block: formatInteger(locale, pause.block),
              minted: formatInteger(locale, pause.publicCount),
              total: formatInteger(locale, pause.total),
            })}
          </p>
        )}
        <p>{t(locale, "museum.squiggle.lore.pause.description")}</p>
        {pause === undefined ? null : (
          <p>
            {t(locale, "museum.squiggle.lore.pause.after", {
              count: formatInteger(locale, pause.reservedCount),
              date: unixDay(pause.lastMintUnix),
            })}
          </p>
        )}
        <CrossLink href={`${squiggleRoutes.room("snowfro")}#snowfro-pause`}>
          {t(locale, "museum.squiggle.lore.pause.snowfroLink")}
        </CrossLink>
      </Story>

      <Story
        id="lore-signature"
        heading={t(locale, "museum.squiggle.lore.signature.heading")}
        sources={[descriptionSource(), textSource(LORE_SOURCES.coindesk)]}
      >
        <p>{t(locale, "museum.squiggle.lore.signature.p1")}</p>
      </Story>

      <Story
        id="lore-squiggledao"
        heading={t(locale, "museum.squiggle.lore.dao.heading")}
        sources={[
          textSource(LORE_SOURCES.daoAbout),
          textSource(LORE_SOURCES.daoTreasury),
          ...(dao === undefined ? [] : [mintSource(dao)]),
          textSource(LORE_SOURCES.daoTimes),
          textSource(LORE_SOURCES.daoPodcast),
        ]}
        {...(dao === undefined ? {} : { figures: <TokenFigure token={dao} /> })}
      >
        <p>{t(locale, "museum.squiggle.lore.dao.p1")}</p>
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
                  date: unixDay(dao.mintUnix),
                  address: external(
                    ethereumAddressUrl(dao.recipient),
                    dao.recipient === SQUIGGLEDAO_TREASURY
                      ? t(locale, "museum.squiggle.lore.dao.treasuryName")
                      : `${dao.recipient.slice(0, 8)}…${dao.recipient.slice(-6)}`
                  ),
                }
              )}
            </>
          )}
        </p>
        <p>{t(locale, "museum.squiggle.lore.dao.media")}</p>
      </Story>

      <Story
        id="lore-curated-traits"
        heading={t(locale, "museum.squiggle.lore.curated.heading")}
        sources={[
          textSource(LORE_SOURCES.curatedTraits),
          textSource(LORE_SOURCES.times015),
        ]}
      >
        <p>
          {rich("museum.squiggle.lore.curated.p1", {
            spectrums: (
              <Link href={squiggleRoutes.room("types")} className={TEXT_LINK}>
                {t(locale, "museum.squiggle.lore.curated.spectrums")}
              </Link>
            ),
          })}
        </p>
      </Story>

      <Story
        id="lore-hyper-pipes"
        heading={t(locale, "museum.squiggle.lore.hyperPipes.heading")}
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
        <p>{t(locale, "museum.squiggle.lore.hyperPipes.p1")}</p>
        {firstHyperPipe === undefined ? null : (
          <p>
            {rich("museum.squiggle.lore.hyperPipes.first", {
              token: tokenLink(firstHyperPipe.id),
              date: unixDay(firstHyperPipe.mintUnix),
            })}
          </p>
        )}
        {chain === null || chain.hyperPipeCount === 0 ? null : (
          <CrossLink href={HYPER_PIPES_HREF}>
            {t(locale, "museum.squiggle.lore.hyperPipes.all", {
              count: proseCount(chain.hyperPipeCount),
            })}
          </CrossLink>
        )}
      </Story>

      <MuseumTable museumWork={museumWork} />
    </div>
  );
}
