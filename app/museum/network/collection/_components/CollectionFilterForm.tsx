"use client";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { formatInteger } from "@/i18n/format";
import { collectionCountText } from "../_lib/collectionFilters";
import "@/i18n/namespaces/museum-catalogue";
import { AdjustmentsHorizontalIcon } from "@heroicons/react/24/outline";
import { useRouter } from "next/navigation";
import { useEffect, useRef, type FormEvent, type ReactNode } from "react";
import { FOCUS_RING } from "@/components/museum/catalogue/styles";

/** From this width the filters stay open; below it they fold into "Filter". */
const OPEN_FROM = "(min-width: 640px)";

/**
 * The Collection's filter form. Without JavaScript it is a plain GET form;
 * with it, the chosen filters load without a full page reload and empty
 * fields stay out of the address. On a phone the fields fold into a closed
 * "Filter" disclosure (with the number of filters chosen), so the works
 * start on the first screen; from 640 px they are always shown.
 */
export function CollectionFilterForm({
  action,
  label,
  summary,
  className,
  children,
}: Readonly<{
  action: string;
  label?: string;
  /** "Filter", or "Filter (2)" when filters are chosen. */
  summary: ReactNode;
  className: string;
  children: ReactNode;
}>) {
  const locale = useBrowserLocale();
  const router = useRouter();
  const disclosure = useRef<HTMLDetailsElement>(null);

  // Browsers without `::details-content` styling still open the fields on
  // wide screens; a phone keeps them folded until the visitor opens them.
  useEffect(() => {
    const element = disclosure.current;
    if (element === null || typeof window.matchMedia !== "function") {
      return undefined;
    }
    const wide = window.matchMedia(OPEN_FROM);
    const sync = () => {
      if (wide.matches) element.open = true;
    };
    sync();
    wide.addEventListener("change", sync);
    return () => wide.removeEventListener("change", sync);
  }, []);

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const query = new URLSearchParams();
    for (const [key, value] of new FormData(event.currentTarget)) {
      if (typeof value === "string" && value !== "") query.append(key, value);
    }
    const search = query.toString();
    router.push(search === "" ? action : `${action}?${search}`, {
      scroll: false,
    });
  };
  return (
    <form
      method="get"
      action={action}
      aria-label={
        label ?? t(locale, "museum.catalogue.collection.filters.label")
      }
      onSubmit={onSubmit}
      className={className}
    >
      <details
        ref={disclosure}
        className="sm:[&::details-content]:[content-visibility:visible]"
      >
        <summary
          className={`tw-inline-flex tw-min-h-11 tw-cursor-pointer tw-list-none tw-items-center tw-gap-2 tw-rounded-md tw-border tw-border-solid tw-border-iron-700 tw-px-3 tw-text-sm tw-font-medium tw-text-iron-100 hover:tw-border-iron-400 sm:tw-hidden [&::-webkit-details-marker]:tw-hidden ${FOCUS_RING}`}
        >
          <AdjustmentsHorizontalIcon aria-hidden="true" className="tw-size-4" />
          {summary}
        </summary>
        <div className="tw-mt-5 sm:tw-mt-0">{children}</div>
      </details>
    </form>
  );
}

export function CollectionCount({
  shown,
  total,
  filtered,
}: Readonly<{ shown: number; total: number; filtered: boolean }>) {
  const locale = useBrowserLocale();
  return collectionCountText(
    shown,
    total,
    filtered,
    (value) => formatInteger(locale, value),
    locale
  );
}
