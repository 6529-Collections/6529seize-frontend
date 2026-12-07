import Link from "next/link";
import {
  ethereumAddressUrl,
  ethereumTransactionUrl,
} from "@/components/museum/catalogue/explorer";
import {
  FOCUS_RING,
  SCROLL_AREA,
  TEXT_LINK,
} from "@/components/museum/catalogue/styles";
import { formatInteger } from "@/i18n/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/museum-squiggle";
import { squiggleRoutes } from "@/lib/museum/squiggle/exhibition";
import type { SquiggleFacts } from "@/lib/museum/squiggle/facts";
import {
  etherFromWei,
  shortHex,
  unixIsoDay,
  unixTime,
} from "@/lib/museum/squiggle/format";
import { SQUIGGLE_TYPES } from "@/lib/museum/squiggle/script";
import type {
  SquiggleLaunch,
  SquiggleTokenSet,
} from "@/lib/museum/squiggle/tokenSet";
import { proseCount } from "../numbers/numbersText";
import { SquiggleImage } from "../SquiggleImage";
import {
  dayZeroEvents,
  dayZeroSquiggles,
  editionNumber,
  type DayZeroEvent,
} from "./dayZeroModel";

const locale = DEFAULT_LOCALE;
const H2 =
  "tw-m-0 tw-mb-4 tw-scroll-mt-24 tw-text-2xl tw-font-semibold tw-tracking-tight tw-text-iron-50";
const PROSE = "tw-m-0 tw-max-w-3xl tw-text-base tw-leading-7 tw-text-iron-200";
/** How many of the day's Squiggles the room draws; the rest are a link away. */
const SHOWN = 60;

function eventText(event: DayZeroEvent): string {
  const project = { name: event.name, artist: event.artist };
  switch (event.kind) {
    case "added":
      return t(locale, "museum.squiggle.day0.event.added", {
        ...project,
        id: event.projectId,
      });
    case "first":
      return t(locale, "museum.squiggle.day0.event.first", {
        ...project,
        number: editionNumber(event.mint.tokenId),
        price: etherFromWei(event.mint.valueWei),
      });
    case "soldOut":
      return t(locale, "museum.squiggle.day0.event.soldOut", {
        ...project,
        number: editionNumber(event.mint.tokenId),
        count: formatInteger(locale, event.count),
      });
    case "last":
      return t(locale, "museum.squiggle.day0.event.last", {
        ...project,
        number: editionNumber(event.mint.tokenId),
        count: formatInteger(locale, event.count),
      });
  }
}

function Timeline({ launch }: Readonly<{ launch: SquiggleLaunch }>) {
  const events = dayZeroEvents(launch);
  return (
    <ol className="tw-relative tw-m-0 tw-list-none tw-border-x-0 tw-border-y-0 tw-border-l tw-border-solid tw-border-iron-800 tw-p-0 tw-pl-6">
      {events.map((event) => (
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
          <p className="tw-m-0 tw-font-mono tw-text-sm tw-tabular-nums tw-text-iron-400">
            {unixTime(event.unix)}
          </p>
          <p className="tw-m-0 tw-mt-1 tw-max-w-2xl tw-text-base tw-leading-7 tw-text-iron-100">
            {eventText(event)}
          </p>
          <p className="tw-m-0 tw-mt-1 tw-text-xs tw-text-iron-500">
            {t(locale, "museum.squiggle.day0.block", {
              block: formatInteger(locale, event.block),
            })}{" "}
            <a
              href={ethereumTransactionUrl(event.transaction)}
              className={`${TEXT_LINK} tw-font-mono`}
              rel="noopener noreferrer"
            >
              {shortHex(event.transaction, 10, 6)}
            </a>
          </p>
        </li>
      ))}
    </ol>
  );
}

