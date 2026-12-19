import IconButton from "@/components/utils/button/IconButton";
import { getDropdownTriggerClasses } from "@/components/utils/select/dropdown/dropdownTriggerStyles";
import { ChevronDownIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { NftSocialCardFormat } from "@/components/providers/metadata";
import useBodyScrollLock from "@/hooks/useBodyScrollLock";
import { useAndroidBackLayer } from "@/hooks/useAndroidBackLayer";
import type { MessageLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import type { ArtworkShareDetails } from "./artworkShare";
import ArtworkShareActions from "./ArtworkShareActions";
import ArtworkShareExport from "./ArtworkShareExport";

const FORMATS = ["portrait", "square", "story", "landscape"] as const;

export default function ArtworkShareDialog({
  artwork,
  locale,
  onClose,
}: {
  readonly artwork: ArtworkShareDetails;
  readonly locale: MessageLocale;
  readonly onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const formatRef = useRef<HTMLSelectElement>(null);
  const titleId = useId();
  const [format, setFormat] = useState<NftSocialCardFormat>("portrait");
  useBodyScrollLock({ reserveScrollbarGap: true });
  useAndroidBackLayer(true, dialogRef, onClose);

  useEffect(() => {
    const dialog = dialogRef.current;
    const previous = document.activeElement;
    if (!dialog) return;
    dialog.showModal();
    closeRef.current?.focus();
    return () => {
      dialog.close();
      if (previous instanceof HTMLElement && previous.isConnected)
        previous.focus();
    };
  }, []);

  return createPortal(
    <dialog
      ref={dialogRef}
      lang={locale}
      aria-labelledby={titleId}
      aria-modal="true"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="tailwind-scope tw-fixed tw-bottom-[env(safe-area-inset-bottom,0px)] tw-left-[env(safe-area-inset-left,0px)] tw-right-[env(safe-area-inset-right,0px)] tw-top-[env(safe-area-inset-top,0px)] tw-m-auto tw-max-h-[calc(100dvh-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px)-2rem)] tw-w-[calc(100%-env(safe-area-inset-left,0px)-env(safe-area-inset-right,0px)-2rem)] tw-max-w-4xl tw-overflow-y-auto tw-rounded-xl tw-border tw-border-solid tw-border-white/10 tw-bg-iron-950 tw-p-0 tw-text-iron-50 tw-shadow-2xl backdrop:tw-bg-black/75"
    >
      <header className="tw-flex tw-items-start tw-justify-between tw-gap-4 tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-white/10 tw-bg-iron-950 tw-p-4 sm:tw-px-6">
        <div className="tw-min-w-0">
          <h2
            id={titleId}
            className="tw-m-0 tw-break-words tw-text-lg tw-font-semibold"
          >
            {t(locale, "artworkShare.title")}
          </h2>
          <p
            dir="auto"
            className="tw-mb-0 tw-mt-1 tw-break-words tw-text-sm tw-text-iron-400"
          >
            {artwork.title}
          </p>
        </div>
        <IconButton
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label={t(locale, "artworkShare.close")}
          size={44}
          variant="ghost"
        >
          <XMarkIcon className="tw-size-5" aria-hidden="true" />
        </IconButton>
      </header>
      <div className="tw-p-4 sm:tw-p-6">
        <ArtworkShareExport
          artwork={artwork}
          format={format}
          locale={locale}
          onRetryFocus={() => formatRef.current?.focus()}
          controls={
            <label className="tw-flex tw-min-w-0 tw-flex-col tw-gap-2 tw-text-xs tw-font-medium tw-text-iron-400">
              <span className="tw-break-words">
                {t(locale, "artworkShare.format")}
              </span>
              <span className="tw-relative tw-block tw-min-w-0">
                <select
                  ref={formatRef}
                  value={format}
                  onChange={(event) => {
                    const selected = FORMATS.find(
                      (value) => value === event.target.value
                    );
                    if (selected) setFormat(selected);
                  }}
                  className={`${getDropdownTriggerClasses({ variant: "form", metrics: { minHeight: 44, y: 8, left: 12, right: 40, text: "sm" } })} tw-w-full tw-min-w-0 tw-appearance-none !tw-border-iron-500`}
                >
                  {FORMATS.map((value) => (
                    <option key={value} value={value}>
                      {t(locale, `artworkShare.format.${value}`)}
                    </option>
                  ))}
                </select>
                <ChevronDownIcon
                  className="tw-pointer-events-none tw-absolute tw-right-3 tw-top-3.5 tw-size-4 tw-text-iron-400"
                  aria-hidden="true"
                />
              </span>
            </label>
          }
        >
          <ArtworkShareActions artwork={artwork} locale={locale} />
        </ArtworkShareExport>
      </div>
    </dialog>,
    document.body
  );
}
