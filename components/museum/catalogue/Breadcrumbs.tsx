import Link from "next/link";
import { publicEnv } from "@/config/env";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/museum-catalogue";
import type { CatalogueLink } from "@/lib/museum/catalogue/types";
import { JsonLd } from "./JsonLd";
import { FOCUS_RING } from "./styles";

interface BreadcrumbsProps {
  /** From the Museum's home to the page itself; the last item is the page. */
  readonly items: readonly CatalogueLink[];
}

/** An address on the site as an absolute URL on the app's own origin. */
export function absoluteSiteUrl(path: string): string {
  try {
    return new URL(path, publicEnv.BASE_ENDPOINT).toString();
  } catch {
    return path;
  }
}

/** schema.org BreadcrumbList for a trail. */
function breadcrumbListJsonLd(
  items: readonly CatalogueLink[]
): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.label,
      item: absoluteSiteUrl(item.href),
    })),
  };
}

/**
 * The trail that names the kind, with its BreadcrumbList structured data.
 * The last item is the page itself and is not a link.
 */
export function Breadcrumbs({ items }: BreadcrumbsProps) {
  const visible = items.filter((item) => item.label.trim() !== "");
  if (visible.length === 0) return null;
  return (
    <nav
      aria-label={t(DEFAULT_LOCALE, "museum.catalogue.shell.breadcrumbs.label")}
      className="tw-mb-6 tw-min-w-0"
    >
      <ol className="tw-m-0 tw-flex tw-min-w-0 tw-list-none tw-flex-wrap tw-items-center tw-gap-x-2 tw-p-0 tw-text-sm tw-leading-6">
        {visible.map((item, index) => {
          const current = index === visible.length - 1;
          return (
            <li
              key={`${item.href}-${index}`}
              className="tw-flex tw-min-w-0 tw-items-center tw-gap-x-2"
            >
              {index > 0 ? (
                <span aria-hidden="true" className="tw-text-iron-600">
                  /
                </span>
              ) : null}
              {current ? (
                <span
                  aria-current="page"
                  className="tw-min-w-0 tw-break-words tw-text-iron-300"
                >
                  {item.label}
                </span>
              ) : (
                <Link
                  href={item.href}
                  prefetch={false}
                  className={`tw-inline-flex tw-min-h-6 tw-min-w-0 tw-items-center tw-break-words tw-py-2.5 tw-text-iron-400 tw-no-underline hover:tw-text-white hover:tw-underline hover:tw-underline-offset-4 ${FOCUS_RING}`}
                >
                  {item.label}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
      <JsonLd data={breadcrumbListJsonLd(visible)} />
    </nav>
  );
}
