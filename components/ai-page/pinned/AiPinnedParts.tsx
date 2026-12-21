import type { ReactNode } from "react";

import { formatNumber } from "@/i18n/format";
import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";

import { fill } from "./AiPinnedGate";
import type { AiPinnedRow, AiPinnedText } from "./AiPinnedView";

/** Small pieces of /ai/models/pinned's table and its details. */

export function Badge({
  tone,
  children,
}: {
  readonly tone: "amber" | "iron" | "rose" | "sky";
  readonly children: string;
}) {
  const tones = {
    amber: "tw-border-amber-400/30 tw-bg-amber-400/10 tw-text-amber-200",
    iron: "tw-border-white/15 tw-bg-white/[0.04] tw-text-iron-300",
    rose: "tw-border-rose-400/30 tw-bg-rose-400/10 tw-text-rose-200",
    sky: "tw-border-sky-400/30 tw-bg-sky-400/10 tw-text-sky-200",
  };
  return (
    <span
      className={`tw-inline-flex tw-max-w-full tw-items-center tw-rounded-lg tw-border tw-border-solid tw-px-2 tw-py-px tw-text-[11px] tw-font-medium tw-leading-4 ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

export function Badges({
  row,
  text,
}: {
  readonly row: AiPinnedRow;
  readonly text: AiPinnedText["badge"];
}) {
  if (
    !row.conditional &&
    !row.territories &&
    !row.notServed &&
    !row.macOnly &&
    !row.refusals
  ) {
    return null;
  }
  return (
    <span className="tw-mt-1 tw-flex tw-flex-wrap tw-gap-1 tw-pl-[1.375rem]">
      {row.notServed && <Badge tone="iron">{text.notServed}</Badge>}
      {row.macOnly && <Badge tone="sky">{text.macOnly}</Badge>}
      {row.conditional && <Badge tone="amber">{text.conditional}</Badge>}
      {row.territories && (
        <Badge tone="rose">
          {fill(text.territories, { territories: row.territories })}
        </Badge>
      )}
      {row.refusals && <Badge tone="rose">{text.refusals}</Badge>}
    </span>
  );
}

export function Fact({
  label,
  children,
}: {
  readonly label: string;
  readonly children: ReactNode;
}) {
  return (
    <div className="tw-min-w-0">
      <dt className="tw-text-[11px] tw-font-semibold tw-uppercase tw-tracking-wider tw-text-iron-500">
        {label}
      </dt>
      <dd className="tw-m-0 tw-mt-0.5 tw-min-w-0 tw-text-sm tw-leading-6 tw-text-iron-200">
        {children}
      </dd>
    </div>
  );
}

export const LINK =
  "tw-break-words tw-text-primary-300 tw-underline tw-decoration-primary-300/40 tw-underline-offset-2 hover:tw-text-primary-200";

const ONE_DECIMAL = { minimumFractionDigits: 1, maximumFractionDigits: 1 };

/** A file's size in the page's words. */
export function formatBytes(
  bytes: number,
  sizes: AiPinnedText["sizes"],
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  if (bytes >= 1_000_000_000) {
    return fill(sizes.gb, {
      size: formatNumber(locale, bytes / 1_000_000_000, ONE_DECIMAL),
    });
  }
  if (bytes >= 1_000_000) {
    return fill(sizes.mb, {
      size: formatNumber(locale, bytes / 1_000_000, ONE_DECIMAL),
    });
  }
  return fill(sizes.kb, {
    size: formatNumber(locale, Math.max(1, Math.round(bytes / 1000))),
  });
}
