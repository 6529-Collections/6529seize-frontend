import "@/i18n/namespaces/museum-catalogue";
import {
  compareLocalized,
  formatDecimalString,
  formatInteger,
  formatList,
} from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import type { MessageKey } from "@/i18n/messages/en-US.complete";
import {
  DESCRIPTION_MAX,
  fitDescription,
} from "@/app/museum/network/artists/_components/artistData";
import type {
  AcquisitionPath,
  CatalogueAcquisition,
  CatalogueLink,
  CatalogueWork,
  Funding,
  PathStep,
} from "@/lib/museum/catalogue/types";
import { cardLiveUrl } from "@/components/museum/catalogue/liveFrame";
import { canonicalUrl } from "@/lib/structured-data/utils";

const WEI_DIGITS = 18;

export const PATH_KEYS: Readonly<Record<AcquisitionPath, MessageKey>> = {
  gift: "museum.catalogue.acquisitions.path.gift",
  communityPurchase: "museum.catalogue.acquisitions.path.communityPurchase",
  memeCardFunding: "museum.catalogue.acquisitions.path.memeCardFunding",
  openCall: "museum.catalogue.acquisitions.path.openCall",
};

export const SOURCE_KEYS: Readonly<Record<AcquisitionPath, MessageKey>> = {
  gift: "museum.catalogue.acquisitions.source.gift",
  communityPurchase: "museum.catalogue.acquisitions.source.communityPurchase",
  memeCardFunding: "museum.catalogue.acquisitions.source.memeCardFunding",
  openCall: "museum.catalogue.acquisitions.source.openCall",
};

export const STEP_KEYS: Readonly<Record<PathStep["step"], MessageKey>> = {
  proposed: "museum.catalogue.acquisitions.step.proposed",
  voted: "museum.catalogue.acquisitions.step.voted",
  accepted: "museum.catalogue.acquisitions.step.accepted",
  authorized: "museum.catalogue.acquisitions.step.authorized",
  paid: "museum.catalogue.acquisitions.step.paid",
  minted: "museum.catalogue.acquisitions.step.minted",
  received: "museum.catalogue.acquisitions.step.received",
  title: "museum.catalogue.acquisitions.step.title",
  accessioned: "museum.catalogue.acquisitions.step.accessioned",
};

/**
 * A group of two or more steps of one kind: "16 works selected", "3
 * accessions". Plural forms only: a single step never takes one.
 */
const STEP_COUNT_KEYS: Readonly<Record<PathStep["step"], MessageKey>> = {
  proposed: "museum.catalogue.acquisitions.stepCount.proposed",
  voted: "museum.catalogue.acquisitions.stepCount.voted",
  accepted: "museum.catalogue.acquisitions.stepCount.accepted",
  authorized: "museum.catalogue.acquisitions.stepCount.authorized",
  paid: "museum.catalogue.acquisitions.stepCount.paid",
  minted: "museum.catalogue.acquisitions.stepCount.minted",
  received: "museum.catalogue.acquisitions.stepCount.received",
  title: "museum.catalogue.acquisitions.stepCount.title",
  accessioned: "museum.catalogue.acquisitions.stepCount.accessioned",
};

/**
 * Which of two steps with the same date comes first: the order a work
 * travels them on an open call (approve, pay, mint, receive). `orderedSteps`
 * says when kind decides.
 */
const STEP_ORDER: readonly PathStep["step"][] = [
  "proposed",
  "voted",
  "accepted",
  "authorized",
  "paid",
  "minted",
  "received",
  "title",
  "accessioned",
];

const DESCRIPTION_PHRASE_KEYS: Readonly<Record<AcquisitionPath, MessageKey>> = {
  gift: "museum.catalogue.acquisitions.desc.gift",
  communityPurchase: "museum.catalogue.acquisitions.desc.communityPurchase",
  memeCardFunding: "museum.catalogue.acquisitions.desc.memeCardFunding",
  openCall: "museum.catalogue.acquisitions.desc.openCall",
};

