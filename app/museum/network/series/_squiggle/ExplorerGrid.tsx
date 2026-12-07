"use client";

import { useWindowVirtualizer } from "@tanstack/react-virtual";
import Link from "next/link";
import { useLayoutEffect, useRef, useState } from "react";
import { FOCUS_RING } from "@/components/museum/catalogue/styles";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/museum-squiggle";
import { squiggleRoutes } from "@/lib/museum/squiggle/exhibition";
import { MUSEUM_TOKEN } from "@/lib/museum/squiggle/tokenSet";
import type { SquiggleRow } from "./explorerModel";
import { SquiggleImage } from "./SquiggleImage";

const locale = DEFAULT_LOCALE;
const GAP = 16;
const MIN_CARD = 168;
const CAPTION = 44;

function SquiggleCard({ row }: Readonly<{ row: SquiggleRow }>) {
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
          label={t(locale, "museum.squiggle.explorer.cardLabel", {
            number: row.id,
            type: row.traits.type,
          })}
        />
      </div>
      <span className="tw-mt-2 tw-flex tw-min-w-0 tw-items-baseline tw-justify-between tw-gap-2 tw-text-sm">
        <span className="tw-font-medium tw-tabular-nums tw-text-iron-100 group-hover:tw-text-white">
          {`#${row.id}`}
        </span>
        <span className="tw-truncate tw-text-xs tw-text-iron-500">
          {held
            ? t(locale, "museum.squiggle.explorer.inCollection")
            : row.traits.type}
        </span>
      </span>
    </Link>
  );
}

export function SquiggleGrid({
  rows,
}: Readonly<{ rows: readonly SquiggleRow[] }>) {
  const listRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [offset, setOffset] = useState(0);
  useLayoutEffect(() => {
    const element = listRef.current;
    if (element === null) return undefined;
    const measure = () => {
      setWidth(element.clientWidth);
      setOffset(element.getBoundingClientRect().top + window.scrollY);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const columns = Math.max(2, Math.floor((width + GAP) / (MIN_CARD + GAP)));
  const cardWidth = width > 0 ? (width - GAP * (columns - 1)) / columns : 0;
  const rowHeight = (cardWidth * 2) / 3 + CAPTION + GAP;
  const lines = Math.ceil(rows.length / columns);
  const virtualizer = useWindowVirtualizer({
    count: width > 0 ? lines : 0,
    estimateSize: () => rowHeight,
    overscan: 3,
    scrollMargin: offset,
  });
  // A new row height drops the virtualizer's sizes before the rows paint.
  useLayoutEffect(() => {
    virtualizer.measure();
  }, [rowHeight, virtualizer]);
  return (
    <div ref={listRef} className="tw-min-w-0">
      <ul
        className="tw-relative tw-m-0 tw-list-none tw-p-0"
        style={{ height: virtualizer.getTotalSize() }}
      >
        {virtualizer.getVirtualItems().map((line) => (
          <li
            key={line.key}
            className="tw-absolute tw-left-0 tw-top-0 tw-grid tw-w-full"
            style={{
              transform: `translateY(${line.start - virtualizer.options.scrollMargin}px)`,
              gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
              columnGap: GAP,
            }}
          >
            {rows
              .slice(line.index * columns, line.index * columns + columns)
              .map((row) => (
                <SquiggleCard key={row.id} row={row} />
              ))}
          </li>
        ))}
      </ul>
    </div>
  );
}
