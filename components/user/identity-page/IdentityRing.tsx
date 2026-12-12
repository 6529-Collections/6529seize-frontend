"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger } from "@/i18n/format";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import { ringCaption } from "./ringCaption";

/**
 * The identity ring: the identity in the middle with its level, each wallet
 * a bead around it, the primary filled. The wallet that stands for the
 * identity on the 6529 chain, when it runs validators, carries one small
 * dot per validator, and the caption counts them. As in the validator
 * app's ring, no words sit by its bead. The same geometry as the validator
 * app's identity ring, drawn at the size it shows so its words keep their
 * size.
 */
interface IdentityRingProps {
  readonly name: string;
  readonly level: number;
  readonly wallets: readonly string[];
  readonly primary: string | null;
  /** The wallet that stands for the identity on the 6529 chain. */
  readonly standsFor: string | null;
  readonly validators: number;
  /**
   * Whether this site asks the 6529 chain which of these wallets runs
   * validators. If so, every bead holds room for validator dots and the
   * caption for their count from the start, so the ring keeps its size and
   * place when the chain answers, whatever it says.
   */
  readonly roomForValidators: boolean;
  readonly className?: string | undefined;
}

const same = (a: string | null, b: string | null) =>
  !!a && !!b && a.toLowerCase() === b.toLowerCase();

export const shortWallet = (wallet: string) =>
  wallet.length > 12 ? `${wallet.slice(0, 6)}…${wallet.slice(-4)}` : wallet;

/** One small dot per validator around the bead, on its outer side. */
function satellites(
  x: number,
  y: number,
  angle: number,
  count: number,
  distance: number
) {
  const shown = Math.min(count, 8);
  const spread = Math.PI / 5;
  return Array.from({ length: shown }, (_, i) => {
    const a = angle + (i - (shown - 1) / 2) * spread;
    return {
      cx: x + distance * Math.cos(a),
      cy: y + distance * Math.sin(a),
    };
  });
}

/** The wide ring's width across: narrower for one or two wallets. */
function ringRx(n: number): number {
  if (n === 1) return 110;
  if (n === 2) return 100;
  return 130;
}

/** The wide ring's height: taller as wallets are added. */
function ringRy(n: number): number {
  if (n > 8) return 140;
  if (n > 4) return 100;
  return 76;
}

/** Where a bead sits around the hub, in radians; one wallet on the right. */
function beadAngle(i: number, n: number): number {
  if (n === 1) return 0;
  if (n === 2) return i === 0 ? Math.PI : 0;
  const offset = n % 2 === 1 ? 0 : Math.PI / n;
  return -Math.PI / 2 + (2 * Math.PI * i) / n + offset;
}

/** -1 for a bead straight above the hub, 1 straight below, else 0. */
function centredSide(a: number, n: number): number {
  if (n > 3 || Math.abs(Math.cos(a)) > 0.25) return 0;
  return Math.sign(Math.sin(a));
}

/** How much further out a bead's labels sit, clear of its dots' room. */
const RUNNER_PAD = 10;

/**
 * The validator count the caption sets room for: two digits, so its size
 * holds for any count up to 99.
 */
const ROOM_FOR_VALIDATORS = 99;

/**
 * The ring's name for screen readers: its caption, and the wallet that
 * runs the validators, as the validator app's ring names it.
 */
function ringLabel(
  locale: ReturnType<typeof useBrowserLocale>,
  name: string,
  caption: string,
  runner: string | null,
  validators: number
): string {
  if (!runner || validators <= 0) {
    return t(locale, "identityPage.ring.label", { name, caption });
  }
  return t(
    locale,
    validators === 1
      ? "identityPage.ring.labelRuns.one"
      : "identityPage.ring.labelRuns.other",
    {
      name,
      caption,
      wallet: shortWallet(runner),
      count: formatInteger(locale, validators),
    }
  );
}

/**
 * Where a bead's address and its tag go: over a bead above the hub (the
 * tag over the address), under one below it, otherwise beside it. A bead
 * with room for validator dots around it has its labels `pad` further out.
 */
function beadLabel(x: number, y: number, a: number, n: number, pad: number) {
  const side = centredSide(a, n);
  if (side === -1) {
    return {
      anchor: "middle" as const,
      lx: x,
      ly: y - 16 - pad,
      tagY: y - 32 - pad,
    };
  }
  if (side === 1) {
    return {
      anchor: "middle" as const,
      lx: x,
      ly: y + 26 + pad,
      tagY: y + 42 + pad,
    };
  }
  const right = Math.cos(a) >= 0;
  return {
    anchor: right ? ("start" as const) : ("end" as const),
    lx: right ? x + 20 + pad : x - 20 - pad,
    ly: y + 4,
    tagY: y + 20,
  };
}

