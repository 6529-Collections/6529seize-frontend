import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
import "@/i18n/namespaces/museum-catalogue";
import { museumDate } from "@/components/museum/catalogue/museumDate";
import { formatInteger, formatList } from "@/i18n/format";
import { t, type MessageKey } from "@/i18n/messages";
import type { AcquisitionPath } from "@/lib/museum/catalogue/types";
import type { LoopStory } from "../loopModel";
import { etherText } from "./loopParts";

/* The words of the home page's tour: each station's headline and line for the work shown. */

/**
 * How many other works arrived on the day given: the count the funds
 * station puts beside "This work".
 */
export function othersArrived(story: LoopStory, day: string | null): number {
  if (day === null) return 0;
  const arrived = story.arrivals.filter(
    (arrival) => arrival.slice(0, 10) === day.slice(0, 10)
  ).length;
  return Math.max(arrived - 1, 0);
}

export const WAY_KEYS: Readonly<Record<AcquisitionPath, MessageKey>> = {
  gift: "museum.catalogue.home.loop.way.gift",
  communityPurchase: "museum.catalogue.home.loop.way.communityPurchase",
  memeCardFunding: "museum.catalogue.home.loop.way.memeCardFunding",
  openCall: "museum.catalogue.home.loop.way.openCall",
};

const STATION_KEYS: readonly MessageKey[] = [
  "museum.catalogue.home.loop.station.1",
  "museum.catalogue.home.loop.station.2",
  "museum.catalogue.home.loop.station.3",
  "museum.catalogue.home.loop.station.4",
  "museum.catalogue.home.loop.station.5",
  "museum.catalogue.home.loop.station.6",
  "museum.catalogue.home.loop.station.7",
];

export function stationName(
  station: number,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  const key = STATION_KEYS[station - 1];
  return key === undefined ? "" : t(locale, key);
}

interface VoteKeys {
  readonly many: MessageKey;
  readonly one: MessageKey;
  readonly tdh: MessageKey;
  readonly noCount: MessageKey;
  readonly noDate: MessageKey;
}

/** A vote on the work itself. */
const WORK_VOTE: VoteKeys = {
  many: "museum.catalogue.home.loop.s2.vote",
  one: "museum.catalogue.home.loop.s2.voteOne",
  tdh: "museum.catalogue.home.loop.s2.voteTdh",
  noCount: "museum.catalogue.home.loop.s2.voteNoCount",
  noDate: "museum.catalogue.home.loop.s2.voteNoDate",
};

/** A vote on the Meme Card whose proceeds paid for the work. */
const MEME_CARD_VOTE: VoteKeys = {
  many: "museum.catalogue.home.loop.s2.memeCard",
  one: "museum.catalogue.home.loop.s2.memeCardOne",
  tdh: "museum.catalogue.home.loop.s2.memeCardTdh",
  noCount: "museum.catalogue.home.loop.s2.memeCardNoCount",
  noDate: "museum.catalogue.home.loop.s2.memeCardNoDate",
};

function chosenLine(
  story: LoopStory,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  const { chosen } = story;
  const date = museumDate(chosen.decision.date, locale);
  if (chosen.kind === "program") {
    return t(locale, "museum.catalogue.home.loop.s2.program", {
      program: story.acquisition.label,
    });
  }
  if (chosen.kind === "advance") {
    return date === null
      ? t(locale, "museum.catalogue.home.loop.s2.advanceNoDate")
      : t(locale, "museum.catalogue.home.loop.s2.advance", { date });
  }
  const keys = chosen.kind === "memeCard" ? MEME_CARD_VOTE : WORK_VOTE;
  const { voters, tally } = chosen.decision;
  if (voters !== null && date !== null) {
    const values = {
      count: formatInteger(locale, voters),
      date,
    };
    if (tally?.total !== null && tally?.total !== undefined) {
      return t(locale, keys.tdh, {
        ...values,
        tdh: formatInteger(locale, Math.round(tally.total)),
      });
    }
    return t(locale, voters === 1 ? keys.one : keys.many, values);
  }
  return date === null
    ? t(locale, keys.noDate)
    : t(locale, keys.noCount, { date });
}

function paidHeadline(
  story: LoopStory,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  const { paid } = story;
  if (paid.kind === "gift") {
    return paid.donor === null
      ? t(locale, "museum.catalogue.home.loop.s3.giftNoDonor")
      : t(locale, "museum.catalogue.home.loop.s3.gift", {
          donor: paid.donor,
        });
  }
  if (paid.kind === "communityPurchase") {
    const amount = etherText(paid.priceWei, undefined, locale);
    return amount === null
      ? t(locale, "museum.catalogue.home.loop.s3.communityNoAmount")
      : t(locale, "museum.catalogue.home.loop.s3.community", { amount });
  }
  if (paid.kind === "openCall") {
    return t(locale, "museum.catalogue.home.loop.s3.openCall");
  }
  return paid.funders.length === 0
    ? t(locale, "museum.catalogue.home.loop.s3.memeCard")
    : t(locale, "museum.catalogue.home.loop.s3.memeCardWith", {
        names: formatList(locale, paid.funders),
      });
}

function paidLine(
  story: LoopStory,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  if (story.paid.kind === "gift") {
    return t(locale, "museum.catalogue.home.loop.s3.giftLine");
  }
  if (story.paid.kind === "communityPurchase") {
    return t(locale, "museum.catalogue.home.loop.s3.communityLine");
  }
  return t(locale, "museum.catalogue.home.loop.s3.line");
}

export function headlineOf(
  station: number,
  story: LoopStory,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  switch (station) {
    case 0:
      return t(locale, "museum.catalogue.home.loop.s0.headline");
    case 1:
      return t(locale, "museum.catalogue.home.loop.s1.headline");
    case 2:
      return t(
        locale,
        story.chosen.kind === "memeCard"
          ? "museum.catalogue.home.loop.s2.headlineMemeCard"
          : "museum.catalogue.home.loop.s2.headline"
      );
    case 3:
      return paidHeadline(story, locale);
    case 4:
      return t(locale, "museum.catalogue.home.loop.s4.headline");
    case 5:
      return t(locale, "museum.catalogue.home.loop.s5.headline");
    case 6:
      return t(locale, "museum.catalogue.home.loop.s6.headline");
    default:
      return t(locale, "museum.catalogue.home.loop.s7.headline");
  }
}

export function lineOf(
  station: number,
  story: LoopStory,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  switch (station) {
    case 0:
      return t(locale, "museum.catalogue.home.loop.s0.line");
    case 1:
      return t(locale, "museum.catalogue.home.loop.s1.line");
    case 2:
      return chosenLine(story, locale);
    case 3:
      return paidLine(story, locale);
    case 4:
      return t(locale, "museum.catalogue.home.loop.s4.line");
    case 5:
      return t(locale, "museum.catalogue.home.loop.s5.line");
    case 6:
      return t(locale, "museum.catalogue.home.loop.s6.line");
    default:
      return t(locale, "museum.catalogue.home.loop.s7.line");
  }
}
