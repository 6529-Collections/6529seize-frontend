import { selectCountKey } from "@/i18n/count-key";
import { formatInteger } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import "@/i18n/namespaces/wave-create";
import { t } from "@/i18n/messages";

export const formatGroupMembersCount = ({
  count,
  locale,
}: {
  readonly count: number;
  readonly locale: SupportedLocale;
}): string =>
  t(
    locale,
    selectCountKey(locale, count, {
      one: "waves.create.groups.members.currentCount.one",
      other: "waves.create.groups.members.currentCount.other",
      few: "waves.create.groups.members.currentCount.few",
    }),
    { count: formatInteger(locale, count) }
  );
