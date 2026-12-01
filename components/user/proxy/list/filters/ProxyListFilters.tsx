import type { CommonSelectItem } from "@/components/utils/select/CommonSelect";
import CommonTabs from "@/components/utils/select/tabs/CommonTabs";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/profile-proxy";
import { ProfileProxyListType } from "../ProxyList";

export default function ProxyListFilters({
  selected,
  setSelected,
}: {
  readonly selected: ProfileProxyListType;
  readonly setSelected: (selected: ProfileProxyListType) => void;
}) {
  const isPhone = useMediaQuery("(max-width: 767px)");
  const locale = useBrowserLocale();
  const PROFILE_PROXY_TYPE_OPTIONS: Record<
    ProfileProxyListType,
    {
      readonly label: string;
      readonly value: ProfileProxyListType;
    }
  > = {
    [ProfileProxyListType.ALL]: {
      label: t(locale, "user.proxy.filterAll"),
      value: ProfileProxyListType.ALL,
    },
    [ProfileProxyListType.RECEIVED]: {
      label: t(locale, "user.proxy.filterReceived"),
      value: ProfileProxyListType.RECEIVED,
    },
    [ProfileProxyListType.GRANTED]: {
      label: t(locale, "user.proxy.filterGranted"),
      value: ProfileProxyListType.GRANTED,
    },
  };

  const items: CommonSelectItem<ProfileProxyListType>[] = Object.values(
    PROFILE_PROXY_TYPE_OPTIONS
  ).map(({ label, value }) => ({
    label,
    value,
    key: value,
  }));

  return (
    <div className="tw-min-w-0 tw-flex-initial md:[&_[role=tab]]:tw-min-h-[34px]">
      <CommonTabs
        variant="connected"
        connectedSize={isPhone ? "sm" : "md"}
        items={items}
        activeItem={selected}
        filterLabel={t(locale, "user.proxy.filters")}
        setSelected={setSelected}
        fill={false}
      />
    </div>
  );
}
