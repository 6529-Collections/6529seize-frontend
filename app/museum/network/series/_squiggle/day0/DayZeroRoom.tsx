import {
  museumCount,
  museumLabel,
  museumText,
  museumInteger,
} from "@/components/museum/catalogue/museumText";
import {
  MuseumLabel,
  MuseumTime,
} from "@/components/museum/catalogue/MuseumLanguage";
import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import {
  ethereumAddressUrl,
  ethereumTransactionUrl,
} from "@/components/museum/catalogue/explorer";
import {
  FOCUS_RING,
  SCROLL_AREA,
  TEXT_LINK,
} from "@/components/museum/catalogue/styles";
import "@/i18n/namespaces/museum-squiggle";
import { squiggleRoutes } from "@/lib/museum/squiggle/exhibition";
import type { SquiggleFacts } from "@/lib/museum/squiggle/facts";
import {
  etherFromWei,
  shortHex,
  unixIsoDay,
} from "@/lib/museum/squiggle/format";
import { SQUIGGLE_TYPES } from "@/lib/museum/squiggle/script";
import type {
  LaunchMint,
  SquiggleLaunch,
  SquiggleTokenSet,
} from "@/lib/museum/squiggle/tokenSet";
import { proseCount } from "../numbers/numbersText";
import { SquiggleEther, SquiggleTime } from "../SquiggleValues";
import { SquiggleImage } from "../SquiggleImage";
import {
  artistNameKey,
  dayZeroEvents,
  dayZeroSquiggles,
  editionNumber,
  eventSquiggle,
  timelineSquiggles,
  type DayZeroEvent,
} from "./dayZeroModel";

const H2 =
  "tw-m-0 tw-mb-4 tw-scroll-mt-24 tw-text-2xl tw-font-semibold tw-tracking-tight tw-text-iron-50";
const PROSE = "tw-m-0 tw-max-w-3xl tw-text-base tw-leading-7 tw-text-iron-200";
/** How many of the day's Squiggles the room draws; the rest are a link away. */
const SHOWN = 60;

function eventText(event: DayZeroEvent) {
  const nameKey = artistNameKey(event.artist);
  const project = {
    name: event.name,
    artist: nameKey === null ? event.artist : museumText(nameKey),
  };
  switch (event.kind) {
    case "added":
      return museumText("museum.squiggle.day0.event.added", {
        ...project,
        id: event.projectId,
      });
    case "first":
      return museumText("museum.squiggle.day0.event.first", {
        ...project,
        number: editionNumber(event.mint.tokenId),
        price: <SquiggleEther amount={etherFromWei(event.mint.valueWei)} />,
      });
    case "soldOut":
      return museumText("museum.squiggle.day0.event.soldOut", {
        ...project,
        number: editionNumber(event.mint.tokenId),
        count: museumInteger(event.count),
      });
    case "last":
      return museumText("museum.squiggle.day0.event.last", {
        ...project,
        number: editionNumber(event.mint.tokenId),
        count: museumInteger(event.count),
      });
  }
}

/** A Squiggle drawn beside its timeline entry. */
interface TimelinePicture {
  readonly hash: string;
  readonly type: string;
}

/** A small picture of the entry's Squiggle, linked to its page. */
function EntryPicture({
  token,
  picture,
}: Readonly<{ token: number; picture: TimelinePicture }>) {
  return (
    <Link
      href={squiggleRoutes.token(token)}
      className={`tw-group tw-block tw-w-24 tw-max-w-full tw-shrink-0 tw-no-underline sm:tw-w-32 ${FOCUS_RING}`}
    >
      <span className="tw-block tw-overflow-hidden tw-rounded-sm tw-ring-1 tw-ring-iron-800 group-hover:tw-ring-iron-400">
        <SquiggleImage
          hash={picture.hash}
          label={museumLabel("museum.squiggle.explorer.cardLabel", {
            number: token,
            type: picture.type,
          })}
        />
      </span>
    </Link>
  );
}

