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
      {/* On phones and tablets the row scrolls; a fade at its end says so. */}
      <div className="tw-relative">
        <ul className="tw-m-0 tw-flex tw-list-none tw-gap-2 tw-overflow-x-auto tw-p-0 tw-pb-2 tw-pr-8 lg:tw-flex-wrap lg:tw-overflow-visible lg:tw-pb-0 lg:tw-pr-0">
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
        <div
          aria-hidden="true"
          className="tw-pointer-events-none tw-absolute tw-inset-y-0 tw-right-0 tw-w-10 tw-bg-gradient-to-l tw-from-black tw-to-transparent lg:tw-hidden"
        />
      </div>
    </nav>
  );
}
