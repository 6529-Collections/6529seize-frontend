import "@/i18n/namespaces/nextgen-actions";
import "@/i18n/namespaces/profile-display";
import "@/i18n/namespaces/wave-feedback";
import "@/i18n/namespaces/wave-discovery-score";
import { MESSAGE_LOCALES } from "@/i18n/locales";
import { loadLocaleMessages, t } from "@/i18n/messages";
import { formatWaveCount } from "@/i18n/wave-counts";

it.each([
  [1, "1 публикация"],
  [2, "2 публикации"],
  [5, "5 публикаций"],
  [11, "11 публикаций"],
  [21, "21 публикация"],
] as const)("uses the Russian post form for %i", async (value, expected) => {
  await loadLocaleMessages("ru-RU");
  expect(formatWaveCount("ru-RU", "profileDisplay.wavePosts", value)).toBe(
    expected
  );
});

it("keeps the count and chooses the noun in the display language", async () => {
  await loadLocaleMessages("fr-FR");
  expect(formatWaveCount("fr-FR", "profileDisplay.wavePosts", 0)).toBe(
    "0 publication"
  );
  expect(formatWaveCount("en-US", "waveDiscoveryScore.drops", 1)).toBe(
    "1 drop"
  );
  expect(formatWaveCount("en-GB", "waveDiscoveryScore.drops", 2)).toBe(
    "2 drops"
  );
  expect(formatWaveCount("en-US", "waveFeedback.schedule.decisions", 3)).toBe(
    "3 scheduled decisions"
  );
  expect(formatWaveCount("en-US", "waveFeedback.outcomeCount", 1)).toBe(
    "1 outcome"
  );
});

it.each(MESSAGE_LOCALES)(
  "distinguishes delegated minting from the recipient in %s",
  async (locale) => {
    await loadLocaleMessages(locale);
    expect(t(locale, "nextgenActions.mintFor")).not.toBe(
      t(locale, "nextgenActions.mintTo")
    );
    expect(t(locale, "nextgenActions.mintForHint")).not.toBe(
      t(locale, "nextgenActions.recipientHint")
    );
  }
);
