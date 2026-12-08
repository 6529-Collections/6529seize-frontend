import Link from "next/link";
import { FOCUS_RING, TEXT_LINK } from "@/components/museum/catalogue/styles";
import { formatInteger } from "@/i18n/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/museum-squiggle";
import {
  SQUIGGLE_ROOMS,
  squiggleRoutes,
  type SquiggleRoom,
} from "@/lib/museum/squiggle/exhibition";
import type { SquiggleFacts } from "@/lib/museum/squiggle/facts";
import type { SquiggleStages } from "@/lib/museum/squiggle/script";
import {
  MUSEUM_TOKEN,
  type SquiggleTokenSet,
} from "@/lib/museum/squiggle/tokenSet";
import { roomLine, roomName } from "../RoomShell";
import { SquiggleImage } from "../SquiggleImage";

const locale = DEFAULT_LOCALE;

/** The wall's spacing: one Squiggle every 435 numbers from #0. */
export const WALL_STEP = 435;

/**
 * The wall: every token number a multiple of `WALL_STEP` below `count`
 * (twenty-three of the 10,000, #0 to #9570), with the Museum's #6529 set
 * in the middle of the run.
 */
export function wallTokens(count: number): number[] {
  const tokens: number[] = [];
  for (let id = 0; id < count; id += WALL_STEP) tokens.push(id);
  tokens.splice(Math.floor(tokens.length / 2), 0, MUSEUM_TOKEN);
  return tokens;
}

/** The last spaced token on the wall of a set of `count`. */
function lastWallToken(count: number): number {
  return Math.floor(Math.max(0, count - 1) / WALL_STEP) * WALL_STEP;
}

const GREY_DISCS: SquiggleStages = {
  discs: true,
  ribs: false,
  fixedHue: null,
  fixedGrey: 150,
  limitSpans: null,
};

/**
 * The token the Script room's card draws, and opens the room on
 * (`script?token=2`): the room draws any Squiggle step by step, and #6529,
 * its default, is the Kept room's card.
 */
const SCRIPT_CARD_TOKEN = 2;

/** SquiggleDAO's Hyper Bold, which the Lore room draws beside its story. */
const LORE_CARD_TOKEN = 9139;

/** Erick Calderon's favourite, which the Snowfro room draws. */
const SNOWFRO_CARD_TOKEN = 1981;

/** The drawing on each room's card. */
interface RoomPicture {
  readonly id: number;
  readonly stages?: SquiggleStages;
}

/**
 * Each card draws a Squiggle its room shows: #1 from the explorer's first
 * row, the first Slinky of the Types room's examples, #2 at the Script
 * room's discs step (grey, before colour), #0 for Day 0, Snowfro's #1981,
 * SquiggleDAO's #9139 from Lore, the first Pipe of the Mints and traits
 * room's type chart, and #6529 for Kept. The Acquisition room shows only
 * #6529, so its card repeats the Kept room's token.
 */
export function roomPicture(
  room: SquiggleRoom,
  facts: readonly SquiggleFacts[]
): RoomPicture {
  const firstOf = (test: (fact: SquiggleFacts) => boolean) =>
    facts.find(test)?.token.tokenId ?? 0;
  switch (room) {
    case "squiggles":
      return { id: 1 };
    case "types":
      return { id: firstOf((fact) => fact.traits.type === "Slinky") };
    case "script":
      return { id: SCRIPT_CARD_TOKEN, stages: GREY_DISCS };
    case "day-0":
      return { id: 0 };
    case "snowfro":
      return { id: SNOWFRO_CARD_TOKEN };
    case "lore":
      return { id: LORE_CARD_TOKEN };
    case "numbers":
      return { id: firstOf((fact) => fact.traits.type === "Pipe") };
    case "kept":
      return { id: MUSEUM_TOKEN };
    case "acquisition":
      return { id: MUSEUM_TOKEN };
  }
}

/** Where a room's card leads: the Script room opens on the card's token. */
export function roomCardHref(room: SquiggleRoom): string {
  const href = squiggleRoutes.room(room);
  return room === "script" ? `${href}?token=${SCRIPT_CARD_TOKEN}` : href;
}