/** About how wide a 12 px label is: a little over, so none is cut. */
function labelWidth(text: string): number {
  return 7 * text.length;
}

/** Where a bead's labels run across, from its label point and anchor. */
function labelSpan(
  lx: number,
  anchor: "start" | "middle" | "end",
  width: number
): readonly [number, number] {
  if (anchor === "start") return [lx, lx + width];
  if (anchor === "end") return [lx - width, lx];
  return [lx - width / 2, lx + width / 2];
}

/**
 * Where the hub sits across, and how wide the picture is, so every bead
 * and every label fits: centred in the usual width when they fit, wider
 * when they do not. Spans are measured from the hub.
 */
function fitAcross(
  spans: readonly (readonly [number, number])[],
  minWidth: number
): { readonly cx: number; readonly width: number } {
  const margin = 4;
  const left = Math.min(...spans.map(([from]) => from));
  const right = Math.max(...spans.map(([, to]) => to));
  const width = Math.max(minWidth, Math.ceil(right - left + 2 * margin));
  return { cx: (width - (right - left)) / 2 - left, width };
}

/**
 * Room over or under the ring for a centred bead's labels, further out for
 * a bead with room for validator dots.
 */
function centredRoom(
  side: number,
  wallets: readonly string[],
  angles: readonly number[],
  tagLines: (wallet: string) => number,
  dotRoom: (wallet: string) => boolean
): number {
  const n = wallets.length;
  const rooms = wallets
    .filter((_, i) => centredSide(angles[i] ?? 0, n) === side)
    .map(
      (wallet) =>
        46 +
        (dotRoom(wallet) ? RUNNER_PAD : 0) +
        16 * Math.max(0, tagLines(wallet) - 1)
    );
  return Math.max(24, ...rooms);
}