/** "Donor" for a gift, "Seller" for a purchase, "Program" for a Meme Card. */
export function sourceLabel(
  locale: SupportedLocale,
  path: AcquisitionPath | null
): string {
  return t(
    locale,
    path === null
      ? "museum.catalogue.acquisitions.source.other"
      : SOURCE_KEYS[path]
  );
}

function timeOf(date: string | null): number | null {
  if (date === null) return null;
  const time = Date.parse(date);
  return Number.isNaN(time) ? null : time;
}

/**
 * The date an acquisition's card shows: the day the Museum received its
 * works, or the day a lot not yet held was decided; else its own date.
 */
export function shownDate(
  acquisition: Pick<CatalogueAcquisition, "entry" | "date">
): string | null {
  return acquisition.entry?.date ?? acquisition.date;
}

/**
 * Newest first by the date each card shows; undated last; then by accession
 * number, latest first.
 */
export function sortNewestFirst(
  locale: SupportedLocale,
  acquisitions: readonly CatalogueAcquisition[]
): CatalogueAcquisition[] {
  return [...acquisitions].sort((left, right) => {
    const leftTime = timeOf(shownDate(left));
    const rightTime = timeOf(shownDate(right));
    if (leftTime !== rightTime) {
      if (leftTime === null) return 1;
      if (rightTime === null) return -1;
      return rightTime - leftTime;
    }
    const byNumber = compareLocalized(
      locale,
      right.accessionNumber ?? "",
      left.accessionNumber ?? ""
    );
    return byNumber || compareLocalized(locale, left.title, right.title);
  });
}

function dayOf(date: string | null): string | null {
  return date === null
    ? null
    : (/^(\d{4}-\d{2}-\d{2})/u.exec(date)?.[1] ?? date);
}

/** A date that gives only the day, such as `2026-11-29`. */
const DAY_ONLY = /^\d{4}-\d{2}-\d{2}$/u;

function kindRank(step: PathStep["step"]): number {
  return STEP_ORDER.indexOf(step);
}

/**
 * The steps the records establish, in date order: by day, then within a day
 * by instant, with kind (as `STEP_ORDER` lists it) deciding equal instants.
 * On a day where any step gives only the day, the instants cannot place it,
 * so kind decides first and instants second. Deciding this per day, not per
 * pair, keeps the order one order whatever order the steps arrive in. A
 * step with no date comes after every dated one, in kind order: the records
 * give it no place in time, and setting it between two dated steps would
 * claim one.
 */
export function orderedSteps(steps: readonly PathStep[]): PathStep[] {
  const known = steps.filter((step) => STEP_ORDER.includes(step.step));
  const dayOnlyDays = new Set(
    known
      .map((step) => step.date)
      .filter((date): date is string => date !== null && DAY_ONLY.test(date))
  );
  return [...known].sort((left, right) => {
    const byKind = kindRank(left.step) - kindRank(right.step);
    if (left.date === null || right.date === null) {
      if (left.date !== right.date) return left.date === null ? 1 : -1;
      return byKind;
    }
    const leftDay = dayOf(left.date) ?? left.date;
    const rightDay = dayOf(right.date) ?? right.date;
    if (leftDay !== rightDay) return leftDay < rightDay ? -1 : 1;
    const byInstant = (timeOf(left.date) ?? 0) - (timeOf(right.date) ?? 0);
    return dayOnlyDays.has(leftDay) ? byKind || byInstant : byInstant || byKind;
  });
}

/** Steps of one kind on one calendar day, shown as one row of the ledger. */
export interface StepGroup {
  readonly step: PathStep["step"];
  /** The first step's date. */
  readonly date: string | null;
  readonly steps: readonly PathStep[];
}

/**
 * The steps in date order, those of one kind on one day (sixteen
 * selections, fifteen payments) as one group, placed at its first step.
 */
