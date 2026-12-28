import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/drop-media";
import { formatInteger } from "@/i18n/format";
import { t, tRich } from "@/i18n/messages";

export default function CreateDropParts({
  partsCount,
  currentPartCount,
  charsCount,
  isStormMode,
}: {
  readonly partsCount: number;
  readonly currentPartCount: number;
  readonly charsCount: number;
  readonly isStormMode: boolean;
}) {
  const locale = useBrowserLocale();
  return (
    <div className="tw-flex tw-w-full tw-items-center tw-justify-between tw-gap-x-6 tw-text-xs tw-font-medium tw-text-iron-400">
      {!!partsCount && isStormMode && (
        <p className="tw-mb-0 tw-mt-1.5 tw-pb-2">
          <span className="tw-font-semibold tw-text-iron-500">
            {tRich(locale, "dropMedia.multipart.partNumber", {
              part: (
                <span key="part" className="tw-text-iron-50">
                  {formatInteger(locale, currentPartCount)}
                </span>
              ),
            })}
          </span>
          <span className={`${charsCount > 240 && "tw-text-error"} tw-pl-1`}>
            {t(locale, "dropMedia.multipart.length", {
              length: formatInteger(locale, charsCount),
            })}
          </span>
        </p>
      )}
    </div>
  );
}
