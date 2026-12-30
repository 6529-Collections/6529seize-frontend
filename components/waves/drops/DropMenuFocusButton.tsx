import { useState, type MouseEventHandler } from "react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-thread";
import { getMessageLocale, t } from "@/i18n/messages";
import WaveDropTime from "./time/WaveDropTime";

// Long press has no keyboard event. Keep the resting touch layout unchanged.
export default function DropMenuFocusButton({
  onOpen,
  timestamp,
  hasTabletTrigger = false,
}: {
  readonly onOpen: MouseEventHandler<HTMLButtonElement>;
  readonly timestamp?: number | undefined;
  readonly hasTabletTrigger?: boolean;
}) {
  const locale = useBrowserLocale();
  const [focused, setFocused] = useState(false);
  return (
    <div
      className={`tw-pointer-events-none tw-absolute tw-right-2 tw-top-1 tw-z-30 tw-inline-flex tw-max-w-[calc(100%-1rem)] tw-items-center tw-gap-2 tw-rounded-lg tw-bg-iron-950 tw-p-1 tw-opacity-0 focus-within:tw-opacity-100 ${hasTabletTrigger ? "md:tw-hidden" : ""}`}
    >
      {focused && timestamp !== undefined && (
        <WaveDropTime timestamp={timestamp} variant="compactReveal" />
      )}
      <button
        type="button"
        aria-haspopup="dialog"
        lang={getMessageLocale(locale, "waves.drop.actions.menuLabel")}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onClick={onOpen}
        className="tw-min-h-8 tw-rounded-md tw-border-0 tw-bg-iron-800 tw-px-2 tw-py-1 tw-text-sm tw-font-semibold tw-text-white focus:tw-pointer-events-auto focus:tw-outline focus:tw-outline-2 focus:tw-outline-offset-2 focus:tw-outline-white"
      >
        {t(locale, "waves.drop.actions.menuLabel")}
      </button>
    </div>
  );
}
