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

/** Twenty-three tokens spread evenly from #0, with the Museum's #6529 in the middle. */
function wallTokens(count: number): number[] {
  const tokens: number[] = [];
  for (let id = 0; id < count; id += 435) tokens.push(id);
  tokens.splice(Math.floor(tokens.length / 2), 0, MUSEUM_TOKEN);
  return tokens;
}

const GREY_DISCS: SquiggleStages = {
  discs: true,
  ribs: false,
  fixedHue: null,
  fixedGrey: 150,
  limitSpans: null,
};

/** The drawing on each room's card. */
interface RoomPicture {
  readonly id: number;
  readonly backgroundIndex?: number;
  readonly stages?: SquiggleStages;
}

function roomPicture(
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
    case "day-0":
      return { id: 0 };
    case "lore":
      return { id: 9999 };
    case "script":
      return { id: MUSEUM_TOKEN, stages: GREY_DISCS };
    case "snowfro":
      return { id: 0, backgroundIndex: 4 };
    case "numbers":
      return { id: firstOf((fact) => fact.traits.spectrum === "HyperRainbow") };
    case "kept":
      return { id: MUSEUM_TOKEN };
    case "acquisition":
      return { id: MUSEUM_TOKEN, backgroundIndex: 10 };
  }
}

/** The picture's ground and stages, only where it sets them. */
function pictureOptions(picture: RoomPicture): {
  backgroundIndex?: number;
  stages?: SquiggleStages;
} {
  return {
    ...(picture.backgroundIndex === undefined
      ? {}
      : { backgroundIndex: picture.backgroundIndex }),
    ...(picture.stages === undefined ? {} : { stages: picture.stages }),
  };
}

function Wall({ facts }: Readonly<{ facts: readonly SquiggleFacts[] }>) {
  const tokens = wallTokens(facts.length);
  return (
    <section aria-labelledby="squiggle-wall" className="tw-mb-16">
      <h2 id="squiggle-wall" className="tw-sr-only">
        {t(locale, "museum.squiggle.hub.wallHeading")}
      </h2>
      <ul className="tw-m-0 tw-grid tw-list-none tw-grid-cols-2 tw-gap-2 tw-p-0 sm:tw-grid-cols-4 lg:tw-grid-cols-6 xl:tw-grid-cols-8 [&>li:nth-child(n+13)]:tw-hidden sm:[&>li:nth-child(n+13)]:tw-block">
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
      <ol className="tw-m-0 tw-grid tw-list-none tw-gap-4 tw-p-0 sm:tw-grid-cols-2 xl:tw-grid-cols-4">
        {SQUIGGLE_ROOMS.map((room, index) => {
          const picture = facts === null ? null : roomPicture(room, facts);
          const fact = picture === null ? undefined : facts?.[picture.id];
          return (
            <li key={room} className="tw-min-w-0">
              <Link
                href={squiggleRoutes.room(room)}
                className={`tw-group tw-flex tw-h-full tw-flex-col tw-overflow-hidden tw-rounded-lg tw-border tw-border-solid tw-border-iron-800 tw-no-underline hover:tw-border-iron-500 ${FOCUS_RING}`}
              >
                {fact === undefined || picture === null ? null : (
                  <SquiggleImage
                    hash={fact.token.hash}
                    lazy
                    label={t(locale, "museum.squiggle.explorer.cardLabel", {
                      number: picture.id,
                      type: fact.traits.type,
                    })}
                    {...pictureOptions(picture)}
                  />
                )}
                <span className="tw-flex tw-flex-1 tw-flex-col tw-gap-2 tw-p-4">
                  <span className="tw-text-xs tw-font-medium tw-uppercase tw-tracking-wider tw-text-iron-500">
                    {t(locale, "museum.squiggle.rooms.number", {
                      number: index + 1,
                    })}
                  </span>
                  <span className="tw-text-lg tw-font-semibold tw-leading-snug tw-text-iron-50 group-hover:tw-text-white">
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
 * Squiggles drawn from their hashes, and the eight rooms.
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
