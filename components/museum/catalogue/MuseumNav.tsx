"use client";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import Link from "next/link";
import { usePathname } from "next/navigation";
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
    prefixes: [museumRoutes.about, museumRoutes.faq],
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

/**
 * Collection · Artists · Acquisitions · Decisions · Essays · About, and
 * Search below lg. The items wrap onto a second row where one row cannot hold
 * them (a phone), so every label shows whole and none is out of view.
 */
export function MuseumNav({
  className = "",
}: Readonly<{ className?: string }> = {}) {
  const locale = useBrowserLocale();

  const pathname = usePathname();
  const active = activeNavItem(pathname);

  return (
    <nav
      aria-label={t(locale, "museum.catalogue.shell.nav.label")}
      className={`tw-min-w-0 ${className}`}
    >
      <ul className="tw-m-0 tw-flex tw-list-none tw-flex-wrap tw-gap-x-5 tw-gap-y-0 tw-p-0">
        {MUSEUM_NAV_ITEMS.map((item) => {
          const isActive = active?.href === item.href;
          let current: "page" | "true" | undefined;
          if (active !== null && isActive) {
            current = active.exact ? "page" : "true";
          }
          return (
            <li
              key={item.href}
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
                {t(locale, item.key)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