export function groupedSteps(steps: readonly PathStep[]): StepGroup[] {
  const groups = new Map<
    string,
    { step: PathStep["step"]; date: string | null; steps: PathStep[] }
  >();
  for (const step of orderedSteps(steps)) {
    const key = `${step.step} ${dayOf(step.date) ?? ""}`;
    const group = groups.get(key);
    if (group === undefined) {
      groups.set(key, { step: step.step, date: step.date, steps: [step] });
    } else {
      group.steps.push(step);
    }
  }
  return [...groups.values()];
}

/**
 * The links of a group of steps, one for each step:
 * - A step that names one work links its record (the selection that
 *   authorized the work) under the work's name, else the work itself.
 * - A step that names no single work links its record when it has one: a
 *   vote, an acceptance, an accession, a selection of several works.
 * - A step with neither has no link: a transfer, payment or mint that names
 *   several works or none, or a transfer of title. Then the group gives
 *   none, and its count stands alone: a list of some would read as all.
 */
export function groupLinks(group: StepGroup): CatalogueLink[] {
  const links = group.steps.map((step): CatalogueLink | null => {
    if (step.work === null) return step.evidence;
    return {
      label: step.work.label,
      href: step.evidence?.href ?? step.work.href,
    };
  });
  return links.every((link) => link !== null) ? links : [];
}

/** The payments recorded among the steps: their count, total and, when all match, each amount, in wei. */
export function paymentsOf(steps: readonly PathStep[]): {
  readonly count: number;
  readonly totalWei: string | null;
  readonly eachWei: string | null;
} {
  const amounts = steps
    .filter((step) => step.step === "paid" && step.amountWei !== null)
    .map((step) => BigInt(step.amountWei!));
  if (amounts.length === 0) return { count: 0, totalWei: null, eachWei: null };
  const first = amounts[0]!;
  return {
    count: amounts.length,
    totalWei: amounts.reduce((sum, value) => sum + value, 0n).toString(),
    eachWei: amounts.every((value) => value === first)
      ? first.toString()
      : null,
  };
}

/**
 * The count line of one ledger row, from the payment events and decisions
 * the steps come from. A single step keeps the single-row form (its
 * payment's amount, or nothing); only two or more steps take a count, so no
 * row reads "1 payments".
 */
export function stepGroupCount(
  locale: SupportedLocale,
  group: Pick<StepGroup, "step" | "steps">
): string | null {
  const payments = group.step === "paid" ? paymentsOf(group.steps) : null;
  return paymentCountText(locale, group.step, group.steps.length, payments);
}
export function paymentCountText(
  locale: SupportedLocale,
  step: StepGroup["step"],
  size: number,
  payments: ReturnType<typeof paymentsOf> | null
) {
  const each = formatEthExact(locale, payments?.eachWei ?? null);
  if (size < 2) {
    return each === null
      ? null
      : t(locale, "museum.catalogue.acquisitions.paymentOne", { amount: each });
  }
  const count = formatInteger(locale, size);
  if (payments?.count === size && each !== null) {
    return t(locale, "museum.catalogue.acquisitions.paymentsEach", {
      count,
      amount: each,
    });
  }
  return t(locale, STEP_COUNT_KEYS[step], { count });
}

/**
 * For an open call whose payments name their works: the selected works no
 * payment names, so the page can say which payment is not recorded. A
 * payment that names several works pays for each of them.
 */
export function unpaidWorks(
  acquisition: Pick<CatalogueAcquisition, "path" | "steps" | "works">
): CatalogueWork[] {
  if (acquisition.path !== "openCall") return [];
  const hrefs = new Set(
    acquisition.steps.flatMap((step) => {
      if (step.step !== "paid") return [];
      const works = step.works ?? (step.work === null ? [] : [step.work]);
      return works.map((link) => link.href);
    })
  );
  if (hrefs.size === 0) return [];
  return acquisition.works.filter((work) => !hrefs.has(work.href));
}

/**
 * The step whose date the acquisition carries: its first accession when that
 * has a date, else the last step recorded, as the catalogue picks the date.
 * Its name labels the date.
 */
