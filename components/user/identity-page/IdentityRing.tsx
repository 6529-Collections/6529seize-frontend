"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";

/**
 * The identity ring: the identity in the middle with its level, each wallet
 * a bead around it, the primary filled. The wallet that stands for the
 * identity on the 6529 chain, when it runs validators, carries the
 * validator mark and one small dot per validator. The same geometry as the
 * validator app's identity ring, drawn at the size it shows so its words
 * keep their size.
 */
interface IdentityRingProps {
  readonly name: string;
  readonly level: number;
  readonly wallets: readonly string[];
  readonly primary: string | null;
  /** The wallet that stands for the identity on the 6529 chain. */
  readonly standsFor: string | null;
  readonly validators: number;
  readonly className?: string | undefined;
}

const same = (a: string | null, b: string | null) =>
  !!a && !!b && a.toLowerCase() === b.toLowerCase();

export const shortWallet = (wallet: string) =>
  wallet.length > 12 ? `${wallet.slice(0, 6)}…${wallet.slice(-4)}` : wallet;

/** "Level 134 · 3 wallets · 2 validators"; no validators, no third part. */
export function ringCaption(
  locale: SupportedLocale,
  level: number,
  wallets: number,
  validators: number
): string {
  const parts = [
    t(locale, "identityPage.ring.captionLevel", {
      level: formatInteger(locale, level),
    }),
    t(
      locale,
      wallets === 1
        ? "identityPage.ring.wallets.one"
        : "identityPage.ring.wallets.other",
      { count: formatInteger(locale, wallets) }
    ),
  ];
  if (validators > 0) {
    parts.push(
      t(
        locale,
        validators === 1
          ? "identityPage.ring.validators.one"
          : "identityPage.ring.validators.other",
        { count: formatInteger(locale, validators) }
      )
    );
  }
  return parts.join(" · ");
}

/** The validator mark drawn in SVG: neutral disc, accent ring, three nodes. */
function RingValidatorMark({
  x,
  y,
  size,
  label,
}: {
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly label: string;
}) {
  const r = size / 2;
  const k = size / 12;
  return (
    <g
      data-validator-mark=""
      role="img"
      aria-label={label}
      transform={`translate(${(x - r).toFixed(1)} ${(y - r).toFixed(1)})`}
    >
      <title>{label}</title>
      <circle
        cx={r}
        cy={r}
        r={r}
        className="tw-fill-iron-950 tw-stroke-primary-400"
        strokeWidth={1.2}
      />
      <g
        transform={`translate(${(r - 6 * k * 0.7).toFixed(2)} ${(r - 6 * k * 0.7).toFixed(2)}) scale(${(k * 0.7).toFixed(3)})`}
      >
        <path
          d="M6 3 3 8.6h6L6 3Z"
          fill="none"
          className="tw-stroke-iron-200"
          strokeWidth={1.1}
          strokeLinejoin="round"
        />
        <circle cx={6} cy={3} r={1.7} className="tw-fill-iron-200" />
        <circle cx={3} cy={8.6} r={1.7} className="tw-fill-iron-200" />
        <circle cx={9} cy={8.6} r={1.7} className="tw-fill-iron-200" />
      </g>
    </g>
  );
}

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

/**
 * Where a bead's address and its tag go: over a bead above the hub (the
 * tag over the address), under one below it, otherwise beside it.
 */
function beadLabel(x: number, y: number, a: number, n: number) {
  const side = centredSide(a, n);
  if (side === -1) {
    return { anchor: "middle" as const, lx: x, ly: y - 16, tagY: y - 32 };
  }
  if (side === 1) {
    return { anchor: "middle" as const, lx: x, ly: y + 26, tagY: y + 42 };
  }
  const right = Math.cos(a) >= 0;
  return {
    anchor: right ? ("start" as const) : ("end" as const),
    lx: right ? x + 20 : x - 20,
    ly: y + 4,
    tagY: y + 20,
  };
}

/** The wide ring, for the header's right column. */
function IdentityRingFigure({
  name,
  level,
  wallets,
  primary,
  standsFor,
  validators,
  className = "",
}: IdentityRingProps) {
  const locale = useBrowserLocale();
  const n = wallets.length;
  const W = 440;
  const R = 50;
  const rx = ringRx(n);
  const ry = ringRy(n);
  const angles = wallets.map((_, i) => beadAngle(i, n));
  // A bead straight above or below the hub carries its labels over or
  // under it: two lines of room there, otherwise room for validator dots.
  const top = angles.some((a) => centredSide(a, n) === -1) ? 46 : 24;
  const bottom = angles.some((a) => centredSide(a, n) === 1) ? 46 : 24;
  const cy = n === 1 ? R + 8 : ry + top;
  const H = n === 1 ? 2 * R + 16 : cy + ry + bottom;
  const cx = W / 2;
  const tags = n <= 6;
  const caption = ringCaption(locale, level, n, validators);
  const markLabel = t(locale, "validatorMark.label");
  const primaryWord = t(locale, "identityPage.ring.primary");
  const beads = wallets.map((wallet, i) => {
    const a = angles[i] ?? 0;
    return { wallet, a, x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) };
  });
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      width={W}
      height={H}
      role="img"
      aria-label={t(locale, "identityPage.ring.label", { name, caption })}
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
        const runs = validators > 0 && same(wallet, standsFor);
        const { anchor, lx, ly, tagY } = beadLabel(x, y, a, n);
        const tag = isPrimary && tags ? primaryWord : null;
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
              ? satellites(x, y, a, validators, 17).map((dot, i) => (
                  <circle
                    key={i}
                    cx={dot.cx.toFixed(1)}
                    cy={dot.cy.toFixed(1)}
                    r={2.6}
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
            {runs ? (
              <RingValidatorMark
                x={x + 9}
                y={y + 9}
                size={14}
                label={markLabel}
              />
            ) : null}
            <text
              x={lx.toFixed(1)}
              y={ly.toFixed(1)}
              textAnchor={anchor}
              className="tw-fill-iron-300 tw-font-mono"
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
  const markLabel = t(locale, "validatorMark.label");
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      width={W}
      height={H}
      role="img"
      aria-label={t(locale, "identityPage.ring.label", { name, caption })}
      className={`tw-block tw-flex-none ${className}`}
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
              ? satellites(x, cy, -Math.PI / 2, validators, 13).map(
                  (dot, j) => (
                    <circle
                      key={j}
                      cx={dot.cx.toFixed(1)}
                      cy={dot.cy.toFixed(1)}
                      r={2.2}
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
            {runs ? (
              <RingValidatorMark
                x={x + 8}
                y={cy + 8}
                size={12}
                label={markLabel}
              />
            ) : null}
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
  return (
    <figure
      className="tw-m-0 tw-flex tw-min-w-0 tw-items-center tw-gap-3 lg:tw-block"
      data-identity-ring-figure=""
    >
      <div className="tw-hidden lg:tw-block">
        <IdentityRingFigure {...props} />
      </div>
      <div className="lg:tw-hidden">
        <IdentityRingRow {...props} />
      </div>
      <figcaption className="tw-min-w-0 tw-text-[13px] tw-leading-5 tw-text-iron-300 lg:tw-mt-1 lg:tw-text-center">
        {caption}
      </figcaption>
    </figure>
  );
}