/** The wide ring, for the header's right column. */
function IdentityRingFigure({
  name,
  level,
  wallets,
  primary,
  standsFor,
  validators,
  roomForValidators,
  className = "",
}: IdentityRingProps) {
  const locale = useBrowserLocale();
  const n = wallets.length;
  const W = 440;
  const R = 50;
  const rx = ringRx(n);
  const ry = ringRy(n);
  const angles = wallets.map((_, i) => beadAngle(i, n));
  const tags = n <= 6;
  const runsOf = (wallet: string) => validators > 0 && same(wallet, standsFor);
  // Which wallet runs validators comes from a chain read that answers
  // after the page is drawn. Where the site asks, every bead holds room
  // for the dots, its labels further out. The ring keeps its size and
  // place when the read answers, and the dots fill that room.
  const dotRoom = (wallet: string) => roomForValidators || runsOf(wallet);
  const tagLines = (wallet: string) =>
    tags ? Number(same(wallet, primary)) : 0;
  // A bead straight above or below the hub carries its labels over or
  // under it: room for them there, otherwise room for validator dots.
  const top = centredRoom(-1, wallets, angles, tagLines, dotRoom);
  const bottom = centredRoom(1, wallets, angles, tagLines, dotRoom);
  const cy = n === 1 ? R + 8 : ry + top;
  const H = n === 1 ? 2 * R + 16 : cy + ry + bottom;
  const caption = ringCaption(locale, level, n, validators);
  const primaryWord = t(locale, "identityPage.ring.primary");
  const labelsOf = (wallet: string) => [
    shortWallet(wallet),
    ...(tags && same(wallet, primary) ? [primaryWord] : []),
  ];
  // Measured from the hub: the ring, each bead with its dots or their
  // room, and each bead's labels, so a label beside the ring is never cut.
  const spans = [
    [-rx - 2, rx + 2] as const,
    ...wallets.flatMap((wallet, i) => {
      const a = angles[i] ?? 0;
      const ox = rx * Math.cos(a);
      const room = dotRoom(wallet);
      const reach = room ? 24 : 9;
      const { anchor, lx } = beadLabel(ox, 0, a, n, room ? RUNNER_PAD : 0);
      const width = Math.max(...labelsOf(wallet).map(labelWidth));
      return [[ox - reach, ox + reach] as const, labelSpan(lx, anchor, width)];
    }),
  ];
  const { cx, width: wide } = fitAcross(spans, W);
  const beads = wallets.map((wallet, i) => {
    const a = angles[i] ?? 0;
    return { wallet, a, x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) };
  });
  return (
    <svg
      viewBox={`0 0 ${wide} ${H}`}
      width={wide}
      height={H}
      role="img"
      aria-label={ringLabel(locale, name, caption, standsFor, validators)}
      className={`tw-block tw-h-auto tw-max-w-full ${className}`}
      data-identity-ring="wide"
    >
      {n > 1 ? (
        <ellipse
          cx={cx}
          cy={cy}
          rx={rx}
          ry={ry}
          className="tw-fill-iron-900/40 tw-stroke-iron-700"
          strokeWidth={1}
        />
      ) : null}
      {beads.map(({ wallet, a, x, y }) => {
        const dx = x - cx;
        const dy = y - cy;
        const d = Math.hypot(dx, dy) || 1;
        const isPrimary = same(wallet, primary);
        const runs = runsOf(wallet);
        // The labels sit where the room was measured, so they stay put when
        // the dots come.
        const { anchor, lx, ly, tagY } = beadLabel(
          x,
          y,
          a,
          n,
          dotRoom(wallet) ? RUNNER_PAD : 0
        );
        const tag = isPrimary && tags ? primaryWord : null;
        // The wallet that runs the validators: one dot per validator
        // beside its bead.
        return (
          <g key={wallet} data-wallet={wallet}>
            <line
              x1={(cx + (dx / d) * R).toFixed(1)}
              y1={(cy + (dy / d) * R).toFixed(1)}
              x2={x.toFixed(1)}
              y2={y.toFixed(1)}
              className="tw-stroke-iron-700"
              strokeWidth={1.5}
            />
            {runs
              ? satellites(x, y, a, validators, 19).map((dot, i) => (
                  <circle
                    key={i}
                    cx={dot.cx.toFixed(1)}
                    cy={dot.cy.toFixed(1)}
                    r={3.2}
                    className="tw-fill-primary-300"
                  />
                ))
              : null}
            <circle
              cx={x.toFixed(1)}
              cy={y.toFixed(1)}
              r={8}
              className={
                isPrimary
                  ? "tw-fill-iron-100 tw-stroke-iron-100"
                  : "tw-fill-black tw-stroke-iron-300"
              }
              strokeWidth={2}
            />
            <text
              x={lx.toFixed(1)}
              y={ly.toFixed(1)}
              textAnchor={anchor}
              className={
                runs
                  ? "tw-fill-iron-100 tw-font-mono"
                  : "tw-fill-iron-300 tw-font-mono"
              }
              fontSize={12}
            >
              {shortWallet(wallet)}
            </text>
            {tag ? (
              <text
                x={lx.toFixed(1)}
                y={tagY.toFixed(1)}
                textAnchor={anchor}
                className="tw-fill-iron-400"
                fontSize={12}
              >
                {tag}
              </text>
            ) : null}
          </g>
        );
      })}
      <circle
        cx={cx}
        cy={cy}
        r={R}
        className="tw-fill-iron-950 tw-stroke-iron-500"
        strokeWidth={1.5}
      />
      <text
        x={cx}
        y={cy + 8}
        textAnchor="middle"
        className="tw-fill-iron-50 tw-font-semibold"
        fontSize={28}
      >
        {formatInteger(locale, level)}
      </text>
      <text
        x={cx}
        y={cy + 26}
        textAnchor="middle"
        className="tw-fill-iron-400"
        fontSize={12}
      >
        {t(locale, "identityPage.ring.level")}
      </text>
    </svg>
  );
}

/**
 * The phone's form of the ring: the level, then one row of beads, the
 * primary filled and the validator mark on the wallet that stands for it.
 */
