"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import type { MessageKey } from "@/i18n/messages/en-US.complete";
import "@/i18n/namespaces/museum-catalogue";
import { museumRoutes } from "@/lib/museum/catalogue/routes";
import { FOCUS_RING } from "./styles";

interface NavItem {
  readonly key: MessageKey;
  readonly href: string;
  /** Kind pages that belong under this item. */
  readonly prefixes: readonly string[];
  /** Shown only below lg, where the header has no search box. */
  readonly narrowOnly?: boolean;
}

const MUSEUM_NAV_ITEMS: readonly NavItem[] = [
  {
    key: "museum.catalogue.shell.nav.collection",
    href: museumRoutes.collection,
    prefixes: [
      museumRoutes.collection,
      `${museumRoutes.home}/works`,
      `${museumRoutes.home}/series`,
    ],
  },
  {
    key: "museum.catalogue.shell.nav.artists",
    href: museumRoutes.artists,
    prefixes: [museumRoutes.artists, `${museumRoutes.home}/organizations`],
  },
  {
    key: "museum.catalogue.shell.nav.acquisitions",
    href: museumRoutes.acquisitions,
    prefixes: [museumRoutes.acquisitions],
  },
  {
    key: "museum.catalogue.shell.nav.decisions",
    href: museumRoutes.decisions,
    prefixes: [museumRoutes.decisions, `${museumRoutes.home}/policies`],
  },
  {
    key: "museum.catalogue.shell.nav.essays",
    href: museumRoutes.essays,
    prefixes: [museumRoutes.essays],
  },
  {
    key: "museum.catalogue.shell.nav.about",
    href: museumRoutes.about,
    prefixes: [museumRoutes.about],
  },
  {
    key: "museum.catalogue.shell.nav.search",
    href: museumRoutes.search,
    prefixes: [museumRoutes.search],
    narrowOnly: true,
  },
];

function under(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

/**
 * The navigation item a path belongs to. An index page is that item's own
 * page; a kind page under it (a work under Collection) is in its section.
 */
function activeNavItem(
  pathname: string
): { readonly href: string; readonly exact: boolean } | null {
  const item = MUSEUM_NAV_ITEMS.find(({ prefixes }) =>
    prefixes.some((prefix) => under(pathname, prefix))
  );
  if (item === undefined) return null;
  return { href: item.href, exact: pathname === item.href };
}

/** Which ends of the row have items scrolled out of view. */
interface Hidden {
  readonly start: boolean;
  readonly end: boolean;
}

const FADE = "2.5rem";

/** A fade over each end of the row that has items beyond it: the cue that the row scrolls. */
function fadeStyle({ start, end }: Hidden): CSSProperties | undefined {
  if (!start && !end) return undefined;
  const from = start ? `transparent, #000 ${FADE}` : "#000";
  const to = end ? `#000 calc(100% - ${FADE}), transparent` : "#000";
  const mask = `linear-gradient(to right, ${from}, ${to})`;
  return { maskImage: mask, WebkitMaskImage: mask };
}

/**
 * Collection · Artists · Acquisitions · Decisions · Essays · About, and
 * Search below lg. On narrow screens one row that scrolls sideways, faded at
 * an end that has more items beyond it, with the current section scrolled
 * into view; it wraps from lg up.
 */
export function MuseumNav({
  className = "",
}: Readonly<{ className?: string }> = {}) {
  const pathname = usePathname();
  const active = activeNavItem(pathname);
  const listRef = useRef<HTMLUListElement>(null);
  const activeRef = useRef<HTMLLIElement>(null);
  const [hidden, setHidden] = useState<Hidden>({ start: false, end: false });

  useEffect(() => {
    const list = listRef.current;
    if (list === null) return;
    const measure = () => {
      const overflow = list.scrollWidth - list.clientWidth;
      setHidden({
        start: overflow > 1 && list.scrollLeft > 1,
        end: overflow > 1 && list.scrollLeft < overflow - 1,
      });
    };
    // The current section in view, near the row's middle, without moving the page.
    const item = activeRef.current;
    if (item !== null && list.scrollWidth > list.clientWidth) {
      list.scrollLeft = Math.max(
        0,
        item.offsetLeft -
          list.offsetLeft -
          (list.clientWidth - item.offsetWidth) / 2
      );
    }
    measure();
    list.addEventListener("scroll", measure, { passive: true });
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(measure);
    observer?.observe(list);
    return () => {
      list.removeEventListener("scroll", measure);
      observer?.disconnect();
    };
  }, [pathname]);

  return (
    <nav
      aria-label={t(DEFAULT_LOCALE, "museum.catalogue.shell.nav.label")}
      className={`tw-min-w-0 ${className}`}
    >
      <ul
        ref={listRef}
        style={fadeStyle(hidden)}
        className="tw-m-0 -tw-mx-1 tw-flex tw-list-none tw-flex-nowrap tw-gap-x-5 tw-gap-y-0 tw-overflow-x-auto tw-overscroll-x-contain tw-p-0 tw-px-1 tw-py-0.5 [scrollbar-width:none] lg:tw-mx-0 lg:tw-flex-wrap lg:tw-overflow-visible lg:tw-p-0 [&::-webkit-scrollbar]:tw-hidden"
      >
        {MUSEUM_NAV_ITEMS.map((item) => {
          const isActive = active?.href === item.href;
          let current: "page" | "true" | undefined;
          if (active !== null && isActive) {
            current = active.exact ? "page" : "true";
          }
          return (
            <li
              key={item.href}
              ref={isActive ? activeRef : undefined}
              className={`tw-shrink-0 ${item.narrowOnly === true ? "lg:tw-hidden" : ""}`}
            >
              <Link
                href={item.href}
                prefetch={false}
                aria-current={current}
                className={`tw-inline-flex tw-min-h-11 tw-items-center tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-text-sm tw-no-underline tw-transition-colors tw-duration-150 motion-reduce:tw-transition-none ${FOCUS_RING} ${
                  isActive
                    ? "tw-border-iron-100 tw-text-white"
                    : "tw-border-transparent tw-text-iron-300 hover:tw-text-white"
                }`}
              >
                {t(DEFAULT_LOCALE, item.key)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
