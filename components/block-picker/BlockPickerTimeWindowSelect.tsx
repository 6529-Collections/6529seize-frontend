"use client";

import { BlockPickerTimeWindow } from "@/app/tools/block-finder/page.client";
import { Listbox } from "@headlessui/react";
import LabeledListboxButton from "@/components/utils/select/dropdown/LabeledListboxButton";
import { formatNumber } from "@/i18n/format";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/tools";
import { t } from "@/i18n/messages";
import BlockPickerTimeWindowSelectList from "./BlockPickerTimeWindowSelectList";

export default function BlockPickerTimeWindowSelect({
  timeWindow,
  setTimeWindow,
}: Readonly<{
  timeWindow: BlockPickerTimeWindow;
  setTimeWindow: (timeWindow: BlockPickerTimeWindow) => void;
}>) {
  const locale = useBrowserLocale();
  const formatDuration = (count: number, unit: "minute" | "hour" | "day") =>
    formatNumber(locale, count, { style: "unit", unit, unitDisplay: "long" });
  const options: {
    readonly title: string;
    readonly value: BlockPickerTimeWindow;
  }[] = [
    {
      title: t(locale, "tools.blockFinder.windowNone"),
      value: BlockPickerTimeWindow.NONE,
    },
    {
      title: formatDuration(1, "minute"),
      value: BlockPickerTimeWindow.ONE_MINUTE,
    },
    {
      title: formatDuration(5, "minute"),
      value: BlockPickerTimeWindow.FIVE_MINUTES,
    },
    {
      title: formatDuration(10, "minute"),
      value: BlockPickerTimeWindow.TEN_MINUTES,
    },
    {
      title: formatDuration(30, "minute"),
      value: BlockPickerTimeWindow.HALF_HOUR,
    },
    { title: formatDuration(1, "hour"), value: BlockPickerTimeWindow.ONE_HOUR },
    {
      title: formatDuration(2, "hour"),
      value: BlockPickerTimeWindow.TWO_HOURS,
    },
    {
      title: formatDuration(4, "hour"),
      value: BlockPickerTimeWindow.FOUR_HOURS,
    },
    {
      title: formatDuration(6, "hour"),
      value: BlockPickerTimeWindow.SIX_HOURS,
    },
    {
      title: formatDuration(12, "hour"),
      value: BlockPickerTimeWindow.TWELVE_HOURS,
    },
    { title: formatDuration(1, "day"), value: BlockPickerTimeWindow.ONE_DAY },
    { title: formatDuration(2, "day"), value: BlockPickerTimeWindow.TWO_DAYS },
  ];
  const title =
    options.find((option) => option.value === timeWindow)?.title ??
    t(locale, "tools.blockFinder.windowNone");
  return (
    <div className="tw-relative tw-w-full tw-min-w-0">
      <Listbox value={timeWindow} onChange={setTimeWindow}>
        <LabeledListboxButton
          label={t(locale, "tools.blockFinder.windowLabel")}
          value={title}
        />
        <BlockPickerTimeWindowSelectList options={options} />
      </Listbox>
    </div>
  );
}