function FirstMints({ launch }: Readonly<{ launch: SquiggleLaunch }>) {
  const names = new Map(
    launch.projects.map((project) => [project.projectId, project.name])
  );
  return (
    <div className={`tw-max-w-full tw-overflow-x-auto ${SCROLL_AREA}`}>
      <table className="tw-w-full tw-min-w-[40rem] tw-border-collapse tw-text-left tw-text-sm tw-leading-6">
        <caption className="tw-sr-only">
          {t(locale, "museum.squiggle.day0.firstCaption")}
        </caption>
        <thead>
          <tr className="tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-700 tw-text-iron-400">
            {(["time", "position", "token", "price", "to"] as const).map(
              (column) => (
                <th
                  key={column}
                  scope="col"
                  className={`tw-py-2 tw-pr-4 tw-font-medium ${column === "price" ? "tw-text-right" : ""}`}
                >
                  {t(locale, `museum.squiggle.day0.col.${column}`)}
                </th>
              )
            )}
          </tr>
        </thead>
        <tbody>
          {launch.firstMints.map((mint) => (
            <tr
              key={mint.tokenId}
              className={`tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-900 ${
                mint.projectId === 0 ? "tw-text-iron-50" : "tw-text-iron-300"
              }`}
            >
              <td className="tw-py-2 tw-pr-4 tw-font-mono tw-tabular-nums">
                {unixTime(mint.unix)}
              </td>
              <td className="tw-py-2 tw-pr-4 tw-tabular-nums">
                {t(locale, "museum.squiggle.day0.position", {
                  block: formatInteger(locale, mint.block),
                  log: mint.logIndex,
                })}
              </td>
              <th scope="row" className="tw-py-2 tw-pr-4 tw-font-medium">
                {mint.projectId === 0 ? (
                  <Link
                    href={squiggleRoutes.token(mint.tokenId)}
                    className={TEXT_LINK}
                  >
                    {`${names.get(0) ?? ""} #${mint.tokenId}`}
                  </Link>
                ) : (
                  `${names.get(mint.projectId) ?? ""} #${editionNumber(mint.tokenId)}`
                )}
              </th>
              <td className="tw-py-2 tw-pr-4 tw-text-right tw-tabular-nums">
                {t(locale, "museum.squiggle.token.ether", {
                  amount: etherFromWei(mint.valueWei),
                })}
              </td>
              <td className="tw-py-2">
                <a
                  href={ethereumAddressUrl(mint.recipient)}
                  className={`${TEXT_LINK} tw-font-mono tw-text-xs`}
                  rel="noopener noreferrer"
                >
                  {shortHex(mint.recipient, 8, 4)}
                </a>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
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
  return (
    <div className="tw-flex tw-min-w-0 tw-flex-col tw-gap-16">
      {launch === null ? null : (
        <section aria-labelledby="day0-timeline">
          <h2 id="day0-timeline" className={H2}>
            {t(locale, "museum.squiggle.day0.timelineHeading")}
          </h2>
          <p className={`${PROSE} tw-mb-8`}>
            {t(locale, "museum.squiggle.day0.timelineIntro")}
          </p>
          <Timeline launch={launch} />
        </section>
      )}
      {launch === null ? null : (
        <section aria-labelledby="day0-first">
          <h2 id="day0-first" className={H2}>
            {t(locale, "museum.squiggle.day0.firstHeading")}
          </h2>
          <p className={`${PROSE} tw-mb-6`}>
            {t(locale, "museum.squiggle.day0.firstIntro", {
              count: proseCount(launch.firstMints.length),
            })}
          </p>
          <FirstMints launch={launch} />
        </section>
      )}
      {first === undefined || last === undefined ? null : (
        <section aria-labelledby="day0-squiggles">
          <h2 id="day0-squiggles" className={H2}>
            {t(locale, "museum.squiggle.day0.squigglesHeading")}
          </h2>
          <p className={`${PROSE} tw-mb-3`}>
            {t(locale, "museum.squiggle.day0.squigglesIntro", {
              count: proseCount(squiggles.length),
              first: first.tokenId,
              last: last.tokenId,
              recipients: proseCount(recipients.size),
              shown: proseCount(Math.min(SHOWN, squiggles.length)),
              price: prices.length === 1 ? etherFromWei(prices[0] ?? "0") : "",
            })}
          </p>
          <p className={`${PROSE} tw-mb-8`}>
            {t(locale, "museum.squiggle.day0.squigglesTypes", {
              types: typeCounts
                .map((entry) =>
                  t(locale, "museum.squiggle.day0.typeCount", {
                    count: formatInteger(locale, entry.count),
                    type: entry.type,
                  })
                )
                .join(", "),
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
                      label={t(locale, "museum.squiggle.explorer.cardLabel", {
                        number: token.tokenId,
                        type: facts[token.tokenId]?.traits.type ?? "",
                      })}
                    />
                  </span>
                  <span className="tw-mt-1 tw-block tw-text-xs tw-tabular-nums tw-text-iron-400 group-hover:tw-text-white">
                    {`#${token.tokenId} · ${unixTime(token.mint.unix).slice(0, 5)}`}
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
              {t(locale, "museum.squiggle.day0.allLink", {
                count: formatInteger(locale, squiggles.length),
              })}
            </Link>
          </p>
        </section>
      )}
    </div>
  );
}
