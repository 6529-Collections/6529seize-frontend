import "@/i18n/namespaces/group-criteria";
import { t } from "@/i18n/messages";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/network-browse";
import { ApiGroupFilterDirection } from "@/generated/models/ApiGroupFilterDirection";
import type { CommonSelectItem } from "@/components/utils/select/CommonSelect";
import CommonTabs from "@/components/utils/select/tabs/CommonTabs";

export default function GroupCreateDirection({
  direction,
  label,
  setDirection,
}: {
  readonly direction: ApiGroupFilterDirection;
  readonly label: string;
  readonly setDirection: (newV: ApiGroupFilterDirection) => void;
}) {
  const locale = useBrowserLocale();

  const items: CommonSelectItem<ApiGroupFilterDirection>[] = [
    {
      label: t(locale, "groupCriteria.direction.to", { metric: label }),
      value: ApiGroupFilterDirection.Sent,
      key: ApiGroupFilterDirection.Sent,
    },
    {
      label: t(locale, "groupCriteria.direction.from", { metric: label }),
      value: ApiGroupFilterDirection.Received,
      key: ApiGroupFilterDirection.Received,
    },
  ];
  return (
    <CommonTabs
      variant="connected"
      connectedSize="sm"
      connectedTypography="body"
      items={items}
      activeItem={direction}
      filterLabel={t(locale, "networkBrowse.identityDirection")}
      setSelected={setDirection}
    />
  );
}
