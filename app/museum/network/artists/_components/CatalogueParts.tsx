import { museumDate } from "@/components/museum/catalogue/museumDate";
import Link from "next/link";
import type { ReactNode } from "react";
import { LIST_LINK } from "@/components/museum/catalogue/styles";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";

/**
 * Layout pieces shared by the Artists, Organization and Acquisitions pages,
 * in the visual language of the on-chain Museum pages.
 */

const locale = DEFAULT_LOCALE;

/** A recorded calendar day or instant as "4 March 2026", day first. */
export function formatRecordDate(value: string): string {
  return museumDate(value) ?? value;
}

export function PageHeader({
  title,
  lead,
  children,
}: Readonly<{ title: string; lead?: string | null; children?: ReactNode }>) {
  return (
    <header className="tw-mb-10 tw-max-w-4xl sm:tw-mb-12">
      <h1 className="tw-m-0 tw-break-words tw-text-3xl tw-font-semibold tw-leading-tight tw-tracking-tight tw-text-iron-50 sm:tw-text-5xl">
        {title}
      </h1>
      {lead === null || lead === undefined ? null : (
        <p className="tw-m-0 tw-mt-4 tw-text-lg tw-leading-7 tw-text-iron-300 sm:tw-text-xl sm:tw-leading-8">
          {lead}
        </p>
      )}
      {children}
    </header>
  );
}

/** A titled section; the title is a noun in sentence case. */
export function Section({
  id,
  title,
  children,
}: Readonly<{ id: string; title: string; children: ReactNode }>) {
  return (
    <section aria-labelledby={id} className="tw-mb-14 tw-min-w-0">
      <h2
        id={id}
        className="tw-m-0 tw-mb-6 tw-scroll-mt-24 tw-break-words tw-text-2xl tw-font-semibold tw-tracking-tight tw-text-iron-50"
      >
        {title}
      </h2>
      {children}
    </section>
  );
}

export interface Fact {
  readonly label: string;
  readonly value: ReactNode;
}

export function FactList({ facts }: Readonly<{ facts: readonly Fact[] }>) {
  if (facts.length === 0) return null;
  return (
    <dl className="tw-m-0 tw-grid tw-max-w-3xl tw-gap-x-6 tw-gap-y-3 sm:tw-grid-cols-[minmax(9rem,12rem)_minmax(0,1fr)]">
      {facts.map((fact) => (
        <div key={fact.label} className="tw-contents">
          <dt className="tw-text-sm tw-font-medium tw-text-iron-400">
            {fact.label}
          </dt>
          <dd className="tw-m-0 tw-min-w-0 tw-break-words tw-text-sm tw-leading-6 tw-text-iron-100">
            {fact.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Work cards, one to three across. */
export function WorkGrid({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <ul className="tw-m-0 tw-grid tw-list-none tw-grid-cols-1 tw-gap-x-6 tw-gap-y-10 tw-p-0 sm:tw-grid-cols-2 lg:tw-grid-cols-3">
      {children}
    </ul>
  );
}

/** A link to a Museum page, or to an outside page in the same tab. */
export function CatalogueAnchor({
  href,
  className,
  children,
}: Readonly<{ href: string; className: string; children: ReactNode }>) {
  if (href.startsWith("/") && !href.startsWith("//")) {
    return (
      <Link href={href} className={className}>
        {children}
      </Link>
    );
  }
  return (
    <a href={href} rel="noreferrer" className={className}>
      {children}
    </a>
  );
}

/** A plain list of links. */
export function LinkList({
  links,
}: Readonly<{ links: readonly { label: string; href: string }[] }>) {
  return (
    <ul className="tw-m-0 tw-list-none tw-space-y-2 tw-p-0 tw-text-base tw-leading-7">
      {links.map((link) => (
        <li key={`${link.href}:${link.label}`}>
          <CatalogueAnchor href={link.href} className={LIST_LINK}>
            {link.label}
          </CatalogueAnchor>
        </li>
      ))}
    </ul>
  );
}

/**
 * The page a visitor gets when the registry cannot be read: what happened,
 * that nothing changed, and a retry that reads the registry again.
 */
export function CatalogueUnavailable({
  retryHref,
}: Readonly<{ retryHref: string }>) {
  return (
    <section
      role="alert"
      className="tw-max-w-3xl tw-rounded-2xl tw-border tw-border-solid tw-border-yellow-400/30 tw-bg-yellow-400/10 tw-p-6"
    >
      <h1 className="tw-m-0 tw-text-2xl tw-font-semibold tw-text-iron-50">
        {t(locale, "museum.catalogue.artists.unavailable.heading")}
      </h1>
      <p className="tw-m-0 tw-mt-3 tw-text-base tw-leading-7 tw-text-iron-200">
        {t(locale, "museum.catalogue.artists.unavailable.body")}
      </p>
      <a
        href={retryHref}
        className="tw-mt-5 tw-inline-flex tw-min-h-11 tw-items-center tw-rounded-md tw-border tw-border-solid tw-border-iron-500 tw-px-4 tw-text-sm tw-font-medium tw-text-iron-50 tw-no-underline hover:tw-border-primary-400 focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
      >
        {t(locale, "museum.catalogue.artists.unavailable.retry")}
      </a>
    </section>
  );
}