function IdentityRingRow({
  name,
  level,
  wallets,
  primary,
  standsFor,
  validators,
  className = "",
}: IdentityRingProps) {
  const locale = useBrowserLocale();
  const shown = wallets.slice(0, 8);
  const more = wallets.length - shown.length;
  const gap = 30;
  const hub = 22;
  const x0 = hub * 2 + 22;
  const W = x0 + Math.max(shown.length - 1, 0) * gap + 30 + (more > 0 ? 34 : 0);
  const H = hub * 2 + 6;
  const cy = H / 2;
  const caption = ringCaption(locale, level, wallets.length, validators);
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      width={W}
      height={H}
      role="img"
      aria-label={ringLabel(locale, name, caption, standsFor, validators)}
      className={`tw-block tw-h-auto tw-max-w-full ${className}`}
      data-identity-ring="row"
    >
      {shown.length ? (
        <line
          x1={hub * 2 + 3}
          y1={cy}
          x2={x0 + (shown.length - 1) * gap}
          y2={cy}
          className="tw-stroke-iron-700"
          strokeWidth={1.5}
        />
      ) : null}
      <circle
        cx={hub + 3}
        cy={cy}
        r={hub}
        className="tw-fill-iron-950 tw-stroke-iron-500"
        strokeWidth={1.5}
      />
      <text
        x={hub + 3}
        y={cy + 5}
        textAnchor="middle"
        className="tw-fill-iron-50 tw-font-semibold"
        fontSize={15}
      >
        {formatInteger(locale, level)}
      </text>
      {shown.map((wallet, i) => {
        const x = x0 + i * gap;
        const isPrimary = same(wallet, primary);
        const runs = validators > 0 && same(wallet, standsFor);
        return (
          <g key={wallet} data-wallet={wallet}>
            {runs
              ? satellites(x, cy, -Math.PI / 2, validators, 15).map(
                  (dot, j) => (
                    <circle
                      key={j}
                      cx={dot.cx.toFixed(1)}
                      cy={dot.cy.toFixed(1)}
                      r={2.6}
                      className="tw-fill-primary-300"
                    />
                  )
                )
              : null}
            <circle
              cx={x}
              cy={cy}
              r={7}
              className={
                isPrimary
                  ? "tw-fill-iron-100 tw-stroke-iron-100"
                  : "tw-fill-black tw-stroke-iron-300"
              }
              strokeWidth={2}
            />
          </g>
        );
      })}
      {more > 0 ? (
        <text
          x={x0 + (shown.length - 1) * gap + 20}
          y={cy + 4}
          className="tw-fill-iron-400"
          fontSize={12}
        >
          +{more}
        </text>
      ) : null}
    </svg>
  );
}

/** The ring and its caption: wide from `lg`, the row of beads below it. */
export default function IdentityRing(props: IdentityRingProps) {
  const locale = useBrowserLocale();
  const caption = ringCaption(
    locale,
    props.level,
    props.wallets.length,
    props.validators
  );
  // Where the site asks the chain, the caption with the validator count's
  // words, unseen in the same cell, holds the caption's room: its width
  // and lines stay the same when the count comes, so the column and the
  // rows under it keep their place.
  const room = props.roomForValidators
    ? ringCaption(
        locale,
        props.level,
        props.wallets.length,
        Math.max(props.validators, ROOM_FOR_VALIDATORS)
      )
    : null;
  // On a phone the caption sits beside the row of beads while it keeps at
  // least 7rem there; a longer row takes the line, shrinking to fit it, and
  // the caption goes under it. The caption's room doesn't change that.
  // The header can be much narrower than the screen, beside the site's side
  // rail. min-w-min keeps the caption at least as wide as its longest piece
  // that can't break, such as "4 validators", so where that wouldn't fit
  // beside the row, the caption goes under it. While that floor holds,
  // break-words never acts: the caption's box is never narrower than a
  // word. A figure narrower than the floor would leave the caption sticking
  // out of it; no width today comes near. overflow-wrap: anywhere isn't
  // used, because it would lower the floor to one letter.
  return (
    <figure
      className="tw-m-0 tw-flex tw-min-w-0 tw-flex-wrap tw-items-center tw-gap-3 lg:tw-block"
      data-identity-ring-figure=""
    >
      <div className="tw-hidden lg:tw-block">
        <IdentityRingFigure {...props} />
      </div>
      <div className="tw-min-w-0 tw-max-w-full lg:tw-hidden">
        <IdentityRingRow {...props} />
      </div>
      <figcaption className="tw-grid tw-min-w-min tw-grow tw-basis-28 tw-break-words tw-text-[13px] tw-leading-5 tw-text-iron-300 lg:tw-mt-1 lg:tw-text-center">
        <span className="tw-col-start-1 tw-row-start-1 tw-min-w-0">
          {caption}
        </span>
        {room ? (
          // Drawn from its data attribute, so the room's count isn't the
          // page's text: nothing that reads the page as text sees it. The
          // site's global styles place every ::before absolutely; this one
          // stays in the line, so its words take their room.
          <span
            aria-hidden="true"
            className="tw-invisible tw-col-start-1 tw-row-start-1 tw-min-w-0 [&::before]:tw-static [&::before]:[content:attr(data-ring-caption-room)]"
            data-ring-caption-room={room}
          />
        ) : null}
      </figcaption>
    </figure>
  );
}
