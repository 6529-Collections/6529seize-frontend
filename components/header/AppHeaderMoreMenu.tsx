import { EllipsisVerticalIcon } from "@heroicons/react/24/outline";
import clsx from "clsx";
import { CompactMenu } from "@/components/compact-menu";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import type { HeaderMoreMenuItem } from "./app-header-more-menu-items";

function getDirectActionLabel(
  item: HeaderMoreMenuItem | null
): string | undefined {
  if (!item || item.kind === "section") {
    return undefined;
  }

  if (item.ariaLabel) {
    return item.ariaLabel;
  }

  return typeof item.label === "string" ? item.label : undefined;
}

export default function AppHeaderMoreMenu({
  items,
}: {
  readonly items: readonly HeaderMoreMenuItem[];
}) {
  const locale = useBrowserLocale();
  if (items.length === 0) {
    return null;
  }

  const onlyItem = items.length === 1 ? (items[0] ?? null) : null;
  const directActionLabel = getDirectActionLabel(onlyItem);
  if (
    onlyItem &&
    onlyItem.kind !== "section" &&
    onlyItem.renderAsDirectButton &&
    directActionLabel
  ) {
    return (
      <button
        type="button"
        aria-label={directActionLabel}
        title={directActionLabel}
        onClick={onlyItem.onSelect}
        disabled={onlyItem.disabled}
        aria-busy={onlyItem.directActionActive ? "true" : undefined}
        className={clsx(
          "tw-flex tw-size-9 tw-flex-shrink-0 tw-items-center tw-justify-center tw-rounded-lg tw-border-0 tw-shadow-sm tw-transition tw-duration-300 tw-ease-out focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400 disabled:tw-cursor-not-allowed disabled:tw-opacity-50",
          onlyItem.directActionActive
            ? "tw-scale-95 tw-bg-iron-800 tw-text-iron-50 tw-ring-1 tw-ring-primary-400"
            : "tw-bg-black tw-text-iron-300 hover:tw-text-iron-50"
        )}
      >
        {onlyItem.directIcon ?? onlyItem.icon}
      </button>
    );
  }

  return (
    <CompactMenu
      aria-label={t(locale, "header.moreActions")}
      className="tw-flex-shrink-0"
      unstyledTrigger
      triggerClassName="tw-flex tw-size-9 tw-items-center tw-justify-center tw-rounded-lg tw-border-0 tw-bg-black tw-text-iron-300 tw-shadow-sm tw-transition tw-duration-300 tw-ease-out hover:tw-text-iron-50 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400"
      trigger={
        <>
          <span className="tw-sr-only">{t(locale, "header.moreActions")}</span>
          <EllipsisVerticalIcon className="tw-size-5 tw-flex-shrink-0" />
        </>
      }
      items={items}
      menuWidthClassName="tw-w-56"
    />
  );
}
