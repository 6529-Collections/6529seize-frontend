"use client";

import Link from "next/link";
import { RouteLanguageContext } from "@/components/i18n/RouteLanguageContext";
import { Fragment, type ComponentPropsWithoutRef, type ReactNode } from "react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import {
  formatInteger,
  formatList,
  formatNumber,
  formatTime,
} from "@/i18n/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { museumDate } from "./museumDate";
import { decisionKindParts, decisionTitle } from "./decisionName";
import { getMessageLocale, t, tRich, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/museum";
import "@/i18n/namespaces/museum-catalogue";
import "@/i18n/namespaces/museum-squiggle";
import "@/i18n/namespaces/museum-onchain";

// The verified catalogue and the route tree stay on the server. Only the
// message key and its public display values need to cross this boundary.
export function MuseumLanguage({
  children,
  className,
}: Readonly<{ children: ReactNode; className: string }>) {
  const locale = useBrowserLocale();
  return (
    <RouteLanguageContext value={locale}>
      <div lang={locale} className={className}>
        {children}
      </div>
    </RouteLanguageContext>
  );
}

export function MuseumMessage({
  messageKey,
  values,
  subjectEndsWithStop,
}: Readonly<{
  messageKey: MessageKey;
  subjectEndsWithStop?: boolean;
  values?: Readonly<Record<string, ReactNode>> | undefined;
}>) {
  const locale = useBrowserLocale();
  const language = getMessageLocale(locale, messageKey);
  const parts =
    values === undefined
      ? [t(locale, messageKey)]
      : tRich<ReactNode>(locale, messageKey, values);
  const content = parts.map((part, index) => (
    <Fragment key={index}>
      {subjectEndsWithStop &&
      index === parts.length - 1 &&
      typeof part === "string"
        ? part.replace(/\.$/u, "")
        : part}
    </Fragment>
  ));
  return language === locale ? content : <span lang={language}>{content}</span>;
}

export function MuseumInteger({
  value,
}: Readonly<{ value: number | null | undefined }>) {
  return formatInteger(useBrowserLocale(), value);
}

export function MuseumDay({ day }: Readonly<{ day: string }>) {
  return museumDate(day, useBrowserLocale());
}

export function MuseumTime({ iso }: Readonly<{ iso: string }>) {
  return formatTime(useBrowserLocale(), iso, {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "UTC",
  });
}

/** Keep the source-language boundary around the artwork, not the UI notice. */
export function OmittedMedia({ suffix }: Readonly<{ suffix: string }>) {
  const locale = useBrowserLocale();
  const key = "museum.network.markdown.mediaOmitted";
  const language = getMessageLocale(locale, key);
  const description =
    suffix && language !== DEFAULT_LOCALE ? (
      <span key="alt" lang={DEFAULT_LOCALE}>
        {suffix}
      </span>
    ) : (
      suffix
    );
  return (
    <span lang={language}>
      {tRich<ReactNode>(locale, key, { suffix: description })}
    </span>
  );
}

export function MuseumInlineList({
  items,
}: Readonly<{ items: readonly { name: string; content: ReactNode }[] }>) {
  const locale = useBrowserLocale();
  const parts = new Intl.ListFormat(locale, {
    type: "conjunction",
    style: "long",
  }).formatToParts(items.map((item) => item.name));
  let cursor = 0;
  return parts.map((part, index) => {
    if (part.type === "literal") return <span key={index}>{part.value}</span>;
    const item = items[cursor++];
    return <Fragment key={index}>{item?.content}</Fragment>;
  });
}

export function MuseumNames({ names }: Readonly<{ names: readonly string[] }>) {
  return formatList(useBrowserLocale(), names);
}

export function MuseumDecision({
  decision,
  titleOnly,
}: Readonly<{
  decision: Parameters<typeof decisionTitle>[0];
  titleOnly: boolean;
}>) {
  const locale = useBrowserLocale();
  const { key, title } =
    titleOnly || decision.ownTitle === true
      ? { key: null, title: decisionTitle(decision, locale) }
      : decisionKindParts(decision, locale);
  const source =
    decision.titled === false || locale === DEFAULT_LOCALE ? (
      title
    ) : (
      <span lang={DEFAULT_LOCALE}>{title}</span>
    );
  return key === null ? (
    source
  ) : (
    <MuseumMessage messageKey={key} values={{ title: source }} />
  );
}

export function MuseumCount({
  value,
  english,
}: Readonly<{ value: number; english: string }>) {
  const locale = useBrowserLocale();
  return locale === DEFAULT_LOCALE ? english : formatInteger(locale, value);
}

export function MuseumPeriod({
  milliseconds,
  english,
}: Readonly<{ milliseconds: number; english?: string | undefined }>) {
  const locale = useBrowserLocale();
  if (locale === DEFAULT_LOCALE && english) return english;
  const part = (value: number, unit: "hour" | "minute" | "second") =>
    formatNumber(locale, value, {
      style: "unit",
      unit,
      unitDisplay: "long",
      maximumFractionDigits: 3,
    });
  // Preserve exact tenths in house style. Finer intervals need smaller units
  // so even a one-millisecond lock cannot read as zero hours.
  if (milliseconds % 360_000 === 0)
    return part(milliseconds / 3_600_000, "hour");
  const hours = Math.floor(milliseconds / 3_600_000);
  const minutes = Math.floor((milliseconds % 3_600_000) / 60_000);
  const seconds = (milliseconds % 60_000) / 1000;
  const parts = [];
  if (hours) parts.push(part(hours, "hour"));
  if (minutes) parts.push(part(minutes, "minute"));
  if (seconds) parts.push(part(seconds, "second"));
  return formatList(locale, parts, { type: "unit", style: "long" });
}

export type LabelText = Readonly<{
  labelKey: MessageKey;
  labelValues?: Readonly<Record<string, string | number>>;
}>;

export function useMuseumLabel(text: string | LabelText) {
  const locale = useBrowserLocale();
  return typeof text === "string"
    ? text
    : t(locale, text.labelKey, text.labelValues);
}

// Resolve landmark and link labels in the same client module that registers
// their dictionaries. Server components describe the role and dynamic values.
const LABELS = {
  artistLetters: "museum.catalogue.artists.letters",
  breadcrumbs: "museum.catalogue.shell.breadcrumbs.label",
  byte: "museum.squiggle.types.byte",
  contents: "museum.catalogue.work.contents",
  decisionFacts: "museum.catalogue.decisions.facts",
  decisionFilters: "museum.catalogue.decisions.filter.label",
  figures: "museum.squiggle.lore.figures",
  firstCaption: "museum.squiggle.day0.firstCaption",
  nameLink: "museum.squiggle.token.nameLink",
  neighbours: "museum.squiggle.token.neighbours",
  recordLines: "museum.catalogue.work.record.lines",
  registryStatus: "museum.catalogue.home.statusLabel",
  roomNavigation: "museum.squiggle.rooms.navLabel",
  scrollableTable: "museum.network.markdown.scrollableTable",
  siteNavigation: "museum.catalogue.shell.siteNav",
  tokenBytes: "museum.squiggle.types.bytesOf",
  traitLink: "museum.squiggle.token.traitLink",
  workLinks: "museum.catalogue.work.links.label",
} as const satisfies Record<string, MessageKey>;

type NamedLabel = Readonly<{
  labelName: keyof typeof LABELS;
  labelValues?: Readonly<Record<string, string | number>>;
}>;

export function MuseumLabel({
  as: Tag,
  labelName,
  labelValues,
  ...props
}: NamedLabel &
  Readonly<{
    as: "nav" | "section" | "dl" | "div" | "ul" | "ol" | "li" | "form";
  }> &
  Pick<
    ComponentPropsWithoutRef<"form">,
    "className" | "role" | "id" | "children" | "tabIndex" | "action" | "method"
  >) {
  const locale = useBrowserLocale();
  const labelKey = LABELS[labelName];
  return (
    <Tag
      {...props}
      lang={getMessageLocale(locale, labelKey)}
      aria-label={t(locale, labelKey, labelValues)}
    />
  );
}

export function MuseumLabelLink({
  labelName,
  labelValues,
  ...props
}: NamedLabel & ComponentPropsWithoutRef<typeof Link>) {
  const locale = useBrowserLocale();
  const labelKey = LABELS[labelName];
  return <Link {...props} aria-label={t(locale, labelKey, labelValues)} />;
}
