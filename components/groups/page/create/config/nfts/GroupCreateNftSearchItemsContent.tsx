import "@/i18n/namespaces/art-browse";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import type { ApiGroupOwnsNft } from "@/generated/models/ApiGroupOwnsNft";
import type { NFTSearchResult } from "@/components/header/header-search/HeaderSearchModalItem";
import GroupCreateNftSearchItem from "./GroupCreateNftSearchItem";

export default function GroupCreateNftSearchItemsContent({
  loading,
  items,
  selected,
  onSelect,
}: {
  readonly loading: boolean;
  readonly items: NFTSearchResult[];
  readonly selected: ApiGroupOwnsNft[];
  readonly onSelect: (item: NFTSearchResult) => void;
}) {
  const locale = useBrowserLocale();
  if (loading) {
    return (
      <li className="tw-relative tw-flex tw-h-full tw-w-full tw-select-none tw-items-center tw-justify-between tw-rounded-lg tw-px-2 tw-py-2 tw-text-sm tw-font-medium tw-text-white">
        {t(locale, "artBrowse.loadingStatus")}
      </li>
    );
  }

  if (items.length) {
    return (
      <>
        {items.map((item) => (
          <GroupCreateNftSearchItem
            key={`${item.contract}_${item.id}`}
            item={item}
            selected={selected}
            onSelect={onSelect}
          />
        ))}
      </>
    );
  }

  return (
    <li className="tw-relative tw-flex tw-h-full tw-w-full tw-select-none tw-items-center tw-justify-between tw-rounded-lg tw-px-2 tw-py-2 tw-text-sm tw-font-medium tw-text-white">
      {t(locale, "common.noResults")}
    </li>
  );
}
