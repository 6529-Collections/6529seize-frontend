import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";

const locale = DEFAULT_LOCALE;

/**
 * Links to a page's sections as chips: one row that scrolls sideways on
 * phones and tablets, wrapping only where there is room for it.
 */
export function SectionChips({
  links,
  id,
}: Readonly<{
  links: readonly { readonly href: string; readonly label: string }[];
  id?: string;
}>) {
  return (
    <nav
      id={id}
      aria-label={t(locale, "museum.onchain.jump.label")}
      className="tw-mb-10 tw-scroll-mt-24"
    >
      <ul className="tw-m-0 tw-flex tw-list-none tw-gap-2 tw-overflow-x-auto tw-p-0 tw-pb-2 lg:tw-flex-wrap lg:tw-overflow-visible lg:tw-pb-0">
        {links.map((link) => (
          <li key={link.href} className="tw-shrink-0">
            <a
              href={link.href}
              className="hover:tw-text-primary-200 tw-inline-flex tw-min-h-11 tw-items-center tw-whitespace-nowrap tw-rounded-full tw-border tw-border-solid tw-border-iron-700 tw-px-4 tw-text-sm tw-text-iron-100 tw-no-underline hover:tw-border-primary-400 focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 lg:tw-min-h-9"
            >
              {link.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** One link back to the section chips that stays in view while the page scrolls. */
export function SectionsControl({
  href,
  label,
}: Readonly<{ href: string; label: string }>) {
  return (
    <p className="tw-pointer-events-none tw-sticky tw-bottom-4 tw-z-10 tw-m-0 tw-mt-10 tw-flex tw-justify-end">
      <a
        href={href}
        className="hover:tw-text-primary-200 tw-pointer-events-auto tw-inline-flex tw-min-h-11 tw-items-center tw-gap-2 tw-rounded-full tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-950/95 tw-px-4 tw-text-sm tw-text-iron-100 tw-no-underline tw-shadow-lg tw-shadow-black/60 hover:tw-border-primary-400 focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
      >
        <span aria-hidden="true">↑</span>
        {label}
      </a>
    </p>
  );
}