export function datedStep(steps: readonly PathStep[]): PathStep["step"] | null {
  const accession = steps.find((step) => step.step === "accessioned");
  if (accession !== undefined && accession.date !== null) return "accessioned";
  return steps.at(-1)?.step ?? null;
}

/**
 * "Reuben Wu, Pietro Paolini, Gregory Eddi Jones, and 97 more": a long list
 * of artists shortened to its first names, for an index card.
 */
export function shortArtistList(
  locale: SupportedLocale,
  names: readonly string[],
  shown = 3
): string {
  if (names.length <= shown + 1) return formatList(locale, names);
  return formatList(locale, [
    ...names.slice(0, shown),
    t(locale, "museum.catalogue.acquisitions.artistsMoreCount", {
      count: formatInteger(locale, names.length - shown),
    }),
  ]);
}

/**
 * Up to `limit` works that can show a thumbnail, for an index card's
 * strip: a verified still, or a generative work's live frame.
 */
export function thumbnailWorks(
  works: readonly CatalogueWork[],
  limit = 4
): CatalogueWork[] {
  return works
    .filter((work) => work.image !== null || cardLiveUrl(work) !== null)
    .slice(0, limit);
}

/**
 * An amount in wei as ETH, "1.25" for "1250000000000000000", rounded half
 * up to `fractionDigits` places with trailing zeros dropped. Null for
 * anything that is not a whole, non-negative number of wei.
 */
export function formatEthFromWei(
  locale: SupportedLocale,
  wei: string | null,
  fractionDigits = 4
): string | null {
  if (wei === null || !/^\d+$/u.test(wei.trim())) return null;
  const value = BigInt(wei.trim());
  const unit = 10n ** BigInt(WEI_DIGITS - fractionDigits);
  const rounded = (value + unit / 2n) / unit;
  const scale = 10n ** BigInt(fractionDigits);
  const whole = (rounded / scale).toString();
  const fraction = (rounded % scale)
    .toString()
    .padStart(fractionDigits, "0")
    .replace(/0+$/u, "");
  if (rounded === 0n && value > 0n) {
    // Smaller than the rounding step: show it in full rather than as zero.
    const exact = value
      .toString()
      .padStart(WEI_DIGITS, "0")
      .replace(/0+$/u, "");
    return formatDecimalString(locale, `0.${exact}`);
  }
  return formatDecimalString(
    locale,
    fraction === "" ? whole : `${whole}.${fraction}`
  );
}

/** An amount in wei as ETH in full, "2.513665", so funding rows add up as shown. */
export function formatEthExact(
  locale: SupportedLocale,
  wei: string | null
): string | null {
  return formatEthFromWei(locale, wei, WEI_DIGITS);
}

/**
 * What the funders paid in: the Meme Card proceeds and every paying
 * transfer. That includes a transfer from two or more payers, which gives
 * none of them an amount, and one from a payer whose record is not
 * available, which names no one. Null when one row already shows that sum.
 */
export function fundingTotalWei(funding: Funding): string | null {
  const shown = [
    funding.totalWei,
    ...funding.funders.map((funder) => funder.amountWei),
  ].filter((amount) => amount !== null);
  return shown.length === 1 && shown[0] === funding.fundedWei
    ? null
    : funding.fundedWei;
}

/** Whether a funding record establishes anything to show. */
export function hasFunding(funding: Funding | null): funding is Funding {
  return (
    funding !== null &&
    (funding.contributors !== null ||
      funding.totalWei !== null ||
      funding.priceWei !== null ||
      funding.funders.length > 0 ||
      funding.fundedWei !== null ||
      funding.memeCard !== null)
  );
}

export function yearOf(date: string | null): string | null {
  const year = date === null ? undefined : /^(\d{4})/u.exec(date)?.[1];
  return year ?? null;
}

