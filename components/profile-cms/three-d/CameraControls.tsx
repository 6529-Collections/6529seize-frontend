import {
  ArrowDownIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowUpIcon,
  EyeIcon,
  HandRaisedIcon,
  MagnifyingGlassMinusIcon,
  MagnifyingGlassPlusIcon,
} from "@heroicons/react/24/outline";
import type { SupportedLocale } from "@/i18n/locales";
import "@/i18n/namespaces/profile-cms-studio";
import { getMessageLocale, t } from "@/i18n/messages";
import type { CameraAction } from "./types";

const lookActions = [
  ["lookLeft", "profileCms.interactive.lookLeft", EyeIcon, ArrowLeftIcon],
  ["lookRight", "profileCms.interactive.lookRight", EyeIcon, ArrowRightIcon],
  ["lookUp", "profileCms.interactive.lookUp", EyeIcon, ArrowUpIcon],
  ["lookDown", "profileCms.interactive.lookDown", EyeIcon, ArrowDownIcon],
] as const;

const objectActions = [
  ...lookActions,
  ["panLeft", "profileCms.interactive.panLeft", HandRaisedIcon, ArrowLeftIcon],
  [
    "panRight",
    "profileCms.interactive.panRight",
    HandRaisedIcon,
    ArrowRightIcon,
  ],
  ["panUp", "profileCms.interactive.panUp", HandRaisedIcon, ArrowUpIcon],
  ["panDown", "profileCms.interactive.panDown", HandRaisedIcon, ArrowDownIcon],
  ["zoomIn", "profileCms.art.zoomIn", MagnifyingGlassPlusIcon, null],
  ["zoomOut", "profileCms.art.zoomOut", MagnifyingGlassMinusIcon, null],
] as const;

export function CameraControls({
  locale,
  kind,
  onMove,
}: {
  readonly locale: SupportedLocale;
  readonly kind: "room" | "object";
  readonly onMove: (action: CameraAction) => void;
}) {
  const actions = kind === "room" ? lookActions : objectActions;
  return (
    <div className="tw-absolute tw-left-4 tw-top-16 tw-z-20 tw-grid tw-max-h-[calc(100%-9rem)] tw-grid-cols-2 tw-gap-1 tw-overflow-y-auto tw-rounded-lg tw-bg-black/85 tw-p-1">
      {actions.map(([action, key, Icon, Direction]) => {
        const label = t(locale, key);
        return (
          <button
            key={action}
            type="button"
            aria-label={label}
            title={label}
            lang={getMessageLocale(locale, key)}
            onClick={() => onMove(action)}
            className="tw-inline-flex tw-h-10 tw-w-11 tw-items-center tw-justify-center tw-rounded-md tw-border-0 tw-bg-iron-800 tw-p-0 tw-text-white hover:tw-bg-iron-700 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:-tw-outline-offset-2 focus-visible:tw-outline-white"
          >
            <Icon
              aria-hidden="true"
              className={Direction ? "tw-size-4" : "tw-size-5"}
            />
            {Direction && (
              <Direction aria-hidden="true" className="tw-size-4" />
            )}
          </button>
        );
      })}
    </div>
  );
}
