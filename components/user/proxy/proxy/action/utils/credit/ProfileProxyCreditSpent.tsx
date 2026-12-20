import type { ApiProfileProxyAction } from "@/generated/models/ApiProfileProxyAction";
import { formatNumber } from "@/i18n/format";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/profile-proxy";

export default function ProfileProxyCreditSpent({
  profileProxyAction,
}: {
  readonly profileProxyAction: ApiProfileProxyAction;
}) {
  const locale = useBrowserLocale();
  return (
    <div className="tw-flex tw-min-w-0 tw-items-center tw-gap-1 tw-text-[13px] tw-leading-[18px]">
      <span className="tw-text-iron-500">{t(locale, "user.proxy.spent")}</span>
      <span className="tw-break-all tw-font-medium tw-tabular-nums tw-text-iron-200">
        {formatNumber(locale, profileProxyAction.credit_spent ?? 0, {
          maximumFractionDigits: 20,
        })}
      </span>
    </div>
  );
}
