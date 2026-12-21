import { MESSAGE_LOCALES } from "@/i18n/locales";
import { loadLocaleMessages, getMessageLocale, t } from "@/i18n/messages";
import en from "@/i18n/catalogs/page-share/en-US.json";

it.each(MESSAGE_LOCALES)("loads page sharing in %s", async (locale) => {
  const catalog: typeof en = (
    await import(`@/i18n/catalogs/page-share/${locale}.json`)
  ).default;
  await loadLocaleMessages(locale);
  const keys = Object.keys(en) as (keyof typeof en)[];
  expect(Object.keys(catalog).sort()).toEqual([...keys].sort());
  for (const key of keys) {
    const value = t(locale, key, { name: "Example", version: "12" });
    expect(value).toBe(
      catalog[key].replaceAll("{name}", "Example").replaceAll("{version}", "12")
    );
    expect(value.length).toBeGreaterThan(0);
    expect(catalog[key]).toBeTruthy();
    expect(value).not.toContain("{name}");
    expect(value).not.toContain("{version}");
    expect(getMessageLocale(locale, key)).toBe(locale);
  }
  const trigger = t(locale, "headerShare.trigger.text");
  const label = t(locale, "headerShare.trigger.ariaLabel");
  expect(label.toLowerCase()).toContain(trigger.toLowerCase());
});