function worksPhrase(locale: SupportedLocale, count: number): string {
  if (count === 0)
    return t(locale, "museum.catalogue.acquisitions.desc.worksUncounted");
  if (count === 1)
    return t(locale, "museum.catalogue.acquisitions.desc.worksCountOne");
  return t(locale, "museum.catalogue.acquisitions.desc.worksCount", {
    count: formatInteger(locale, count),
  });
}

/**
 * "Title: a gift of 3 works by A and B to the 6529 Network Museum in 2026.
 * Accession number 6529NM.2026.001." Long artist lists shorten to "A, B and
 * others"; the accession sentence goes first when the text runs long.
 */
export function acquisitionDescription(
  locale: SupportedLocale,
  acquisition: CatalogueAcquisition
): string {
  const names = acquisition.artists.map((artist) => artist.label);
  const year = yearOf(acquisition.date);
  const works = worksPhrase(locale, acquisition.works.length);
  const artistVariants: (string | null)[] =
    names.length === 0
      ? [null]
      : [
          formatList(locale, names),
          ...[2, 1]
            .filter((count) => count < names.length)
            .map((count) =>
              t(locale, "museum.catalogue.acquisitions.desc.artistsMore", {
                names: names.slice(0, count).join(", "),
              })
            ),
        ];
  const sentences = artistVariants.map((artists) => {
    const what =
      artists === null
        ? works
        : t(locale, "museum.catalogue.acquisitions.desc.by", {
            works,
            artists,
          });
    const phrase = t(
      locale,
      acquisition.path === null
        ? "museum.catalogue.acquisitions.desc.other"
        : DESCRIPTION_PHRASE_KEYS[acquisition.path],
      { what }
    );
    return year === null
      ? t(locale, "museum.catalogue.acquisitions.desc.sentence", {
          title: acquisition.title,
          phrase,
        })
      : t(locale, "museum.catalogue.acquisitions.desc.sentenceYear", {
          title: acquisition.title,
          phrase,
          year,
        });
  });
  const accession =
    acquisition.accessionNumber === null
      ? null
      : t(locale, "museum.catalogue.acquisitions.desc.accession", {
          accession: acquisition.accessionNumber,
        });
  // Fullest last: every sentence alone, then each with its accession number.
  const ordered = [...sentences].reverse();
  const candidates = [
    ...ordered,
    ...(accession === null
      ? []
      : ordered.map((sentence) => `${sentence} ${accession}`)),
  ];
  const fitting = candidates.filter((item) => item.length <= DESCRIPTION_MAX);
  return fitDescription(fitting.length === 0 ? candidates : fitting);
}

/** schema.org Collection for an acquisition page. */
export function acquisitionJsonLd(
  acquisition: CatalogueAcquisition
): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "Collection",
    name: acquisition.title,
    url: canonicalUrl(acquisition.href),
    ...(acquisition.accessionNumber === null
      ? {}
      : { identifier: acquisition.accessionNumber }),
    ...(acquisition.works.length === 0
      ? {}
      : {
          hasPart: acquisition.works.map((work) => ({
            "@type": "VisualArtwork",
            name: work.title,
            url: canonicalUrl(work.href),
          })),
        }),
  };
}

/**
 * For an acquisition with no status word whose works' own records state
 * that a program selected them and they are not yet minted: "16 works
 * selected, not yet minted or accessioned". Only those works are counted.
 */
export function selectedWorksNote(
  locale: SupportedLocale,
  acquisition: Pick<CatalogueAcquisition, "status" | "works">
): string | null {
  return selectedCountText(locale, selectedCount(acquisition));
}
export function selectedCount(
  acquisition: Pick<CatalogueAcquisition, "works" | "status">
) {
  if (acquisition.status !== null) return 0;
  return acquisition.works.filter(
    (work) => work.status === null && work.selectedUnminted
  ).length;
}
export function selectedCountText(locale: SupportedLocale, count: number) {
  if (count === 0) return null;
  return count === 1
    ? t(locale, "museum.catalogue.acquisitions.selectedWorksOne")
    : t(locale, "museum.catalogue.acquisitions.selectedWorks", {
        count: formatInteger(locale, count),
      });
}
