import Link from "next/link";
import type { ReactNode } from "react";
import { FOCUS_RING, TEXT_LINK } from "@/components/museum/catalogue/styles";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/museum-squiggle";
import { ipfsGatewayHref } from "@/lib/museum/catalogue/sourceFiles";
import { squiggleRoutes } from "@/lib/museum/squiggle/exhibition";
import { DAY_ZERO_START, squiggleFacts } from "@/lib/museum/squiggle/facts";
import { etherFromWei, unixDay } from "@/lib/museum/squiggle/format";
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
  squiggleNumbers,
  type SquiggleNumbers,
  type Tally,
} from "./numbersModel";
import {
  countShare,
  ether,
  figure,
  monthYear,
  proseCount,
  share,
  shortDay,
  yearOf,
} from "./numbersText";

const locale = DEFAULT_LOCALE;
const DAY = 86_400;

/** Counts named together in one sentence: all in words, or all in figures. */
function seriesCounts(values: readonly number[]): string[] {
  return values.every((value) => value <= 100)
    ? values.map(proseCount)
    : values.map(figure);
}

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

function columnTitle(label: string, count: number): string {
  return t(locale, "museum.squiggle.numbers.columnTitle", {
    label,
    count: figure(count),
  });
}

function countColumn(): TableColumn {
  return {
    label: t(locale, "museum.squiggle.numbers.table.count"),
    numeric: true,
  };
}

function countColumns(): TableColumn[] {
  return [
    countColumn(),
    { label: t(locale, "museum.squiggle.numbers.table.share"), numeric: true },
  ];
}

function tallyRows<Key>(
  tallies: readonly Tally<Key>[],
  total: number,
  name: (key: Key) => string
): string[][] {
  return tallies.map((entry) => [
    name(entry.key),
    figure(entry.count),
    share(entry.count, total),
  ]);
}

