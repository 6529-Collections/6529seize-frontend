"use client";
import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { MessageLocale } from "@/i18n/locales";
import type {
  CatalogueLink,
  CataloguePlatformProject,
} from "@/lib/museum/catalogue/types";
import {
  platformProjectParts,
  editionText,
  rightsText,
  tokenText,
} from "../_lib/workFacts";
import "@/i18n/namespaces/museum-catalogue";
export function Edition({
  edition,
}: Readonly<{ edition: Parameters<typeof editionText>[0] }>) {
  return editionText(edition, useBrowserLocale());
}
export function Rights({
  rights,
}: Readonly<{ rights: Parameters<typeof rightsText>[0] }>) {
  return rightsText(rights, useBrowserLocale());
}
export function Token({ caip19 }: Readonly<{ caip19: string }>) {
  return tokenText(caip19, useBrowserLocale());
}
/**
 * A platform project in words, its contract's address short on screen and
 * in full on hover and for screen readers.
 */
export function ProjectWords({
  project,
}: Readonly<{ project: CataloguePlatformProject }>) {
  const parts = platformProjectParts<ReactNode>(
    project,
    (short, full) => (
      <>
        <span aria-hidden="true" title={full}>
          {short}
        </span>
        <span className="tw-sr-only"> {full}</span>
      </>
    ),
    { wholeUnits: true, locale: useBrowserLocale() }
  );
  return parts.map((part, index) => <Fragment key={index}>{part}</Fragment>);
}

type ListPart =
  | { readonly kind: "link"; readonly link: CatalogueLink }
  | { readonly kind: "separator"; readonly value: string };

/** The list format's pieces, each name paired with its link, in order. */
function linkListParts(
  links: readonly CatalogueLink[],
  locale: MessageLocale
): ListPart[] {
  const parts = new Intl.ListFormat(locale, {
    style: "long",
    type: "conjunction",
  }).formatToParts(links.map((link) => link.label));
  const result: ListPart[] = [];
  let element = 0;
  for (const part of parts) {
    if (part.type === "element") {
      const link = links[element];
      element += 1;
      if (link !== undefined) result.push({ kind: "link", link });
    } else {
      result.push({ kind: "separator", value: part.value });
    }
  }
  return result;
}

/** Links as a list in words ("Casey Reas and Joshua Davis"), each name a link. */
export function LinkList({
  links,
  className,
}: Readonly<{ links: readonly CatalogueLink[]; className: string }>) {
  return (
    <>
      {linkListParts(links, useBrowserLocale()).map((part, index) =>
        part.kind === "separator" ? (
          // The separators are the list format's pieces, in order.
          <Fragment key={`separator-${index}`}>{part.value}</Fragment>
        ) : (
          <Link
            key={`${part.link.href}-${index}`}
            href={part.link.href}
            prefetch={false}
            className={className}
          >
            {part.link.label}
          </Link>
        )
      )}
    </>
  );
}
