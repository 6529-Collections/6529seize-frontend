import type { ReactNode } from "react";
import type { MessageKey } from "@/i18n/messages";
import {
  MuseumCount,
  MuseumDay,
  MuseumDecision,
  MuseumInteger,
  MuseumMessage,
  MuseumNames,
} from "./MuseumLanguage";
import { isoDay } from "./museumDate";
import type { CatalogueDecision } from "@/lib/museum/catalogue/types";
import type { LabelText } from "./MuseumLanguage";

export function museumLabel(
  labelKey: MessageKey,
  labelValues?: Readonly<Record<string, string | number>>
): LabelText {
  return labelValues === undefined ? { labelKey } : { labelKey, labelValues };
}

export type DisplayLink = Readonly<{ href: string; label: ReactNode }>;

export function museumText(
  key: MessageKey,
  values?: Readonly<Record<string, ReactNode>>,
  subjectEndsWithStop = false
) {
  return (
    <MuseumMessage
      messageKey={key}
      values={values}
      subjectEndsWithStop={subjectEndsWithStop}
    />
  );
}

export function museumInteger(value: number | null | undefined) {
  return <MuseumInteger value={value} />;
}

export function museumDay(value: string | null | undefined) {
  const day = isoDay(value);
  return day === null ? null : <MuseumDay day={day} />;
}

export function museumUnixDay(unix: number) {
  return museumDay(new Date(unix * 1000).toISOString());
}

export function museumNames(names: readonly string[]) {
  return <MuseumNames names={names} />;
}

export function museumCount(value: number, english: string) {
  return <MuseumCount value={value} english={english} />;
}

// Only the public title fields cross the client boundary, never the ballot.
export function museumDecision(
  { type, title, ownTitle, titled, decidedBy, date }: CatalogueDecision,
  titleOnly = false
) {
  return (
    <MuseumDecision
      decision={{ type, title, ownTitle, titled, decidedBy, date }}
      titleOnly={titleOnly}
    />
  );
}

export function museumQuantity(
  count: number,
  one: MessageKey,
  many: MessageKey
) {
  return museumText(count === 1 ? one : many, { count: museumInteger(count) });
}
