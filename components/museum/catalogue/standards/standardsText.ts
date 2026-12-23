import "@/i18n/namespaces/museum-catalogue";
import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
import { formatInteger, formatList, formatUtcDate } from "@/i18n/format";

import { t } from "@/i18n/messages";
import type { MessageKey } from "@/i18n/messages/en-US.complete";
import type {
  StandardKind,
  StandardSummary,
} from "@/lib/museum/catalogue/standardsExport";

/* The words of the "In museum standards" section: dates and summaries. */

const QUALIFIER_KEYS: Readonly<Record<string, MessageKey>> = {
  "~": "museum.catalogue.standards.date.approximate",
  "?": "museum.catalogue.standards.date.uncertain",
  "%": "museum.catalogue.standards.date.approximateUncertain",
};

const EDTF_YEAR = /^(?:\d{4}|\d{3}X)$/u;
const EDTF_MONTH = /^(?:0[1-9]|1[0-2])$/u;
const EDTF_DAY = /^(?:0[1-9]|[12]\d|3[01])$/u;

/** An EDTF date's year, month, day and qualifier, or null for another form. */
function edtfParts(value: string): {
  year: string;
  month: string | undefined;
  day: string | undefined;
  qualifier: string | undefined;
} | null {
  const last = value.at(-1) ?? "";
  const qualifier = "?~%".includes(last) && last !== "" ? last : undefined;
  const [year = "", month, day, ...rest] = (
    qualifier === undefined ? value : value.slice(0, -1)
  ).split("-");
  const valid =
    rest.length === 0 &&
    EDTF_YEAR.test(year) &&
    (month === undefined || EDTF_MONTH.test(month)) &&
    (day === undefined || EDTF_DAY.test(day));
  return valid ? { year, month, day, qualifier } : null;
}

/** One EDTF date (not an interval) in words, or null for a form shown only as stored. */
function edtfDateText(
  value: string,
  locale: MessageLocale = DEFAULT_LOCALE
): string | null {
  const parts = edtfParts(value);
  if (parts === null) return null;
  const { year, month, day, qualifier } = parts;
  let text: string;
  if (year.endsWith("X")) {
    if (month !== undefined) return null;
    text = t(locale, "museum.catalogue.standards.date.decade", {
      decade: `${year.slice(0, 3)}0`,
    });
  } else if (month === undefined) {
    text = year;
  } else {
    const date = `${year}-${month}-${day ?? "01"}`;
    if (formatUtcDate(locale, date) === "-") return null;
    text = formatUtcDate(locale, date, {
      year: "numeric",
      month: "long",
      ...(day === undefined ? {} : { day: "numeric" }),
    });
  }
  const key = qualifier === undefined ? undefined : QUALIFIER_KEYS[qualifier];
  return key === undefined ? text : t(locale, key, { date: text });
}

/**
 * An EDTF date or interval as a reader says it: "2021", "c. 1952",
 * "March 2021", "1950s", "2019–2021". Null for a form the site does not put
 * into words; the page then shows the EDTF value as stored.
 */
export function readableEdtf(
  edtf: string,
  locale: MessageLocale = DEFAULT_LOCALE
): string | null {
  const value = edtf.trim();
  if (!value.includes("/")) return edtfDateText(value, locale);
  const [first = "", second = ""] = value.split("/", 2);
  const start = first === ".." ? null : edtfDateText(first, locale);
  const end = second === ".." ? null : edtfDateText(second, locale);
  if ((first !== ".." && start === null) || (second !== ".." && end === null))
    return null;
  if (start !== null && end !== null)
    return t(locale, "museum.catalogue.standards.date.range", { start, end });
  if (start !== null)
    return t(locale, "museum.catalogue.standards.date.from", { start });
  if (end !== null)
    return t(locale, "museum.catalogue.standards.date.until", { end });
  return null;
}

type FactName =
  | "classifications"
  | "identifiers"
  | "images"
  | "fields"
  | "events"
  | "files"
  | "digests"
  | "preservationEvents";

function fact(
  name: FactName,
  value: number,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  if (value === 1)
    return t(locale, `museum.catalogue.standards.fact.${name}One`);
  return t(locale, `museum.catalogue.standards.fact.${name}`, {
    count: formatInteger(locale, value),
  });
}

function facts(
  entries: readonly (readonly [FactName, number])[],
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  return formatList(
    locale,
    entries
      .filter(([, value]) => value > 0)
      .map(([name, value]) => fact(name, value, locale))
  );
}

const CLASS_KEYS: Readonly<Record<string, MessageKey>> = {
  VisualItem: "museum.catalogue.standards.class.VisualItem",
  HumanMadeObject: "museum.catalogue.standards.class.HumanMadeObject",
  DigitalObject: "museum.catalogue.standards.class.DigitalObject",
  Person: "museum.catalogue.standards.class.Person",
  Group: "museum.catalogue.standards.class.Group",
  Set: "museum.catalogue.standards.class.Set",
  Activity: "museum.catalogue.standards.class.Activity",
  LinguisticObject: "museum.catalogue.standards.class.LinguisticObject",
  PropositionalObject: "museum.catalogue.standards.class.PropositionalObject",
  Place: "museum.catalogue.standards.class.Place",
};

/** A few facts the document states, as one sentence; null when there is nothing to say. */
export function summaryText(
  summary: StandardSummary,
  locale: MessageLocale = DEFAULT_LOCALE
): string | null {
  switch (summary.kind) {
    case "linkedArt": {
      const key = CLASS_KEYS[summary.type];
      if (key === undefined) return null;
      const subject = t(locale, key);
      const list = facts(
        [
          ["classifications", summary.classifications],
          ["identifiers", summary.identifiers],
        ],
        locale
      );
      return list === ""
        ? t(locale, "museum.catalogue.standards.summary.linkedArtPlain", {
            subject,
          })
        : t(locale, "museum.catalogue.standards.summary.linkedArt", {
            subject,
            facts: list,
          });
    }
    case "iiif": {
      if (summary.images === 0) return null;
      const images = fact("images", summary.images, locale);
      return summary.fields === 0
        ? t(locale, "museum.catalogue.standards.summary.iiifPlain", { images })
        : t(locale, "museum.catalogue.standards.summary.iiif", {
            images,
            fields: fact("fields", summary.fields, locale),
          });
    }
    case "lido": {
      const list = facts(
        [
          ["events", summary.events],
          ["files", summary.files],
        ],
        locale
      );
      return list === ""
        ? t(locale, "museum.catalogue.standards.summary.lidoPlain")
        : t(locale, "museum.catalogue.standards.summary.lido", { facts: list });
    }
    case "premis": {
      const list = facts(
        [
          ["digests", summary.files],
          ["preservationEvents", summary.events],
        ],
        locale
      );
      return list === ""
        ? null
        : t(locale, "museum.catalogue.standards.summary.premis", {
            facts: list,
          });
    }
  }
}

/** The standard's name, its one-line explanation and the name of its document. */
export function standardWords(
  kind: StandardKind,
  locale: MessageLocale = DEFAULT_LOCALE
): {
  readonly name: string;
  readonly about: string;
  readonly document: string;
} {
  return {
    name: t(locale, `museum.catalogue.standards.${kind}.name`),
    about: t(locale, `museum.catalogue.standards.${kind}.about`),
    document: t(locale, `museum.catalogue.standards.${kind}.document`),
  };
}
