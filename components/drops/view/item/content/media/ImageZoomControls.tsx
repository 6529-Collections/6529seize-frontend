import {
  ArrowDownIcon,
  ArrowLeftIcon,
  ArrowPathIcon,
  ArrowRightIcon,
  ArrowUpIcon,
  MagnifyingGlassMinusIcon,
  MagnifyingGlassPlusIcon,
} from "@heroicons/react/24/outline";
import type { ReactZoomPanPinchContentRef } from "react-zoom-pan-pinch";
import type { SupportedLocale } from "@/i18n/locales";
import "@/i18n/namespaces/profile-cms-studio";
import { getMessageLocale, t } from "@/i18n/messages";

const panActions = [
  ["profileCms.interactive.panLeft", ArrowLeftIcon, 1, 0],
  ["profileCms.interactive.panRight", ArrowRightIcon, -1, 0],
  ["profileCms.interactive.panUp", ArrowUpIcon, 0, 1],
  ["profileCms.interactive.panDown", ArrowDownIcon, 0, -1],
] as const;

const zoomActions = [
  ["profileCms.art.zoomOut", MagnifyingGlassMinusIcon, "zoomOut"],
  ["profileCms.art.resetZoom", ArrowPathIcon, "resetTransform"],
  ["profileCms.art.zoomIn", MagnifyingGlassPlusIcon, "zoomIn"],
] as const;

function panImage(
  controls: ReactZoomPanPinchContentRef,
  dx: number,
  dy: number
) {
  const { wrapperComponent, transformState } = controls.instance;
  if (!wrapperComponent) return;
  const { scale, positionX, positionY } = transformState;
  const shift = (position: number, size: number, direction: number) =>
    Math.min(
      0,
      Math.max(size * (1 - scale), position + (direction * size) / 4)
    );
  controls.setTransform(
    shift(positionX, wrapperComponent.clientWidth, dx),
    shift(positionY, wrapperComponent.clientHeight, dy),
    scale,
    0
  );
}

const buttonClasses =
  "tw-inline-flex tw-size-10 tw-items-center tw-justify-center tw-rounded-lg tw-border-0 tw-bg-iron-900/95 tw-p-0 tw-text-iron-100 hover:tw-bg-iron-700 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:-tw-outline-offset-2 focus-visible:tw-outline-white";

export function ImageZoomControls({
  controls,
  locale,
  isZoomed,
  counter,
}: {
  readonly controls: ReactZoomPanPinchContentRef;
  readonly locale: SupportedLocale;
  readonly isZoomed: boolean;
  readonly counter: string | null;
}) {
  return (
    <div
      className="tw-pointer-events-auto tw-fixed tw-left-1/2 tw-flex -tw-translate-x-1/2 tw-flex-col-reverse tw-items-center tw-gap-1"
      style={{ bottom: "calc(env(safe-area-inset-bottom, 0px) + 1rem)" }}
    >
      <div className="tw-flex tw-items-center tw-gap-1">
        {counter && (
          <span
            data-testid="image-gallery-counter"
            className="tw-mr-1 tw-whitespace-nowrap tw-rounded-lg tw-bg-iron-900/95 tw-px-3 tw-py-1.5 tw-text-sm tw-font-medium tw-text-iron-100"
          >
            {counter}
          </span>
        )}
        {zoomActions.map(([key, Icon, action]) => (
          <button
            key={key}
            type="button"
            aria-label={t(locale, key)}
            title={t(locale, key)}
            lang={getMessageLocale(locale, key)}
            className={buttonClasses}
            onClick={(event) => {
              event.stopPropagation();
              if (action === "resetTransform") controls.resetTransform(0);
              else controls[action](0.5, 0);
            }}
          >
            <Icon aria-hidden="true" className="tw-size-5" />
          </button>
        ))}
      </div>
      {isZoomed && (
        <div className="tw-flex tw-gap-1">
          {panActions.map(([key, Icon, dx, dy]) => (
            <button
              key={key}
              type="button"
              aria-label={t(locale, key)}
              title={t(locale, key)}
              lang={getMessageLocale(locale, key)}
              className={buttonClasses}
              onClick={(event) => {
                event.stopPropagation();
                panImage(controls, dx, dy);
              }}
            >
              <Icon aria-hidden="true" className="tw-size-5" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
