import type { ReactNode } from "react";
import { H2, LINK } from "./ui";

/** A titled section of a provenance page, labelled by its heading. */
export function Section({
  id,
  heading,
  children,
}: Readonly<{ id: string; heading: string; children: ReactNode }>) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-heading`}
      className="tw-flex tw-scroll-mt-24 tw-flex-col tw-gap-4"
    >
      <h2 id={`${id}-heading`} className={H2}>
        {heading}
      </h2>
      {children}
    </section>
  );
}

/** A link to another site, opened in a new tab without a referrer. */
export function ExternalLink({
  href,
  children,
}: Readonly<{ href: string; children: string }>) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={LINK}>
      {children}
    </a>
  );
}

export const LINK_ROW =
  "tw-m-0 tw-flex tw-flex-wrap tw-gap-x-6 tw-gap-y-2 tw-text-sm";
