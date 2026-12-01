import type { ApiProfileProxyActionType } from "@/generated/models/ApiProfileProxyActionType";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/profile-proxy";
import { ChevronRightIcon } from "@heroicons/react/24/outline";

export default function ProxyCreateActionSelectTypeItem({
  actionType,
  setSelectedActionType,
}: {
  readonly actionType: ApiProfileProxyActionType;
  readonly setSelectedActionType: (
    actionType: ApiProfileProxyActionType
  ) => void;
}) {
  const locale = useBrowserLocale();
  return (
    <li className="tw-relative after:tw-pointer-events-none after:tw-absolute after:tw-inset-x-4 after:tw-bottom-0 after:tw-h-px after:tw-bg-white/[0.06] after:tw-content-[''] last:after:tw-hidden">
      <button
        type="button"
        onClick={() => setSelectedActionType(actionType)}
        className="tw-flex tw-h-[52px] tw-w-full tw-items-center tw-justify-between tw-gap-3 tw-border-0 tw-bg-transparent tw-px-4 tw-text-left tw-text-[15px] tw-font-medium tw-text-iron-100 tw-transition-colors tw-duration-150 focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-primary-400 active:tw-bg-white/5 desktop-hover:hover:tw-bg-white/[0.03]"
      >
        <span className="tw-truncate">
          {t(locale, `user.proxy.action.${actionType}`)}
        </span>
        <ChevronRightIcon
          className="tw-size-4 tw-flex-none tw-text-iron-600"
          strokeWidth={2}
          aria-hidden="true"
        />
      </button>
    </li>
  );
}
