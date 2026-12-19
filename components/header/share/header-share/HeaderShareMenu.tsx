import { useDialogLocale } from "./usePageShareLocale";
import { t } from "@/i18n/messages";

import { SubMode } from "./constants";

const CONNECT_TARGETS = [
  { tab: SubMode.MOBILE, label: "headerShare.menu.mobile" },
  { tab: SubMode.DESKTOP, label: "headerShare.menu.desktop" },
  { tab: SubMode.DESKTOP_CLASSIC, label: "headerShare.menu.desktopClassic" },
] as const;

export function ModalMenu({
  activeSubTab,
  isElectron,
  onSubTabChange,
}: {
  readonly activeSubTab: SubMode;
  readonly isElectron: boolean;
  readonly onSubTabChange: (subTab: SubMode) => void;
}) {
  const locale = useDialogLocale();
  const targets = isElectron ? CONNECT_TARGETS.slice(0, 1) : CONNECT_TARGETS;
  const getMenuButtonClass = (active: boolean) => {
    const baseClassName =
      "tw-inline-flex tw-min-h-10 tw-w-full tw-items-center tw-justify-center tw-whitespace-normal tw-[overflow-wrap:anywhere] tw-rounded-xl tw-border-0 tw-px-2 tw-py-1 tw-text-sm tw-font-medium tw-transition tw-duration-200 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-300";

    if (active) {
      return `${baseClassName} tw-bg-iron-700 tw-text-iron-50 tw-underline tw-decoration-2 tw-underline-offset-4`;
    }

    return `${baseClassName} tw-bg-iron-900 tw-text-iron-400 hover:tw-bg-iron-800 hover:tw-text-iron-100`;
  };

  return (
    <fieldset className="tw-m-0 tw-flex tw-min-w-0 tw-flex-col tw-gap-1 tw-border-0 tw-p-0 tw-@container">
      <legend className="tw-sr-only">
        {t(locale, "headerShare.menu.deviceType")}
      </legend>
      <div
        className={`tw-grid tw-gap-2 ${isElectron ? "" : "@[25rem]:tw-grid-cols-3"}`}
      >
        {targets.map(({ tab, label }) => (
          <button
            key={tab}
            type="button"
            aria-pressed={activeSubTab === tab}
            className={getMenuButtonClass(activeSubTab === tab)}
            onClick={() => onSubTabChange(tab)}
          >
            {t(locale, label)}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
