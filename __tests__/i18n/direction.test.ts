import { textDirection } from "@/i18n/direction";

it.each(["ar", "ar-EG", "fa-IR", "he-IL", "ur-PK"])(
  "renders %s from right to left",
  (locale) => {
    expect(textDirection(locale)).toBe("rtl");
  }
);

it.each(["en-US", "fr-FR", "hy-AM", "pa-Guru-IN", "fil-PH", "faKE"])(
  "renders %s from left to right",
  (locale) => {
    expect(textDirection(locale)).toBe("ltr");
  }
);
