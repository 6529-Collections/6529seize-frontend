import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { formatInteger } from "@/i18n/format";
import "@/i18n/namespaces/wave-stream-controls";
import type { MetadataValueLengthStatus } from "../utils/submissionMetadata";

interface MetadataLengthHintProps {
  readonly status?: MetadataValueLengthStatus | undefined;
  readonly className?: string | undefined;
}

export default function MetadataLengthHint({
  status,
  className,
}: MetadataLengthHintProps) {
  const locale = useBrowserLocale();
  if (!status || (!status.isWarning && !status.isError)) {
    return null;
  }

  const counts = {
    length: formatInteger(locale, status.length),
    limit: formatInteger(locale, status.maxLength),
  };
  const baseClassName = `tw-text-xs ${className ?? ""}`;

  if (status.isError) {
    return (
      <p
        role="alert"
        aria-live="polite"
        className={`tw-text-red ${baseClassName}`}
      >
        {t(locale, "waveStreamControls.remaining.metadataOverLimit", {
          ...counts,
          excess: formatInteger(locale, Math.abs(status.remaining)),
        })}
      </p>
    );
  }

  return (
    <p className={`tw-text-amber-400 ${baseClassName}`}>
      {t(locale, "waveStreamControls.remaining.metadataCharacters", counts)}
    </p>
  );
}
