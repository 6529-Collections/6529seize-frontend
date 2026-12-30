import { formatSignedNotificationNumber } from "@/components/brain/notifications/utils/notificationRatingUtils";

it.each([
  ["en-US", 1234.56789, "+1,234.56789"],
  ["de-DE", -1234.56789, "-1.234,56789"],
  ["de-DE", 1234.5, "+1.234,5"],
  ["de-DE", 0, "0"],
] as const)(
  "formats a signed rating in %s for %s",
  (locale, value, expected) => {
    expect(formatSignedNotificationNumber(locale, value)).toBe(expected);
  }
);
