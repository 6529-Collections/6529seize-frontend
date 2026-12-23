"use client";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { FOCUS_RING, QUIET_BUTTON } from "@/components/museum/catalogue/styles";
import { formatInteger } from "@/i18n/format";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/museum-squiggle";
import { squiggleRoutes } from "@/lib/museum/squiggle/exhibition";
import { MUSEUM_TOKEN } from "@/lib/museum/squiggle/tokenSet";
import type { SquiggleRow } from "./explorerModel";
import { SquiggleImage } from "./SquiggleImage";

/** Cards on the first page, and how many each "Show more" adds. */
export const GRID_PAGE = 120;

const GRID =
  "tw-m-0 tw-grid tw-list-none tw-gap-x-4 tw-gap-y-6 tw-p-0 tw-min-w-0";

/**
 * The columns, worked out by CSS alone: as many cards at least 10.5 rem wide
 * as fit, and never fewer than two. The loading placeholders use the same.
 */
const COLUMNS = {
  gridTemplateColumns:
    "repeat(auto-fill, minmax(min(10.5rem, calc((100% - 1rem) / 2)), 1fr))",
} as const;

function SquiggleCard({ row }: Readonly<{ row: SquiggleRow }>) {
  const locale = useBrowserLocale();

  const held = row.id === MUSEUM_TOKEN;
  return (
    <Link
      href={squiggleRoutes.token(row.id)}
      prefetch={false}
      className={`tw-group tw-block tw-min-w-0 tw-no-underline ${FOCUS_RING}`}
    >
      <div
        className={`tw-overflow-hidden tw-rounded-md tw-ring-1 ${
          held ? "tw-ring-2 tw-ring-primary-300" : "tw-ring-iron-800"
        } group-hover:tw-ring-iron-400`}
      >
        <SquiggleImage
          hash={row.hash}
          lazy
          label={t(locale, "museum.squiggle.explorer.cardLabel", {
            number: row.id,
            type: row.traits.type,
          })}
        />
      </div>
      <span className="tw-mt-2 tw-flex tw-min-h-5 tw-min-w-0 tw-flex-wrap tw-items-baseline tw-justify-between tw-gap-x-2 tw-text-sm">
        <span className="tw-font-medium tw-tabular-nums tw-text-iron-100 group-hover:tw-text-white">
          {`#${row.id}`}
        </span>
        <span className="tw-min-w-0 tw-text-xs tw-text-iron-500">
          {held
            ? t(locale, "museum.squiggle.explorer.inCollection")
            : row.traits.type}
        </span>
      </span>
    </Link>
  );
}

/** Placeholder cards while the index loads, in the grid's own columns and rows. */
export function SquiggleGridSkeleton() {
  return (
    <div aria-busy="true" className={GRID} style={COLUMNS}>
      {Array.from({ length: 20 }, (_, key) => (
        <div key={key} className="tw-min-w-0">
          <div className="tw-aspect-[3/2] tw-rounded-md tw-bg-iron-900" />
          <div className="tw-mt-2 tw-h-5 tw-w-12 tw-rounded tw-bg-iron-900" />
        </div>
      ))}
    </div>
  );
}

/**
 * The first `limit` of `rows` in a CSS grid, and a button that shows the
 * next page. Pictures draw only as they near the screen. After "Show more",
 * focus moves to the first new card.
 */
export function SquiggleGrid({
  rows,
  limit,
  onMore,
}: Readonly<{
  rows: readonly SquiggleRow[];
  limit: number;
  onMore: () => void;
}>) {
  const locale = useBrowserLocale();

  const list = useRef<HTMLUListElement>(null);
  /** The first new card's place, between a "Show more" and its render. */
  const focusAt = useRef<number | null>(null);
  useEffect(() => {
    const at = focusAt.current;
    if (at === null) return;
    focusAt.current = null;
    list.current?.children.item(at)?.querySelector("a")?.focus();
  }, [limit]);
  const visible = rows.slice(0, limit);
  const remaining = rows.length - visible.length;
  return (
    <>
      <ul ref={list} className={GRID} style={COLUMNS}>
        {visible.map((row) => (
          <li key={row.id} className="tw-min-w-0">
            <SquiggleCard row={row} />
          </li>
        ))}
      </ul>
      {remaining > 0 ? (
        <div className="tw-mt-10 tw-flex tw-justify-center">
          <button
            type="button"
            onClick={() => {
              focusAt.current = visible.length;
              onMore();
            }}
            className={QUIET_BUTTON}
          >
            {t(locale, "museum.squiggle.explorer.more", {
              count: formatInteger(locale, Math.min(GRID_PAGE, remaining)),
            })}
          </button>
        </div>
      ) : null}
    </>
  );
}