function PublicMintChart({ numbers }: Readonly<{ numbers: SquiggleNumbers }>) {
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
    title: columnTitle(unixDay(day.start), day.count),
  }));
  const axis: AxisLabel[] = days.flatMap((day, index) => {
    const date = new Date(day.start * 1000);
    const dayOfMonth = date.getUTCDate();
    if (dayOfMonth !== 1 && dayOfMonth !== 15) return [];
    const showYear = dayOfMonth === 1 && date.getUTCMonth() === 0;
    return [
      {
        at: index + 0.5,
        label: shortDay(day.start, showYear),
        ...(showYear ? { compactLabel: shortDay(day.start) } : {}),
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
        date: shortDay(pause, true),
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
            count: proseCount(publicMint.count),
            from: unixDay(publicMint.first),
            to: unixDay(publicMint.last),
          })} ${t(locale, "museum.squiggle.numbers.mints.dayZero.line", {
            date: unixDay(DAY_ZERO_START),
            count: proseCount(numbers.dayZero),
          })}`}
        </Line>
      }
    >
      <ColumnChart
        label={t(locale, "museum.squiggle.numbers.mints.public.alt", {
          from: unixDay(first.start),
          to: unixDay(last.start),
          count: figure(publicMint.count),
          peakDate: unixDay(peak.start),
          peak: figure(peak.count),
          pause: unixDay(pause),
        })}
        columns={columns}
        axis={axis}
        markers={markers}
      />
      <ChartTable
        name={heading}
        columns={[
          { label: t(locale, "museum.squiggle.numbers.mints.table.day") },
          countColumn(),
        ]}
        rows={days.map((day) => [unixDay(day.start), figure(day.count)])}
      />
    </ChartBlock>
  );
}

function ReservedChart({ numbers }: Readonly<{ numbers: SquiggleNumbers }>) {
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
    title: columnTitle(monthYear(month.start), month.count),
  }));
  const januaries = months.flatMap((month, index) =>
    new Date(month.start * 1000).getUTCMonth() === 0 ? [index] : []
  );
  const axis: AxisLabel[] = januaries.map((index) => ({
    at: index,
    label: yearOf(months[index]!.start),
  }));
  if ((januaries[0] ?? months.length) >= 4) {
    axis.unshift({ at: 0, label: yearOf(first.start) });
  }
  const heading = t(locale, "museum.squiggle.numbers.mints.reserved.heading");
  return (
    <ChartBlock
      id="squiggle-numbers-reserved"
      title={heading}
      line={
        <Line>
          {t(locale, "museum.squiggle.numbers.mints.reserved.line", {
            count: proseCount(reserved.count),
            from: unixDay(reserved.first),
            to: unixDay(reserved.last),
          })}
        </Line>
      }
    >
      <ColumnChart
        label={t(locale, "museum.squiggle.numbers.mints.reserved.alt", {
          from: monthYear(first.start),
          to: monthYear(last.start),
          count: figure(reserved.count),
          peakMonth: monthYear(peak.start),
          peak: figure(peak.count),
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
          countColumn(),
        ]}
        rows={months.map((month) => [
          monthYear(month.start),
          figure(month.count),
        ])}
      />
    </ChartBlock>
  );
}

function TypeSection({ numbers }: Readonly<{ numbers: SquiggleNumbers }>) {
  const { types, total } = numbers;
  const largest = Math.max(1, ...types.map((type) => type.count));
  const heading = t(locale, "museum.squiggle.numbers.types.heading");
  const items: BarItem[] = types.map((type) => ({
    key: type.key,
    label: type.key,
    value: countShare(type.count, total),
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
            total: figure(total),
            count: figure(countOf(types, "Normal")),
          })}
        </Line>
      </div>
      <BarList items={items} layout="stacked" />
      <Note>{t(locale, "museum.squiggle.numbers.types.caption")}</Note>
      <ChartTable
        name={heading}
        columns={[
          { label: t(locale, "museum.squiggle.numbers.types.table.type") },
          ...countColumns(),
        ]}
        rows={tallyRows(types, total, (key) => key)}
      />
    </RoomSection>
  );
}

function SpectrumSection({ numbers }: Readonly<{ numbers: SquiggleNumbers }>) {
  const { spectrums, total } = numbers;
  // Normal is stated in the sentence; the chart draws the rare spectrums on
  // one scale, so their bars compare truly.
  const rare = spectrums.filter((entry) => entry.key !== "Normal");
  const largest = Math.max(1, ...rare.map((entry) => entry.count));
  const heading = t(locale, "museum.squiggle.numbers.spectrums.heading");
  const normal = countOf(spectrums, "Normal");
  const [rest, hyper, full, perfect] = seriesCounts([
    total - normal,
    countOf(spectrums, "HyperRainbow"),
    countOf(spectrums, "Full Spectrum"),
    countOf(spectrums, "Perfect Spectrum"),
  ]);
  return (
    <RoomSection id="squiggle-numbers-spectrums" title={heading}>
      <div className="tw-mb-6">
        <Line>
          {t(locale, "museum.squiggle.numbers.spectrums.line", {
            total: figure(total),
            normal: figure(normal),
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
          value: countShare(entry.count, total),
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
          ...countColumns(),
        ]}
        rows={tallyRows(spectrums, total, (key) => key)}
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
  const largest = Math.max(1, ...tallies.map((entry) => entry.count));
  return (
    <ChartBlock id={id} title={heading} line={<Line>{line}</Line>}>
      <BarList
        items={tallies.map((entry) => ({
          key: String(entry.key),
          label: name(entry.key),
          value: figure(entry.count),
          ratio: entry.count / largest,
        }))}
        layout="inline"
      />
      <ChartTable
        name={heading}
        columns={[
          { label: t(locale, "museum.squiggle.numbers.other.table.value") },
          ...countColumns(),
        ]}
        rows={tallyRows(tallies, total, name)}
      />
    </ChartBlock>
  );
}

function OtherTraitsSection({
  numbers,
}: Readonly<{ numbers: SquiggleNumbers }>) {
  const { segments, heights, directions, steps, total } = numbers;
  const spread = segments
    .filter((entry) => entry.key < 20)
    .map((entry) => entry.count);
  const [reverse, forward] = seriesCounts([
    countOf(directions, "Reverse"),
    countOf(directions, "Forward"),
  ]);
  const [low, middle, high] = seriesCounts([
    countOf(steps, 50),
    countOf(steps, 200),
    countOf(steps, 1000),
  ]);
  const heightCounts = seriesCounts([countOf(heights, 4), countOf(heights, 3)]);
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
            min: figure(Math.min(...spread)),
            max: figure(Math.max(...spread)),
            top: figure(countOf(segments, 20)),
          })}
          tallies={segments}
          total={total}
          name={figure}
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
          name={figure}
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
          name={figure}
        />
      </div>
    </RoomSection>
  );
}

function HueSection({ numbers }: Readonly<{ numbers: SquiggleNumbers }>) {
  const { hues, total } = numbers;
  const counts = hues.map((band) => band.count);
  const min = figure(Math.min(...counts));
  const max = figure(Math.max(...counts));
  const width = proseCount(HUE_BAND_WIDTH);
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
            total: figure(total),
          })}
        </Line>
      </div>
      <ColumnChart
        label={t(locale, "museum.squiggle.numbers.hue.alt", {
          bands: proseCount(HUE_BANDS),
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
            band.count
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
          ...countColumns(),
        ]}
        rows={hues.map((band) => [
          t(locale, "museum.squiggle.numbers.hue.band", {
            from: band.from,
            to: band.to,
          }),
          figure(band.count),
          share(band.count, total),
        ])}
      />
    </RoomSection>
  );
}

function priceLine(
  prices: SquiggleNumbers["publicPrices"],
  count: number
): string | null {
  const first = prices[0];
  const last = prices.at(-1);
  if (first === undefined || last === undefined) return null;
  if (prices.length === 1) {
    return t(locale, "museum.squiggle.numbers.prices.one", {
      count: proseCount(count),
      amount: etherFromWei(first.wei),
    });
  }
  return t(locale, "museum.squiggle.numbers.prices.many", {
    count: proseCount(count),
    prices: proseCount(prices.length),
    min: etherFromWei(first.wei),
    max: etherFromWei(last.wei),
  });
}

function reservedPriceLine(numbers: SquiggleNumbers): string | null {
  const prices = numbers.reservedPrices;
  const first = prices[0];
  const last = prices.at(-1);
  const count = proseCount(numbers.reserved.count);
  if (first === undefined || last === undefined) return null;
  if (prices.length === 1) {
    return first.wei === "0"
      ? t(locale, "museum.squiggle.numbers.prices.reservedFree", { count })
      : t(locale, "museum.squiggle.numbers.prices.reservedOne", {
          count,
          amount: etherFromWei(first.wei),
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
      paid: proseCount(onlyPaid.count),
      amount: etherFromWei(onlyPaid.wei),
      free: proseCount(free),
    });
  }
  return t(locale, "museum.squiggle.numbers.prices.reservedRange", {
    count,
    prices: proseCount(prices.length),
    min: etherFromWei(first.wei),
    max: etherFromWei(last.wei),
  });
}

/** The public mint's prices as bars, drawn only when there is more than one. */
function PriceChart({ numbers }: Readonly<{ numbers: SquiggleNumbers }>) {
  const { publicPrices, publicMint } = numbers;
  const largest = Math.max(1, ...publicPrices.map((price) => price.count));
  return (
    <div className="tw-mb-8">
      <BarList
        items={publicPrices.map((price) => ({
          key: price.wei,
          label: ether(price.wei),
          value: figure(price.count),
          ratio: price.count / largest,
        }))}
        layout="inline"
      />
      <ChartTable
        name={t(locale, "museum.squiggle.numbers.prices.heading")}
        columns={[
          { label: t(locale, "museum.squiggle.numbers.prices.table.price") },
          ...countColumns(),
        ]}
        rows={publicPrices.map((price) => [
          ether(price.wei),
          figure(price.count),
          share(price.count, publicMint.count),
        ])}
      />
    </div>
  );
}

function PriceSection({ numbers }: Readonly<{ numbers: SquiggleNumbers }>) {
  const { publicPrices, publicMint } = numbers;
  const line = priceLine(publicPrices, publicMint.count);
  const reservedLine = reservedPriceLine(numbers);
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
            senders: proseCount(numbers.publicSenders),
          })}
        </Line>
        {numbers.publicRecipients === numbers.publicSenders ? null : (
          <Line>
            {t(locale, "museum.squiggle.numbers.minters.recipients", {
              count: proseCount(publicMint.count),
              recipients: proseCount(numbers.publicRecipients),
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
}: Readonly<{ set: SquiggleTokenSet; cid: string }>) {
  const parts = tRich<ReactNode>(locale, "museum.squiggle.numbers.source", {
    block: figure(set.evidenceBlock),
    date: unixDay(set.evidenceUnix),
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
  set,
  cid,
}: Readonly<{ set: SquiggleTokenSet; cid: string }>) {
  const numbers = squiggleNumbers(set, squiggleFacts(set));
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
