import { waveCountLabel } from "@/components/waves/utils/waveCountLabel";
import { loadLocaleMessages } from "@/i18n/messages";

describe("Wave count labels", () => {
  beforeAll(async () => {
    await Promise.all([
      loadLocaleMessages("ru-RU"),
      loadLocaleMessages("fr-FR"),
      loadLocaleMessages("tr-TR"),
    ]);
  });

  it.each<[number, string, string]>([
    [0, "участников голосования", "Drops"],
    [1, "участник голосования", "Drop"],
    [2, "участника голосования", "Drops"],
    [5, "участников голосования", "Drops"],
    [11, "участников голосования", "Drops"],
    [21, "участник голосования", "Drop"],
    [22, "участника голосования", "Drops"],
    [25, "участников голосования", "Drops"],
    [111, "участников голосования", "Drops"],
  ])("uses Russian cardinal forms for %i", (count, voters, drops) => {
    expect(waveCountLabel("ru-RU", "voters", count)).toBe(voters);
    expect(waveCountLabel("ru-RU", "profileDrops", count)).toBe(drops);
  });

  it("respects locale rules for zero, millions and nouns after numbers", () => {
    expect(waveCountLabel("fr-FR", "voters", 0)).toBe("votant");
    expect(waveCountLabel("fr-FR", "voters", 1_000_000)).toBe("votants");
    expect(waveCountLabel("tr-TR", "profileDrops", 3)).toBe("Drop");
    expect(waveCountLabel("tr-TR", "voters", 3)).toBe("kişi oy verdi");
  });

  it("preserves English labels and uses other for missing metrics", () => {
    expect(waveCountLabel("en-US", "voters", 1)).toBe("voter");
    expect(waveCountLabel("en-US", "voters", 0)).toBe("voters");
    expect(waveCountLabel("en-US", "profileDrops", undefined)).toBe("Drops");
    expect(waveCountLabel("en-US", "profileDrops", 1)).toBe("Drop");
  });
});
