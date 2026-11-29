import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { RecordProof } from "@/components/museum/catalogue/RecordProof";
import { TEXT_LINK } from "@/components/museum/catalogue/styles";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t, tRich, type MessageKey } from "@/i18n/messages";
import type {
  CatalogueSource,
  RecordProof as Proof,
} from "@/lib/museum/catalogue/types";

const locale = DEFAULT_LOCALE;

/**
 * A reading page's content. The Museum layout already gives every page its
 * column and vertical rhythm, so this adds no gutter of its own.
 */
export function ReadingPage({ children }: Readonly<{ children: ReactNode }>) {
  return <div className="tw-min-w-0">{children}</div>;
}

/** Kind above the name, then whatever opens the page. */
export function ReadingHeader({
  eyebrow,
  title,
  children,
}: Readonly<{ eyebrow?: string | null; title: string; children?: ReactNode }>) {
  return (
    <header className="tw-mb-10 tw-max-w-3xl">
      {eyebrow === null || eyebrow === undefined ? null : (
        <p className="tw-m-0 tw-mb-3 tw-text-xs tw-font-semibold tw-uppercase tw-tracking-[0.16em] tw-text-primary-300">
          {eyebrow}
        </p>
      )}
      <h1 className="tw-m-0 tw-break-words tw-text-3xl tw-font-semibold tw-leading-tight tw-tracking-tight tw-text-iron-50 sm:tw-text-5xl">
        {title}
      </h1>
      {children}
    </header>
  );
}

export function ReadingSection({
  id,
  heading,
  children,
}: Readonly<{ id: string; heading: string; children: ReactNode }>) {
  return (
    <section aria-labelledby={id} className="tw-mt-12 tw-max-w-3xl">
      <h2
        id={id}
        className="tw-m-0 tw-scroll-mt-24 tw-text-2xl tw-font-semibold tw-tracking-tight tw-text-iron-50"
      >
        {heading}
      </h2>
      <div className="tw-mt-4">{children}</div>
    </section>
  );
}

/** Links as a plain list, one per line. */
export function LinkList({
  links,
  linkClassName,
}: Readonly<{
  links: readonly { label: string; href: string }[];
  linkClassName: string;
}>) {
  return (
    <ul className="tw-m-0 tw-list-none tw-space-y-2 tw-p-0">
      {links.map((link) => (
        <li key={link.href} className="tw-text-base tw-leading-7">
          <Link href={link.href} prefetch={false} className={linkClassName}>
            {link.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Every page ends with Record: the proof for the page's subject. */
export function RecordBlock({
  proof,
  source,
}: Readonly<{ proof: Proof; source: CatalogueSource }>) {
  return (
    <section
      aria-labelledby="record"
      className="tw-mt-16 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-pt-8"
    >
      <h2
        id="record"
        className="tw-m-0 tw-scroll-mt-24 tw-text-2xl tw-font-semibold tw-tracking-tight tw-text-iron-50"
      >
        {t(locale, "museum.catalogue.decisions.record")}
      </h2>
      <div className="tw-mt-4">
        <RecordProof proof={proof} source={source} intro />
      </div>
    </section>
  );
}

/** The registry could not be read: say so, offer a retry, show nothing else. */
export function ReadingUnavailable({
  title,
  retryHref,
}: Readonly<{ title: string; retryHref: string }>) {
  return (
    <ReadingPage>
      <section role="alert" className="tw-max-w-3xl">
        <h1 className="tw-m-0 tw-text-3xl tw-font-semibold tw-tracking-tight tw-text-iron-50 sm:tw-text-5xl">
          {title}
        </h1>
        <p className="tw-m-0 tw-mt-4 tw-text-base tw-leading-7 tw-text-iron-300">
          {t(locale, "museum.catalogue.decisions.unavailable.body")}
        </p>
        <p className="tw-m-0 tw-mt-4 tw-text-base">
          {/* A plain link: the page reads the registry again on the server. */}
          <a href={retryHref} className={TEXT_LINK}>
            {t(locale, "museum.catalogue.decisions.unavailable.retry")}
          </a>
        </p>
      </section>
    </ReadingPage>
  );
}

/**
 * A message whose placeholders hold elements (links, dates), rendered in
 * the message's own word order.
 */
export function RichMessage({
  messageKey,
  params,
}: Readonly<{
  messageKey: MessageKey;
  params: Readonly<Record<string, ReactNode>>;
}>) {
  const parts = tRich<ReactNode>(locale, messageKey, params);
  return (
    <>
      {parts.map((part, index) => (
        // The parts are the message's fixed order; they have no other identity.
        <Fragment key={index}>{part}</Fragment>
      ))}
    </>
  );
}
