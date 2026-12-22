"use client";

import Link from "next/link";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/provenance-site";

type ProvenanceSection = "overview" | "explore" | "deploy";

const ITEMS: readonly {
  readonly id: ProvenanceSection;
  readonly href: string;
  readonly label: MessageKey;
}[] = [
  {
    id: "overview",
    href: "/provenance",
    label: "provenance.site.nav.overview",
  },
  {
    id: "explore",
    href: "/provenance/explore",
    label: "provenance.site.nav.explore",
  },
  {
    id: "deploy",
    href: "/provenance/deploy",
    label: "provenance.site.nav.deploy",
  },
];

const ITEM =
  "tw-inline-flex tw-min-h-10 tw-items-center tw-rounded-lg tw-px-3 tw-text-sm tw-font-medium tw-no-underline focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400";

/** The section's links, with the current page marked for assistive technology. */
export default function ProvenanceNav({
  current,
}: Readonly<{ current: ProvenanceSection }>) {
  const locale = useBrowserLocale();
  return (
    <nav
      aria-label={t(locale, "provenance.site.nav.label")}
      className="tw-border-0 tw-border-b tw-border-solid tw-border-white/10 tw-pb-3"
    >
      <ul className="tw-m-0 tw-flex tw-list-none tw-flex-wrap tw-gap-1 tw-p-0">
        {ITEMS.map((item) => {
          const active = item.id === current;
          return (
            <li key={item.id}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`${ITEM} ${
                  active
                    ? "tw-bg-iron-800 tw-text-iron-50"
                    : "tw-text-iron-300 hover:tw-bg-iron-900 hover:tw-text-iron-50"
                }`}
              >
                {t(locale, item.label)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
