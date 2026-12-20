import { formatSessionUpgradeTimeLeft } from "@/components/auth/authSessionUpgrade";
import { getBoostedDropBoostLabel } from "@/components/home/boosted/boostedDropText";
import { formatSpan } from "@/components/stream-sepolia/format";
import { formatEntryEditTimeLeft } from "@/components/waves/memes/submission/edit/entryEditMessages";
import { formatGroupMembersCount } from "@/helpers/groups/group-members-count";
import { selectCountKey } from "@/i18n/count-key";
import { formatInteger } from "@/i18n/format";

describe("localized integer counts", () => {
  it.each([
    [0, "пользователей"],
    [1, "пользователь"],
    [2, "пользователя"],
    [4, "пользователя"],
    [5, "пользователей"],
    [11, "пользователей"],
    [12, "пользователей"],
    [21, "пользователь"],
    [22, "пользователя"],
    [24, "пользователя"],
    [25, "пользователей"],
    [111, "пользователей"],
    [122, "пользователя"],
    [12021, "пользователь"],
  ] as const)(
    "combines %i with the right Russian noun and digit grouping",
    (count, noun) => {
      const locale = "ru-RU";
      expect(formatGroupMembersCount({ locale, count })).toBe(
        formatInteger(locale, count) + " " + noun
      );
    }
  );

  it("uses each locale's plural rules even for zero and one", () => {
    const labels = {
      one: "waves.create.groups.members.currentCount.one",
      other: "waves.create.groups.members.currentCount.other",
    } as const;
    expect(selectCountKey("fr-FR", 0, labels)).toBe(labels.one);
    expect(selectCountKey("pt-BR", 0, labels)).toBe(labels.one);
    expect(selectCountKey("en-US", 0, labels)).toBe(labels.other);
    expect(selectCountKey("en-GB", 1, labels)).toBe(labels.one);
    expect(selectCountKey("ja-JP", 1, labels)).toBe(labels.other);
    expect(selectCountKey("ru-RU", 2, labels)).toBe(labels.other);
  });

  it("inflects the whole label, including its verb", () => {
    expect(formatEntryEditTimeLeft("ru-RU", 21)).toBe("Осталась 21 минута");
    expect(formatEntryEditTimeLeft("ru-RU", 22)).toBe("Осталось 22 минуты");
    expect(formatEntryEditTimeLeft("ru-RU", 25)).toBe("Осталось 25 минут");
    expect(getBoostedDropBoostLabel(22, "ru-RU")).toBe("22 продвижения");
  });

  it("chooses the unit independently for each part of a duration", () => {
    expect(formatSpan(22 * 3600 + 5 * 60, "ru-RU")).toBe("22 часа 5 минут");
    const hour = 3600000;
    expect(formatSessionUpgradeTimeLeft(21 * 24 * hour, "ru-RU")).toBe(
      "21 день"
    );
    expect(formatSessionUpgradeTimeLeft(22 * 24 * hour, "ru-RU")).toBe(
      "22 дня"
    );
    expect(formatSessionUpgradeTimeLeft(23 * hour, "ru-RU")).toBe("23 часа");
  });
});
