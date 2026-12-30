import {
  levelPoints,
  levelStepCost,
} from "@/components/user/user-page-header/user-page-header.messages";
import { loadLocaleMessages } from "@/i18n/messages";

it.each([
  ["en-US", 3794315, "3,794,315 whole step"],
  ["en-GB", 5000, "5,000 whole step"],
  ["lv-LV", 22, "+22 punkti"],
] as const)(
  "formats the chart step cost in %s",
  async (locale, amount, expected) => {
    await loadLocaleMessages(locale);
    expect(levelStepCost(locale, amount)).toBe(expected);
  }
);

it.each([
  ["en-US", 1, "1", "1 point"],
  ["lv-LV", 10, "+10", "+10 punktu"],
  ["lv-LV", 22, "22", "22 punkti"],
  ["mk-MK", 2, "2", "2 поена"],
  ["pl-PL", 5, "5", "5 punktów"],
  ["uk-UA", 5, "5", "5 балів"],
  ["ru-RU", 21, "21", "21 балл"],
  ["cs-CZ", 3, "3", "3 body"],
  ["fr-FR", 1000000, "1 000 000", "1 000 000 de points"],
] as const)(
  "uses the point form for %s and %i without changing the displayed number",
  async (locale, amount, count, expected) => {
    await loadLocaleMessages(locale);
    expect(levelPoints(locale, amount, count)).toBe(expected);
  }
);
