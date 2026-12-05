import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/stream";
import { STREAM_CHAIN } from "@/lib/stream/clientSource";
import { getStreamInstance } from "@/lib/stream/instances";

/** One slim line on the /stream pages while the instance runs on a test network. */
export function StreamTestnetLine() {
  if (getStreamInstance().sdk.chainId !== STREAM_CHAIN.id || STREAM_CHAIN.testnet !== true) return null;
  return (
    <p
      role="note"
      className="tw-m-0 tw-mb-4 tw-text-xs tw-font-semibold tw-uppercase tw-tracking-wider tw-text-amber-300/90"
    >
      {t(DEFAULT_LOCALE, "stream.testnet")}
    </p>
  );
}