function Timeline({
  launch,
  pictures,
}: Readonly<{
  launch: SquiggleLaunch;
  pictures: ReadonlyMap<number, TimelinePicture>;
}>) {
  const events = dayZeroEvents(launch);
  return (
    <ol className="tw-relative tw-m-0 tw-list-none tw-border-x-0 tw-border-y-0 tw-border-l tw-border-solid tw-border-iron-800 tw-p-0 tw-pl-6">
      {events.map((event) => {
        const token = eventSquiggle(event);
        const picture = token === null ? undefined : pictures.get(token);
        return (
          <li
            key={`${event.kind}-${event.projectId}`}
            className="tw-relative tw-pb-7 last:tw-pb-0"
          >
            <span
              aria-hidden="true"
              className={`tw-absolute -tw-left-[1.72rem] tw-top-1.5 tw-size-2.5 tw-rounded-full ${
                event.projectId === 0 ? "tw-bg-primary-300" : "tw-bg-iron-500"
              }`}
            />
            <div className="tw-flex tw-flex-wrap tw-items-start tw-gap-4 sm:tw-gap-6">
              <div className="tw-min-w-0 tw-max-w-2xl tw-flex-[1_1_13rem]">
                <p className="tw-m-0 tw-font-mono tw-text-sm tw-tabular-nums tw-text-iron-400">
                  <SquiggleTime unix={event.unix} />
                </p>
                <p className="tw-m-0 tw-mt-1 tw-text-base tw-leading-7 tw-text-iron-100">
                  {eventText(event)}
                </p>
                <p className="tw-m-0 tw-mt-1 tw-text-xs tw-text-iron-500">
                  {museumText("museum.squiggle.day0.block", {
                    block: museumInteger(event.block),
                  })}{" "}
                  <a
                    href={ethereumTransactionUrl(event.transaction)}
                    className={`${TEXT_LINK} tw-font-mono`}
                    rel="noopener noreferrer"
                  >
                    {shortHex(event.transaction, 10, 6)}
                  </a>
                </p>
              </div>
              {token === null || picture === undefined ? null : (
                <EntryPicture token={token} picture={picture} />
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** One of the first mints, in the parts both layouts show. */
function mintParts(mint: LaunchMint, names: ReadonlyMap<number, string>) {
  const squiggle = mint.projectId === 0;
  const name = squiggle
    ? `${names.get(0) ?? ""} #${mint.tokenId}`
    : `${names.get(mint.projectId) ?? ""} #${editionNumber(mint.tokenId)}`;
  const token = (className: string): ReactNode =>
    squiggle ? (
      <Link href={squiggleRoutes.token(mint.tokenId)} className={className}>
        {name}
      </Link>
    ) : (
      name
    );
  const recipient = (className: string): ReactNode => (
    <a
      href={ethereumAddressUrl(mint.recipient)}
      className={className}
      rel="noopener noreferrer"
    >
      {shortHex(mint.recipient, 8, 4)}
    </a>
  );
  return {
    squiggle,
    token,
    recipient,
    position: museumText("museum.squiggle.day0.position", {
      block: museumInteger(mint.block),
      log: mint.logIndex,
    }),
    paid: museumText("museum.squiggle.token.ether", {
      amount: <SquiggleEther amount={etherFromWei(mint.valueWei)} />,
    }),
  };
}

const MINT_LABEL = "tw-text-iron-500";
const MINT_VALUE = "tw-m-0 tw-tabular-nums tw-text-iron-200";

/**
 * Below the small breakpoint, each mint as a row of its own: time and token,
 * then block and position, price and recipient. From it up, a table.
 */
function FirstMints({ launch }: Readonly<{ launch: SquiggleLaunch }>) {
  const names = new Map(
    launch.projects.map((project) => [project.projectId, project.name])
  );
  const caption = museumText("museum.squiggle.day0.firstCaption");
  return (
    <>
      <MuseumLabel
        as="ol"
        labelName="firstCaption"
        className="tw-m-0 tw-list-none tw-p-0 sm:tw-hidden"
      >
        {launch.firstMints.map((mint) => {
          const parts = mintParts(mint, names);
          return (
            <li
              key={mint.tokenId}
              className={`tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-900 tw-py-2 tw-text-sm tw-leading-6 ${
                parts.squiggle ? "tw-text-iron-50" : "tw-text-iron-300"
              }`}
            >
              <p className="tw-m-0 tw-flex tw-flex-wrap tw-items-center tw-gap-x-3">
                <span className="tw-font-mono tw-tabular-nums">
                  <SquiggleTime unix={mint.unix} />
                </span>
                <span className="tw-font-medium">
                  {parts.token(
                    `${TEXT_LINK} tw-inline-flex tw-min-h-11 tw-items-center`
                  )}
                </span>
              </p>
              <dl className="tw-m-0 tw-flex tw-flex-wrap tw-items-center tw-gap-x-4 tw-text-xs">
                <div className="tw-flex tw-gap-1.5">
                  <dt className={MINT_LABEL}>
                    {museumText("museum.squiggle.day0.col.position")}
                  </dt>
                  <dd className={MINT_VALUE}>{parts.position}</dd>
                </div>
                <div className="tw-flex tw-gap-1.5">
                  <dt className={MINT_LABEL}>
                    {museumText("museum.squiggle.day0.col.price")}
                  </dt>
                  <dd className={MINT_VALUE}>{parts.paid}</dd>
                </div>
                <div className="tw-flex tw-items-center tw-gap-1.5">
                  <dt className={MINT_LABEL}>
                    {museumText("museum.squiggle.day0.col.to")}
                  </dt>
                  <dd className="tw-m-0">
                    {parts.recipient(
                      `${TEXT_LINK} tw-inline-flex tw-min-h-11 tw-items-center tw-font-mono`
                    )}
                  </dd>
                </div>
              </dl>
            </li>
          );
        })}
      </MuseumLabel>
      <div
        className={`tw-relative tw-hidden tw-max-w-full tw-overflow-x-auto sm:tw-block ${SCROLL_AREA}`}
      >
        <table className="tw-w-full tw-min-w-[40rem] tw-border-collapse tw-text-left tw-text-sm tw-leading-6">
          <caption className="tw-sr-only">{caption}</caption>
          <thead>
            <tr className="tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-700 tw-text-iron-400">
              {(["time", "position", "token", "price", "to"] as const).map(
                (column) => (
                  <th
                    key={column}
                    scope="col"
                    className={`tw-py-2 tw-pr-4 tw-font-medium ${column === "price" ? "tw-text-right" : ""}`}
                  >
                    {museumText(`museum.squiggle.day0.col.${column}`)}
                  </th>
                )
              )}
            </tr>
          </thead>
          <tbody>
            {launch.firstMints.map((mint) => {
              const parts = mintParts(mint, names);
              return (
                <tr
                  key={mint.tokenId}
                  className={`tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-900 ${
                    parts.squiggle ? "tw-text-iron-50" : "tw-text-iron-300"
                  }`}
                >
                  <td className="tw-py-2 tw-pr-4 tw-font-mono tw-tabular-nums">
                    <SquiggleTime unix={mint.unix} inUtcColumn />
                  </td>
                  <td className="tw-py-2 tw-pr-4 tw-tabular-nums">
                    {parts.position}
                  </td>
                  <th scope="row" className="tw-py-2 tw-pr-4 tw-font-medium">
                    {parts.token(TEXT_LINK)}
                  </th>
                  <td className="tw-py-2 tw-pr-4 tw-text-right tw-tabular-nums">
                    {parts.paid}
                  </td>
                  <td className="tw-py-2">
                    {parts.recipient(`${TEXT_LINK} tw-font-mono tw-text-xs`)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** 27 November 2020 on Art Blocks' first contract, from the chain. */
export function DayZeroRoom({
  set,
  facts,
}: Readonly<{ set: SquiggleTokenSet; facts: readonly SquiggleFacts[] }>) {
  const launch = set.launch;
  const squiggles = dayZeroSquiggles(set);
  const recipients = new Set(squiggles.map((token) => token.mint.recipient));
  const prices = [...new Set(squiggles.map((token) => token.mint.valueWei))];
  const day = launch === null ? "2020-11-27" : unixIsoDay(launch.dayStartUnix);
  const typeCounts = SQUIGGLE_TYPES.map((type) => ({
    type,
    count: squiggles.filter(
      (token) => facts[token.tokenId]?.traits.type === type
    ).length,
  })).filter((entry) => entry.count > 0);
  const first = squiggles[0];
  const last = squiggles.at(-1);
  const pictures = new Map<number, TimelinePicture>();
  for (const id of launch === null ? [] : timelineSquiggles(launch)) {
    const squiggle = set.tokens[id];
    if (squiggle !== undefined) {
      pictures.set(id, {
        hash: squiggle.hash,
        type: facts[id]?.traits.type ?? "",
      });
    }
  }
  return (
    <div className="tw-flex tw-min-w-0 tw-flex-col tw-gap-16">
      {launch === null ? null : (
        <section aria-labelledby="day0-timeline">
          <h2 id="day0-timeline" className={H2}>
            {museumText("museum.squiggle.day0.timelineHeading")}
          </h2>
          <p className={`${PROSE} tw-mb-8`}>
            {museumText("museum.squiggle.day0.timelineIntro")}
          </p>
          <Timeline launch={launch} pictures={pictures} />
        </section>
      )}
      {launch === null ? null : (
        <section aria-labelledby="day0-first">
          <h2 id="day0-first" className={H2}>
            {museumText("museum.squiggle.day0.firstHeading")}
          </h2>
          <p className={`${PROSE} tw-mb-6`}>
            {museumText("museum.squiggle.day0.firstIntro", {
              count: museumCount(
                launch.firstMints.length,
                proseCount(launch.firstMints.length)
              ),
            })}
          </p>
          <FirstMints launch={launch} />
        </section>
      )}
      {first === undefined || last === undefined ? null : (
        <section aria-labelledby="day0-squiggles">
          <h2 id="day0-squiggles" className={H2}>
            {museumText("museum.squiggle.day0.squigglesHeading")}
          </h2>
          <p className={`${PROSE} tw-mb-3`}>
            {museumText("museum.squiggle.day0.squigglesIntro", {
              count: museumCount(
                squiggles.length,
                proseCount(squiggles.length)
              ),
              first: first.tokenId,
              last: last.tokenId,
              recipients: museumCount(
                recipients.size,
                proseCount(recipients.size)
              ),
              shown: museumCount(
                Math.min(SHOWN, squiggles.length),
                proseCount(Math.min(SHOWN, squiggles.length))
              ),
              price:
                prices.length === 1 ? (
                  <SquiggleEther amount={etherFromWei(prices[0] ?? "0")} />
                ) : (
                  ""
                ),
            })}
          </p>
          <p className={`${PROSE} tw-mb-8`}>
            {museumText("museum.squiggle.day0.squigglesTypes", {
              types: typeCounts.map((entry, index) => (
                <Fragment key={entry.type}>
                  {index === 0 ? null : ", "}
                  {museumText("museum.squiggle.day0.typeCount", {
                    count: museumInteger(entry.count),
                    type: entry.type,
                  })}
                </Fragment>
              )),
            })}
          </p>
          <ul className="tw-m-0 tw-grid tw-list-none tw-grid-cols-3 tw-gap-2 tw-p-0 sm:tw-grid-cols-5 lg:tw-grid-cols-8 xl:tw-grid-cols-10">
            {squiggles.slice(0, SHOWN).map((token) => (
              <li key={token.tokenId} className="tw-min-w-0">
                <Link
                  href={squiggleRoutes.token(token.tokenId)}
                  className={`tw-group tw-block tw-no-underline ${FOCUS_RING}`}
                >
                  <span className="tw-block tw-overflow-hidden tw-rounded-sm tw-ring-1 tw-ring-iron-800 group-hover:tw-ring-iron-400">
                    <SquiggleImage
                      hash={token.hash}
                      lazy
                      label={museumLabel("museum.squiggle.explorer.cardLabel", {
                        number: token.tokenId,
                        type: facts[token.tokenId]?.traits.type ?? "",
                      })}
                    />
                  </span>
                  <span className="tw-mt-1 tw-block tw-text-xs tw-tabular-nums tw-text-iron-400 group-hover:tw-text-white">
                    #{token.tokenId} ·{" "}
                    <MuseumTime
                      iso={new Date(token.mint.unix * 1000).toISOString()}
                    />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="tw-m-0 tw-mt-6">
            <Link
              href={`${squiggleRoutes.room("squiggles")}?from=${day}&to=${day}&sort=minted`}
              className={TEXT_LINK}
            >
              {museumText("museum.squiggle.day0.allLink", {
                count: museumInteger(squiggles.length),
              })}
            </Link>
          </p>
        </section>
      )}
    </div>
  );
}
