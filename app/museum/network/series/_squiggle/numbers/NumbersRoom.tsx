"use client";
import { museumDate } from "@/components/museum/catalogue/museumDate";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
import Link from "next/link";
import type { ReactNode } from "react";
import { FOCUS_RING, TEXT_LINK } from "@/components/museum/catalogue/styles";
import { t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/museum-squiggle";
import { ipfsGatewayHref } from "@/lib/museum/catalogue/sourceFiles";
import { squiggleRoutes } from "@/lib/museum/squiggle/exhibition";
import { DAY_ZERO_START } from "@/lib/museum/squiggle/facts";
import { etherFromWei, unixIsoDay } from "@/lib/museum/squiggle/format";
import { hueStyle } from "@/lib/museum/squiggle/script";
import type { SquiggleTokenSet } from "@/lib/museum/squiggle/tokenSet";
import { SquiggleImage } from "../SquiggleImage";
import {
  BarList,
  ChartBlock,
  ChartTable,
  ColumnChart,
  PROSE,
  RoomSection,
  type AxisLabel,
  type BarItem,
  type ChartMarker,
  type Column,
  type TableColumn,
} from "./ChartParts";
import {
  busiest,
  countOf,
  HUE_BAND_WIDTH,
  HUE_BANDS,
  type SquiggleNumbers,
  type Tally,
} from "./numbersModel";
import {
  seriesCounts,
  countShare,
  ether,
  figure,
  monthYear,
  proseCount,
  share,
  shortDay,
  yearOf,
} from "./numbersText";

const DAY = 86_400;

function Line({ children }: Readonly<{ children: string }>) {
  return <p className={PROSE}>{children}</p>;
}

function Note({ children }: Readonly<{ children: string }>) {
  return (
    <p className="tw-m-0 tw-mt-3 tw-max-w-3xl tw-text-sm tw-leading-6 tw-text-iron-400">
      {children}
    </p>
  );
}

function columnTitle(
  label: string,
  count: number,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  return t(locale, "museum.squiggle.numbers.columnTitle", {
    label,
    count: figure(count, locale),
  });
}

function countColumn(locale: MessageLocale = DEFAULT_LOCALE): TableColumn {
  return {
    label: t(locale, "museum.squiggle.numbers.table.count"),
    numeric: true,
  };
}

function countColumns(locale: MessageLocale = DEFAULT_LOCALE): TableColumn[] {
  return [
    countColumn(locale),
    { label: t(locale, "museum.squiggle.numbers.table.share"), numeric: true },
  ];
}

function tallyRows<Key>(
  tallies: readonly Tally<Key>[],
  total: number,
  name: (key: Key) => string,
  locale: MessageLocale = DEFAULT_LOCALE
): string[][] {
  return tallies.map((entry) => [
    name(entry.key),
    figure(entry.count, locale),
    share(entry.count, total, locale),
  ]);
}

function PublicMintChart({ numbers }: Readonly<{ numbers: SquiggleNumbers }>) {
  const locale = useBrowserLocale();

  const { days, publicMint, pause } = numbers;
  const first = days[0];
  const last = days.at(-1);
  const peak = busiest(days);
  if (
    first === undefined ||
    last === undefined ||
    peak === null ||
    publicMint.first === null ||
    publicMint.last === null
  ) {
    return null;
  }
  const columns: Column[] = days.map((day) => ({
    key: String(day.start),
    value: day.count,
    title: columnTitle(
      museumDate(unixIsoDay(day.start), locale) ?? "",
      day.count,
      locale
    ),
  }));
  const axis: AxisLabel[] = days.flatMap((day, index) => {
    const date = new Date(day.start * 1000);
    const dayOfMonth = date.getUTCDate();
    if (dayOfMonth !== 1 && dayOfMonth !== 15) return [];
    const showYear = dayOfMonth === 1 && date.getUTCMonth() === 0;
    return [
      {
        at: index + 0.5,
        label: shortDay(day.start, showYear, locale),
        ...(showYear
          ? { compactLabel: shortDay(day.start, undefined, locale) }
          : {}),
        ...(dayOfMonth === 15 ? { showFrom: "fortnight" as const } : {}),
      },
    ];
  });
  const dayZero = days.findIndex((day) => day.start === DAY_ZERO_START);
  const markers: ChartMarker[] = [
    ...(dayZero === -1
      ? []
      : [
          {
            at: dayZero,
            label: t(locale, "museum.squiggle.numbers.mints.marker.dayZero"),
            line: false,
          },
        ]),
    {
      at: (pause - first.start) / DAY,
      label: t(locale, "museum.squiggle.numbers.mints.marker.pause", {
        date: shortDay(pause, true, locale),
      }),
      line: true,
    },
  ];
  const heading = t(locale, "museum.squiggle.numbers.mints.public.heading");
  return (
    <ChartBlock
      id="squiggle-numbers-public"
      title={heading}
      line={
        <Line>
          {`${t(locale, "museum.squiggle.numbers.mints.public.line", {
            count: proseCount(publicMint.count, locale),
            from: museumDate(unixIsoDay(publicMint.first), locale) ?? "",
            to: museumDate(unixIsoDay(publicMint.last), locale) ?? "",
          })} ${t(locale, "museum.squiggle.numbers.mints.dayZero.line", {
            date: museumDate(unixIsoDay(DAY_ZERO_START), locale) ?? "",
            count: proseCount(numbers.dayZero, locale),
          })}`}
        </Line>
      }
    >
      <ColumnChart
        label={t(locale, "museum.squiggle.numbers.mints.public.alt", {
          from: museumDate(unixIsoDay(first.start), locale) ?? "",
          to: museumDate(unixIsoDay(last.start), locale) ?? "",
          count: figure(publicMint.count, locale),
          peakDate: museumDate(unixIsoDay(peak.start), locale) ?? "",
          peak: figure(peak.count, locale),
          pause: museumDate(unixIsoDay(pause), locale) ?? "",
        })}
        columns={columns}
        axis={axis}
        markers={markers}
      />
      <ChartTable
        name={heading}
        columns={[
          { label: t(locale, "museum.squiggle.numbers.mints.table.day") },
          countColumn(locale),
        ]}
        rows={days.map((day) => [
          museumDate(unixIsoDay(day.start), locale) ?? "",
          figure(day.count, locale),
        ])}
      />
    </ChartBlock>
  );
}

function ReservedChart({ numbers }: Readonly<{ numbers: SquiggleNumbers }>) {
  const locale = useBrowserLocale();

  const { months, reserved } = numbers;
  const first = months[0];
  const last = months.at(-1);
  const peak = busiest(months);
  if (
    first === undefined ||
    last === undefined ||
    peak === null ||
    reserved.first === null ||
    reserved.last === null
  ) {
    return null;
  }
  const columns: Column[] = months.map((month) => ({
    key: String(month.start),
    value: month.count,
    title: columnTitle(monthYear(month.start, locale), month.count, locale),
  }));
  const januaries = months.flatMap((month, index) =>
    new Date(month.start * 1000).getUTCMonth() === 0 ? [index] : []
  );
  const axis: AxisLabel[] = januaries.map((index) => ({
    at: index,
    label: yearOf(months[index]!.start, locale),
  }));
  if ((januaries[0] ?? months.length) >= 4) {
    axis.unshift({ at: 0, label: yearOf(first.start, locale) });
  }
  const heading = t(locale, "museum.squiggle.numbers.mints.reserved.heading");
  return (
    <ChartBlock
      id="squiggle-numbers-reserved"
      title={heading}
      line={
        <Line>
          {t(locale, "museum.squiggle.numbers.mints.reserved.line", {
            count: proseCount(reserved.count, locale),
            from: museumDate(unixIsoDay(reserved.first), locale) ?? "",
            to: museumDate(unixIsoDay(reserved.last), locale) ?? "",
          })}
        </Line>
      }
    >
      <ColumnChart
        label={t(locale, "museum.squiggle.numbers.mints.reserved.alt", {
          from: monthYear(first.start, locale),
          to: monthYear(last.start, locale),
          count: figure(reserved.count, locale),
          peakMonth: monthYear(peak.start, locale),
          peak: figure(peak.count, locale),
        })}
        columns={columns}
        axis={axis.map((tick, index) => ({
          ...tick,
          ...(index > 0 && index < axis.length - 1
            ? { showFrom: "secondary" as const }
            : {}),
        }))}
      />
      <ChartTable
        name={heading}
        columns={[
          { label: t(locale, "museum.squiggle.numbers.mints.table.month") },
          countColumn(locale),
        ]}
        rows={months.map((month) => [
          monthYear(month.start, locale),
          figure(month.count, locale),
        ])}
      />
    </ChartBlock>
  );
}

function TypeSection({ numbers }: Readonly<{ numbers: SquiggleNumbers }>) {
  const locale = useBrowserLocale();

  const { types, total } = numbers;
  const largest = Math.max(1, ...types.map((type) => type.count));
  const heading = t(locale, "museum.squiggle.numbers.types.heading");
  const items: BarItem[] = types.map((type) => ({
    key: type.key,
    label: type.key,
    value: countShare(type.count, total, locale),
    ratio: type.count / largest,
    lead:
      type.example === null ? (
        <span />
      ) : (
        <Link
          href={squiggleRoutes.token(type.example.tokenId)}
          className={`tw-block tw-w-[4.5rem] tw-max-w-full tw-no-underline ${FOCUS_RING}`}
        >
          <SquiggleImage
            hash={type.example.hash}
            label={t(locale, "museum.squiggle.numbers.types.example", {
              number: type.example.tokenId,
              type: type.key,
            })}
            lazy
            className="tw-rounded-sm"
          />
          <span
            aria-hidden="true"
            className="tw-mt-1 tw-block tw-text-xs tw-tabular-nums tw-text-iron-500"
          >
            {`#${type.example.tokenId}`}
          </span>
        </Link>
      ),
  }));
  return (
    <RoomSection id="squiggle-numbers-types" title={heading}>
      <div className="tw-mb-6">
        <Line>
          {t(locale, "museum.squiggle.numbers.types.line", {
            total: figure(total, locale),
            count: figure(countOf(types, "Normal"), locale),
          })}
        </Line>
      </div>
      <BarList items={items} layout="stacked" />
      <Note>{t(locale, "museum.squiggle.numbers.types.caption")}</Note>
      <ChartTable
        name={heading}
        columns={[
          { label: t(locale, "museum.squiggle.numbers.types.table.type") },
          ...countColumns(locale),
        ]}
        rows={tallyRows(types, total, (key) => key, locale)}
      />
    </RoomSection>
  );
}

function SpectrumSection({ numbers }: Readonly<{ numbers: SquiggleNumbers }>) {
  const locale = useBrowserLocale();

  const { spectrums, total } = numbers;
  // Normal is stated in the sentence; the chart draws the rare spectrums on
  // one scale, so their bars compare truly.
  const rare = spectrums.filter((entry) => entry.key !== "Normal");
  const largest = Math.max(1, ...rare.map((entry) => entry.count));
  const heading = t(locale, "museum.squiggle.numbers.spectrums.heading");
  const normal = countOf(spectrums, "Normal");
  const [rest, hyper, full, perfect] = seriesCounts(
    [
      total - normal,
      countOf(spectrums, "HyperRainbow"),
      countOf(spectrums, "Full Spectrum"),
      countOf(spectrums, "Perfect Spectrum"),
    ],
    locale
  );
  return (
    <RoomSection id="squiggle-numbers-spectrums" title={heading}>
      <div className="tw-mb-6">
        <Line>
          {t(locale, "museum.squiggle.numbers.spectrums.line", {
            total: figure(total, locale),
            normal: figure(normal, locale),
            rest: rest!,
            hyper: hyper!,
            full: full!,
            perfect: perfect!,
          })}
        </Line>
      </div>
      <BarList
        items={rare.map((entry) => ({
          key: entry.key,
          label: entry.key,
          value: countShare(entry.count, total, locale),
          ratio: entry.count / largest,
        }))}
        layout="stacked"
      />
      <ChartTable
        name={heading}
        columns={[
          {
            label: t(
              locale,
              "museum.squiggle.numbers.spectrums.table.spectrum"
            ),
          },
          ...countColumns(locale),
        ]}
        rows={tallyRows(spectrums, total, (key) => key, locale)}
      />
    </RoomSection>
  );
}

function TraitGroup<Key>({
  id,
  heading,
  line,
  tallies,
  total,
  name,
}: Readonly<{
  id: string;
  heading: string;
  line: string;
  tallies: readonly Tally<Key>[];
  total: number;
  name: (key: Key) => string;
}>) {
  const locale = useBrowserLocale();

  const largest = Math.max(1, ...tallies.map((entry) => entry.count));
  return (
    <ChartBlock id={id} title={heading} line={<Line>{line}</Line>}>
      <BarList
        items={tallies.map((entry) => ({
          key: String(entry.key),
          label: name(entry.key),
          value: figure(entry.count, locale),
          ratio: entry.count / largest,
        }))}
        layout="inline"
      />
      <ChartTable
        name={heading}
        columns={[
          { label: t(locale, "museum.squiggle.numbers.other.table.value") },
          ...countColumns(locale),
        ]}
        rows={tallyRows(tallies, total, name, locale)}
      />
    </ChartBlock>
  );
}

function OtherTraitsSection({
  numbers,
}: Readonly<{ numbers: SquiggleNumbers }>) {
  const locale = useBrowserLocale();

  const { segments, heights, directions, steps, total } = numbers;
  const spread = segments
    .filter((entry) => entry.key < 20)
    .map((entry) => entry.count);
  const [reverse, forward] = seriesCounts(
    [countOf(directions, "Reverse"), countOf(directions, "Forward")],
    locale
  );
  const [low, middle, high] = seriesCounts(
    [countOf(steps, 50), countOf(steps, 200), countOf(steps, 1000)],
    locale
  );
  const heightCounts = seriesCounts(
    [countOf(heights, 4), countOf(heights, 3)],
    locale
  );
  return (
    <RoomSection
      id="squiggle-numbers-other"
      title={t(locale, "museum.squiggle.numbers.other.heading")}
    >
      <div className="tw-mt-6 tw-grid tw-gap-x-10 tw-gap-y-12 sm:tw-grid-cols-2">
        <TraitGroup
          id="squiggle-numbers-segments"
          heading={t(locale, "museum.squiggle.numbers.segments.heading")}
          line={t(locale, "museum.squiggle.numbers.segments.line", {
            min: figure(Math.min(...spread), locale),
            max: figure(Math.max(...spread), locale),
            top: figure(countOf(segments, 20), locale),
          })}
          tallies={segments}
          total={total}
          name={(value) => figure(value, locale)}
        />
        <TraitGroup
          id="squiggle-numbers-height"
          heading={t(locale, "museum.squiggle.numbers.height.heading")}
          line={t(locale, "museum.squiggle.numbers.height.line", {
            tall: heightCounts[0] ?? "",
            rest: heightCounts[1] ?? "",
          })}
          tallies={heights}
          total={total}
          name={(value) => figure(value, locale)}
        />
        <TraitGroup
          id="squiggle-numbers-direction"
          heading={t(locale, "museum.squiggle.numbers.direction.heading")}
          line={t(locale, "museum.squiggle.numbers.direction.line", {
            reverse: reverse!,
            forward: forward!,
          })}
          tallies={directions}
          total={total}
          name={(key) => key}
        />
        <TraitGroup
          id="squiggle-numbers-steps"
          heading={t(locale, "museum.squiggle.numbers.steps.heading")}
          line={t(locale, "museum.squiggle.numbers.steps.line", {
            low: low!,
            middle: middle!,
            high: high!,
          })}
          tallies={steps}
          total={total}
          name={(value) => figure(value, locale)}
        />
      </div>
    </RoomSection>
  );
}

function HueSection({ numbers }: Readonly<{ numbers: SquiggleNumbers }>) {
  const locale = useBrowserLocale();

  const { hues, total } = numbers;
  const counts = hues.map((band) => band.count);
  const min = figure(Math.min(...counts), locale);
  const max = figure(Math.max(...counts), locale);
  const width = proseCount(HUE_BAND_WIDTH, locale);
  const heading = t(locale, "museum.squiggle.numbers.hue.heading");
  const axis: AxisLabel[] = [0, 64, 128, 192].map((hue) => ({
    at: hue / HUE_BAND_WIDTH,
    label: String(hue),
    ...(hue === 128 ? { showFrom: "middle" as const } : {}),
    ...(hue === 64 || hue === 192 ? { showFrom: "secondary" as const } : {}),
  }));
  axis.push({ at: HUE_BANDS, label: "255" });
  return (
    <RoomSection id="squiggle-numbers-hue" title={heading}>
      <div className="tw-mb-6">
        <Line>
          {t(locale, "museum.squiggle.numbers.hue.line", {
            width,
            min,
            max,
            total: figure(total, locale),
          })}
        </Line>
      </div>
      <ColumnChart
        label={t(locale, "museum.squiggle.numbers.hue.alt", {
          bands: proseCount(HUE_BANDS, locale),
          width,
          min,
          max,
        })}
        columns={hues.map((band) => ({
          key: String(band.index),
          value: band.count,
          title: columnTitle(
            t(locale, "museum.squiggle.numbers.hue.bandLabel", {
              from: band.from,
              to: band.to,
            }),
            band.count,
            locale
          ),
          fill: hueStyle((band.from + band.to) / 2),
        }))}
        axis={axis}
      />
      <Note>{t(locale, "museum.squiggle.numbers.hue.note")}</Note>
      <ChartTable
        name={heading}
        columns={[
          { label: t(locale, "museum.squiggle.numbers.hue.table.band") },
          ...countColumns(locale),
        ]}
        rows={hues.map((band) => [
          t(locale, "museum.squiggle.numbers.hue.band", {
            from: band.from,
            to: band.to,
          }),
          figure(band.count, locale),
          share(band.count, total, locale),
        ])}
      />
    </RoomSection>
  );
}

function priceLine(
  prices: SquiggleNumbers["publicPrices"],
  count: number,
  locale: MessageLocale = DEFAULT_LOCALE
): string | null {
  const first = prices[0];
  const last = prices.at(-1);
  if (first === undefined || last === undefined) return null;
  if (prices.length === 1) {
    return t(locale, "museum.squiggle.numbers.prices.one", {
      count: proseCount(count, locale),
      amount: etherFromWei(first.wei, locale),
    });
  }
  return t(locale, "museum.squiggle.numbers.prices.many", {
    count: proseCount(count, locale),
    prices: proseCount(prices.length, locale),
    min: etherFromWei(first.wei, locale),
    max: etherFromWei(last.wei, locale),
  });
}

function reservedPriceLine(
  numbers: SquiggleNumbers,
  locale: MessageLocale = DEFAULT_LOCALE
): string | null {
  const prices = numbers.reservedPrices;
  const first = prices[0];
  const last = prices.at(-1);
  const count = proseCount(numbers.reserved.count, locale);
  if (first === undefined || last === undefined) return null;
  if (prices.length === 1) {
    return first.wei === "0"
      ? t(locale, "museum.squiggle.numbers.prices.reservedFree", { count })
      : t(locale, "museum.squiggle.numbers.prices.reservedOne", {
          count,
          amount: etherFromWei(first.wei, locale),
        });
  }
  const paid = prices.filter((price) => price.wei !== "0");
  const free = prices.find((price) => price.wei === "0")?.count ?? 0;
  const onlyPaid = paid[0];
  // The sentence names one amount, sent by the artist's address: it is used
  // only when the data says exactly that.
  if (
    paid.length === 1 &&
    onlyPaid !== undefined &&
    numbers.reservedPaidByArtist
  ) {
    return t(locale, "museum.squiggle.numbers.prices.reservedMany", {
      count,
      paid: proseCount(onlyPaid.count, locale),
      amount: etherFromWei(onlyPaid.wei, locale),
      free: proseCount(free, locale),
    });
  }
  return t(locale, "museum.squiggle.numbers.prices.reservedRange", {
    count,
    prices: proseCount(prices.length, locale),
    min: etherFromWei(first.wei, locale),
    max: etherFromWei(last.wei, locale),
  });
}

/** The public mint's prices as bars, drawn only when there is more than one. */
function PriceChart({ numbers }: Readonly<{ numbers: SquiggleNumbers }>) {
  const locale = useBrowserLocale();

  const { publicPrices, publicMint } = numbers;
  const largest = Math.max(1, ...publicPrices.map((price) => price.count));
  return (
    <div className="tw-mb-8">
      <BarList
        items={publicPrices.map((price) => ({
          key: price.wei,
          label: ether(price.wei, locale),
          value: figure(price.count, locale),
          ratio: price.count / largest,
        }))}
        layout="inline"
      />
      <ChartTable
        name={t(locale, "museum.squiggle.numbers.prices.heading")}
        columns={[
          { label: t(locale, "museum.squiggle.numbers.prices.table.price") },
          ...countColumns(locale),
        ]}
        rows={publicPrices.map((price) => [
          ether(price.wei, locale),
          figure(price.count, locale),
          share(price.count, publicMint.count, locale),
        ])}
      />
    </div>
  );
}

function PriceSection({ numbers }: Readonly<{ numbers: SquiggleNumbers }>) {
  const locale = useBrowserLocale();

  const { publicPrices, publicMint } = numbers;
  const line = priceLine(publicPrices, publicMint.count, locale);
  const reservedLine = reservedPriceLine(numbers, locale);
  // A single price is said in its sentence; a chart of one bar says no more.
  const charted = publicPrices.length > 1;
  return (
    <RoomSection
      id="squiggle-numbers-prices"
      title={t(locale, "museum.squiggle.numbers.prices.heading")}
    >
      {charted && line !== null ? (
        <div className="tw-mb-6">
          <Line>{line}</Line>
        </div>
      ) : null}
      {charted ? <PriceChart numbers={numbers} /> : null}
      <div className="tw-flex tw-flex-col tw-gap-3">
        {!charted && line !== null ? <Line>{line}</Line> : null}
        <Line>
          {t(locale, "museum.squiggle.numbers.minters.line", {
            senders: proseCount(numbers.publicSenders, locale),
          })}
        </Line>
        {numbers.publicRecipients === numbers.publicSenders ? null : (
          <Line>
            {t(locale, "museum.squiggle.numbers.minters.recipients", {
              count: proseCount(publicMint.count, locale),
              recipients: proseCount(numbers.publicRecipients, locale),
            })}
          </Line>
        )}
        {reservedLine === null ? null : <Line>{reservedLine}</Line>}
      </div>
    </RoomSection>
  );
}

function Source({
  set,
  cid,
}: Readonly<{
  set: Pick<SquiggleTokenSet, "evidenceBlock" | "evidenceUnix">;
  cid: string;
}>) {
  const locale = useBrowserLocale();

  const parts = tRich<ReactNode>(locale, "museum.squiggle.numbers.source", {
    block: figure(set.evidenceBlock, locale),
    date: museumDate(unixIsoDay(set.evidenceUnix), locale) ?? "",
    cid: (
      <a
        key="cid"
        href={ipfsGatewayHref(cid)}
        className={`${TEXT_LINK} tw-break-all tw-font-mono tw-text-xs`}
        rel="noopener noreferrer"
      >
        {cid}
      </a>
    ),
  });
  return (
    <p className="tw-m-0 tw-mt-20 tw-max-w-3xl tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-pt-6 tw-text-sm tw-leading-6 tw-text-iron-400">
      {parts}
    </p>
  );
}

/**
 * Room 6: the 10,000 Chromie Squiggles as data. Every number is computed
 * from the token set at request time.
 */
export function NumbersRoom({
  numbers,
  set,
  cid,
}: Readonly<{
  set: Pick<SquiggleTokenSet, "evidenceBlock" | "evidenceUnix">;
  cid: string;
  numbers: SquiggleNumbers;
}>) {
  const locale = useBrowserLocale();

  return (
    <div className="tw-min-w-0 tw-max-w-3xl">
      <RoomSection
        id="squiggle-numbers-mints"
        title={t(locale, "museum.squiggle.numbers.mints.heading")}
      >
        <div className="tw-mt-6 tw-flex tw-flex-col tw-gap-14">
          <PublicMintChart numbers={numbers} />
          <ReservedChart numbers={numbers} />
        </div>
      </RoomSection>
      <TypeSection numbers={numbers} />
      <SpectrumSection numbers={numbers} />
      <OtherTraitsSection numbers={numbers} />
      <HueSection numbers={numbers} />
      <PriceSection numbers={numbers} />
      <Source set={set} cid={cid} />
    </div>
  );
}