function Wall({ facts }: Readonly<{ facts: readonly SquiggleFacts[] }>) {
  const tokens = wallTokens(facts.length);
  return (
    <section aria-labelledby="squiggle-wall" className="tw-mb-16">
      <h2
        id="squiggle-wall"
        className="tw-m-0 tw-text-2xl tw-font-semibold tw-tracking-tight tw-text-iron-50"
      >
        {t(locale, "museum.squiggle.hub.wallHeading")}
      </h2>
      <p className="tw-m-0 tw-mb-6 tw-mt-2 tw-max-w-3xl tw-text-base tw-leading-7 tw-text-iron-300">
        {t(locale, "museum.squiggle.hub.wallNote", {
          step: WALL_STEP,
          last: lastWallToken(facts.length),
          museum: MUSEUM_TOKEN,
        })}
      </p>
      <ul className="tw-m-0 tw-grid tw-list-none tw-grid-cols-3 tw-gap-2 tw-p-0 sm:tw-grid-cols-4 lg:tw-grid-cols-6 xl:tw-grid-cols-8">
        {tokens.map((id) => {
          const fact = facts[id];
          if (fact === undefined) return null;
          const held = id === MUSEUM_TOKEN;
          return (
            <li key={id} className="tw-min-w-0">
              <Link
                href={squiggleRoutes.token(id)}
                className={`tw-group tw-block tw-no-underline ${FOCUS_RING}`}
              >
                <span
                  className={`tw-block tw-overflow-hidden tw-rounded-sm ${
                    held
                      ? "tw-ring-2 tw-ring-primary-300"
                      : "tw-ring-1 tw-ring-iron-800 group-hover:tw-ring-iron-400"
                  }`}
                >
                  <SquiggleImage
                    hash={fact.token.hash}
                    lazy
                    label={t(locale, "museum.squiggle.explorer.cardLabel", {
                      number: id,
                      type: fact.traits.type,
                    })}
                  />
                </span>
                <span
                  className={`tw-mt-1 tw-block tw-text-xs tw-tabular-nums ${
                    held ? "tw-text-primary-300" : "tw-text-iron-500"
                  } group-hover:tw-text-white`}
                >
                  {held
                    ? t(locale, "museum.squiggle.hub.wallMuseum", {
                        number: id,
                      })
                    : `#${id}`}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function FloorPlan({
  facts,
}: Readonly<{ facts: readonly SquiggleFacts[] | null }>) {
  return (
    <section aria-labelledby="squiggle-rooms" className="tw-mb-16">
      <h2
        id="squiggle-rooms"
        className="tw-m-0 tw-mb-6 tw-text-2xl tw-font-semibold tw-tracking-tight tw-text-iron-50"
      >
        {t(locale, "museum.squiggle.hub.roomsHeading")}
      </h2>
      {/*
       * Three columns from md, so the nine rooms fill a 3 by 3 plan. Below
       * md each room is a row: a small picture beside its number, name and
       * line, so a phone sees the plan in about two screens.
       */}
      <ol className="tw-m-0 tw-grid tw-list-none tw-gap-3 tw-p-0 md:tw-grid-cols-3 md:tw-gap-4">
        {SQUIGGLE_ROOMS.map((room, index) => {
          const picture = facts === null ? null : roomPicture(room, facts);
          const fact = picture === null ? undefined : facts?.[picture.id];
          const stages =
            picture?.stages === undefined ? {} : { stages: picture.stages };
          return (
            <li key={room} className="tw-min-w-0">
              <Link
                href={roomCardHref(room)}
                className={`tw-group tw-flex tw-h-full tw-overflow-hidden tw-rounded-lg tw-border tw-border-solid tw-border-iron-800 tw-no-underline hover:tw-border-iron-500 md:tw-flex-col ${FOCUS_RING}`}
              >
                {fact === undefined || picture === null ? null : (
                  <span className="tw-flex tw-w-28 tw-shrink-0 tw-items-center tw-bg-white sm:tw-w-40 md:tw-w-full">
                    <SquiggleImage
                      hash={fact.token.hash}
                      lazy
                      label={t(locale, "museum.squiggle.explorer.cardLabel", {
                        number: picture.id,
                        type: fact.traits.type,
                      })}
                      {...stages}
                    />
                  </span>
                )}
                <span className="tw-flex tw-min-w-0 tw-flex-1 tw-flex-col tw-gap-1 tw-p-3 sm:tw-p-4 md:tw-gap-2">
                  <span className="tw-text-xs tw-font-medium tw-uppercase tw-tracking-wider tw-text-iron-500">
                    {t(locale, "museum.squiggle.rooms.number", {
                      number: index + 1,
                    })}
                  </span>
                  <span className="tw-text-base tw-font-semibold tw-leading-snug tw-text-iron-50 group-hover:tw-text-white md:tw-text-lg">
                    {roomName(room)}
                  </span>
                  <span className="tw-text-sm tw-leading-6 tw-text-iron-300">
                    {roomLine(room)}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/**
 * The exhibition's entrance on the series page: a line of facts, a wall of
 * Squiggles drawn from their hashes, and the nine rooms.
 */
export function SquiggleHub({
  set,
  facts,
}: Readonly<{
  set: SquiggleTokenSet | null;
  facts: readonly SquiggleFacts[] | null;
}>) {
  return (
    <>
      <div className="tw-mb-12 tw-max-w-3xl tw-text-lg tw-leading-8 tw-text-iron-200">
        <p className="tw-m-0">
          {t(locale, "museum.squiggle.hub.lead", {
            count: formatInteger(locale, set?.tokens.length ?? 10_000),
          })}
        </p>
        <p className="tw-m-0 tw-mt-4 tw-text-base tw-leading-7 tw-text-iron-300">
          {tRich(locale, "museum.squiggle.hub.museumToken", {
            token: (
              <Link
                key="token"
                href={squiggleRoutes.token(MUSEUM_TOKEN)}
                className={TEXT_LINK}
              >
                {t(locale, "museum.squiggle.hub.museumTokenLink")}
              </Link>
            ),
          })}
        </p>
      </div>
      {facts === null ? null : <Wall facts={facts} />}
      <FloorPlan facts={facts} />
    </>
  );
}

/**
 * The way on at the end of the series essay, which on a phone lies many
 * screens below the room bar and the floor plan: into Room 1.
 */
export function EssayExit() {
  return (
    <p className="tw-m-0 tw-mt-10">
      <Link
        href={squiggleRoutes.room("squiggles")}
        className={`tw-inline-flex tw-min-h-11 tw-items-center tw-gap-2 tw-rounded-lg tw-border tw-border-solid tw-border-iron-700 tw-px-4 tw-py-2 tw-text-base tw-font-medium tw-text-iron-100 tw-no-underline hover:tw-border-iron-400 hover:tw-text-white ${FOCUS_RING} focus-visible:tw-rounded-lg`}
      >
        {t(locale, "museum.squiggle.hub.essayExit", {
          room: roomName("squiggles"),
        })}
        <span aria-hidden="true">→</span>
      </Link>
    </p>
  );
}
