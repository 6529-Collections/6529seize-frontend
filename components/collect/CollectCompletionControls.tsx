import CommonTabs from "@/components/utils/select/tabs/CommonTabs";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import type { CollectCollection, CollectIntent } from "./collect.types";
export interface CollectCompletionSelection {
  readonly collection: CollectCollection;
  readonly onIntentChange: (intent: CollectIntent) => void;
}
interface Props extends CollectCompletionSelection {
  readonly intent: CollectIntent;
  readonly locale: SupportedLocale;
  readonly disabled: boolean;
}
const MEMES_GOALS = ["full_set", "season", "artist"] as const;
export default function CollectCompletionControls({
  collection,
  intent,
  locale,
  disabled,
  onIntentChange,
}: Props) {
  if (collection !== "memes") return null;
  return (
    <fieldset
      disabled={disabled}
      className="tw-m-0 tw-min-w-0 tw-border-0 tw-p-0"
    >
      <legend className="tw-mb-2 tw-p-0 tw-text-xs tw-font-semibold tw-text-iron-300">
        {t(locale, "collect.goal.buildToward")}
      </legend>
      <div className="[&_button[role=tab]]:tw-min-h-11">
        <CommonTabs
          variant="filter"
          filterLabel={t(locale, "collect.goal.buildToward")}
          items={MEMES_GOALS.map((item) => ({
            key: item,
            value: item,
            label: t(locale, `collect.goal.option.${item}`),
          }))}
          activeItem={intent}
          setSelected={onIntentChange}
          disabled={disabled}
        />
      </div>
    </fieldset>
  );
}
