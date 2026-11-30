import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { documentPath } from "@/lib/museum/onchain/fields";
import type { OnchainMuseumRecord } from "@/lib/museum/onchain/museum";
import type { OnchainMuseumView } from "@/lib/museum/onchain/presentation";
import {
  normalizeTitle,
  type OnchainTextLine,
} from "@/lib/museum/onchain/texts";
import { codeLabel } from "./labels";

const locale = DEFAULT_LOCALE;

/** A text's kind in plain words; working documents say what they are. */
export function kindLabel(
  view: OnchainMuseumView,
  line: OnchainTextLine
): string {
  if (line.working === "folderGuide") {
    return t(locale, "museum.onchain.texts.kind.folderGuide");
  }
  if (line.working === "processNote") {
    return t(locale, "museum.onchain.texts.kind.processNote");
  }
  return view.kindOf(line.record);
}

/**
 * The folder a text is filed in, as a reader would name it: "Public edition"
 * rather than "Public". Null when the folder only repeats the text's kind, as
 * an essay in "Essays" does.
 */
function folderPhrase(folder: string, kind: string): string | null {
  const noun = folder.toLocaleLowerCase("en-US");
  const kindNoun = kind.toLocaleLowerCase("en-US");
  const singular = noun.endsWith("ies")
    ? `${noun.slice(0, -3)}y`
    : noun.replace(/s$/u, "");
  if (noun === kindNoun || singular === kindNoun) return null;
  return codeLabel("texts.folder", noun.replaceAll(" ", "_"));
}

/** The folder a text is filed in, in words: "public" for ".../public/x.md". */
function folderOf(record: OnchainMuseumRecord): string | null {
  const folder = documentPath(record)?.split("/").at(-2);
  if (folder === undefined) return null;
  const words = folder.replaceAll(/[-_]+/gu, " ").trim();
  return words === "" ? null : words;
}

/** A title with what tells it from a namesake in the same list. */
function qualified(title: string, qualifier: string): string {
  return t(locale, "museum.onchain.texts.titleQualified", {
    title,
    qualifier:
      qualifier.charAt(0).toLocaleLowerCase("en-US") + qualifier.slice(1),
  });
}

/** A title of one or two words, such as "Alt text", says nothing on its own. */
function isBareTitle(title: string): boolean {
  return !title.includes(":") && title.split(/\s+/u).length <= 2;
}

/**
 * A text's title in a list. A bare title names the record the text is about,
 * as the other titles do: "Alt text: Themes and Variations #210".
 */
export function textTitle(
  view: OnchainMuseumView,
  record: OnchainMuseumRecord
): string {
  const title = view.labelOf(record);
  if (!isBareTitle(title.trim())) return title;
  const subject = view
    .aboutOf(record)
    .find((item) => item.subjectId !== record.subjectId);
  if (subject === undefined) return title;
  const name = view.labelOf(subject);
  // An essay titled "Larry Towell" about Larry Towell already names its subject.
  const folded = (value: string) => value.toLocaleLowerCase("en-US");
  if (
    folded(name).includes(folded(title)) ||
    folded(title).includes(folded(name))
  ) {
    return title;
  }
  return t(locale, "museum.onchain.texts.titleWithSubject", {
    title,
    subject: name,
  });
}

/**
 * Whether the candidate titles differ from one another and from the titles
 * already taken in the list, compared without case or punctuation.
 */
function fits(
  candidate: readonly string[],
  taken: ReadonlySet<string>
): boolean {
  const keys = candidate.map(normalizeTitle);
  return (
    new Set(keys).size === keys.length && keys.every((key) => !taken.has(key))
  );
}

/** Numbered titles, each taking the lowest number not yet used in the list. */
function numbered(
  base: readonly string[],
  taken: ReadonlySet<string>
): string[] {
  const used = new Set(taken);
  return base.map((title) => {
    let number = 1;
    let candidate = qualified(title, String(number));
    while (used.has(normalizeTitle(candidate))) {
      number += 1;
      candidate = qualified(title, String(number));
    }
    used.add(normalizeTitle(candidate));
    return candidate;
  });
}

/**
 * Titles for one list's texts, each distinct within the list. Texts that
 * share a title are told apart by the first single qualifier that separates
 * all of them: where they are filed ("Conflict at Its Edges (record
 * description)"), else their kind, else a number.
 */
export function listTitles(
  view: OnchainMuseumView,
  lines: readonly OnchainTextLine[]
): ReadonlyMap<string, string> {
  const titles = new Map(
    lines.map((line) => [line.record.subjectId, textTitle(view, line.record)])
  );
  const namesakes = new Map<string, OnchainTextLine[]>();
  for (const line of lines) {
    const key = normalizeTitle(titles.get(line.record.subjectId) ?? "");
    namesakes.set(key, [...(namesakes.get(key) ?? []), line]);
  }
  const strategies: ((line: OnchainTextLine, title: string) => string)[] = [
    (line, title) => {
      const folder = folderOf(line.record);
      const phrase =
        folder === null ? null : folderPhrase(folder, kindLabel(view, line));
      return phrase === null ? title : qualified(title, phrase);
    },
    (line, title) => qualified(title, kindLabel(view, line)),
  ];
  for (const same of namesakes.values()) {
    if (same.length < 2) continue;
    const members = new Set(same.map((line) => line.record.subjectId));
    // Titles the rest of the list shows, which no qualified title may repeat.
    const taken = new Set(
      [...titles.entries()]
        .filter(([subjectId]) => !members.has(subjectId))
        .map(([, title]) => normalizeTitle(title))
    );
    const base = same.map((line) => titles.get(line.record.subjectId) ?? "");
    const chosen =
      strategies
        .map((strategy) =>
          same.map((line, index) => strategy(line, base[index] ?? ""))
        )
        .find((candidate) => fits(candidate, taken)) ?? numbered(base, taken);
    same.forEach((line, index) => {
      titles.set(line.record.subjectId, chosen[index] ?? "");
    });
  }
  return titles;
}
