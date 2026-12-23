import { MuseumLabel } from "@/components/museum/catalogue/MuseumLanguage";
import Link from "next/link";
import { publicEnv } from "@/config/env";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/museum-catalogue";
import type { MessageKey } from "@/i18n/messages";
import { museumText } from "./museumText";
import type { CatalogueLink } from "@/lib/museum/catalogue/types";
import { JsonLd } from "./JsonLd";
import { FOCUS_RING } from "./styles";

export type Breadcrumb =
  | (CatalogueLink & { readonly display?: React.ReactNode })
  | Readonly<{ labelKey: MessageKey; href: string }>;
interface BreadcrumbsProps {
  /** From the Museum's home to the page itself; the last item is the page. */
  readonly items: readonly Breadcrumb[];
}

/** A no-break space keeps "/" on the line of the item before it. */
const SEPARATOR = `${String.fromCodePoint(0xa0)}/ `;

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
  items: readonly Breadcrumb[]
): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: "labelKey" in item ? t(DEFAULT_LOCALE, item.labelKey) : item.label,
      item: absoluteSiteUrl(item.href),
    })),
  };
}

/**
 * The trail that names the kind, with its BreadcrumbList structured data.
 * The last item is the page itself and is not a link.
 */
export function Breadcrumbs({ items }: BreadcrumbsProps) {
  const visible = items.filter(
    (item) => "labelKey" in item || item.label.trim() !== ""
  );
  if (visible.length === 0) return null;
  return (
    <MuseumLabel
      as="nav"
      labelKey="museum.catalogue.shell.breadcrumbs.label"
      className="tw-mb-6 tw-min-w-0"
    >
      {/*
        Inline text, not flex: a long trail wraps between words, and each
        separator stays at the end of the item before it (a no-break space
        joins them), so no wrapped line starts with "/".
      */}
      <ol className="tw-m-0 tw-min-w-0 tw-list-none tw-p-0 tw-text-sm tw-leading-7">
        {visible.map((item, index) => {
          const label =
            "labelKey" in item
              ? museumText(item.labelKey)
              : (item.display ?? item.label);
          const current = index === visible.length - 1;
          return (
            <li
              key={`${item.href}-${index}`}
              className="tw-inline tw-break-words"
            >
              {current ? (
                <span aria-current="page" className="tw-text-iron-300">
                  {label}
                </span>
              ) : (
                <>
                  <Link
                    href={item.href}
                    prefetch={false}
                    className={`tw-py-2.5 tw-text-iron-400 tw-no-underline hover:tw-text-white hover:tw-underline hover:tw-underline-offset-4 ${FOCUS_RING}`}
                  >
                    {label}
                  </Link>
                  <span aria-hidden="true" className="tw-text-iron-600">
                    {SEPARATOR}
                  </span>
                </>
              )}
            </li>
          );
        })}
      </ol>
      <JsonLd data={breadcrumbListJsonLd(visible)} />
    </MuseumLabel>
  );
}
