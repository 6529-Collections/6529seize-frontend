"use client";

import type { PredictBlockNumbersResponseApiModel } from "@/app/tools/block-finder/page.client";
import { Dialog, DialogPanel } from "@headlessui/react";
import { XMarkIcon } from "@heroicons/react/24/outline";
import { useAndroidBackLayer } from "@/hooks/useAndroidBackLayer";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/tools";
import { t } from "@/i18n/messages";
import { faMagnifyingGlass } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useRef, useState } from "react";
import BlockPickerResultTableRowModal from "./BlockPickerResultTableRowModal";

export default function BlockPickerResultTableRow({
  predictedBlock,
}: Readonly<{
  predictedBlock: PredictBlockNumbersResponseApiModel;
}>) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const locale = useBrowserLocale();
  const detailsLabel = t(locale, "tools.blockFinder.inspectMatches", {
    digits: String(predictedBlock.blockNumberIncludes),
  });
  const openDetails = () => {
    buttonRef.current?.focus({ preventScroll: true });
    setDetailsOpen(true);
  };
  const closeDetails = () => setDetailsOpen(false);
  useAndroidBackLayer(detailsOpen, panelRef, closeDetails);
  return (
    <tr
      onClick={detailsOpen ? undefined : openDetails}
      className={`tw-group tw-transition tw-duration-300 tw-ease-out hover:tw-bg-iron-900/70 ${
        detailsOpen ? "" : "tw-cursor-pointer"
      }`}
    >
      <td className="tw-w-px tw-whitespace-nowrap tw-px-4 tw-py-3 tw-text-center tw-align-baseline tw-text-sm tw-font-medium tw-text-iron-100">
        {predictedBlock.blockNumberIncludes}
      </td>
      <td className="tw-w-px tw-whitespace-nowrap tw-px-4 tw-py-3 tw-text-center tw-align-baseline tw-text-sm tw-font-medium tw-text-iron-100">
        {predictedBlock.count}
      </td>
      <td className="tw-w-full tw-whitespace-normal tw-break-words tw-px-4 tw-py-3 tw-text-left tw-text-sm tw-font-medium tw-text-iron-100">
        {predictedBlock.blockNumbers.join(", ")}
      </td>
      <td className="tw-w-px tw-px-2 tw-py-1 tw-text-center tw-align-middle">
        <button
          ref={buttonRef}
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            openDetails();
          }}
          aria-haspopup="dialog"
          aria-label={detailsLabel}
          className="tw-inline-flex tw-size-11 tw-items-center tw-justify-center tw-rounded-md tw-border-0 tw-bg-transparent tw-text-iron-400 tw-transition-colors group-hover:tw-text-iron-200 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300"
        >
          <FontAwesomeIcon
            aria-hidden="true"
            className="tw-text-iron-400 tw-transition-colors group-hover:tw-text-iron-200"
            icon={faMagnifyingGlass}
            height={18}
          />
        </button>
        {detailsOpen && (
          <Dialog
            aria-label={detailsLabel}
            open={detailsOpen}
            onClose={closeDetails}
            className="tailwind-scope tw-fixed tw-inset-0 tw-z-[1000]"
          >
            <div
              className="tw-fixed tw-inset-0 tw-bg-black/80"
              aria-hidden="true"
            />
            <div className="tw-fixed tw-inset-0 tw-flex tw-items-center tw-justify-center tw-p-4">
              <DialogPanel
                ref={panelRef}
                className="tw-relative tw-w-full tw-max-w-2xl tw-rounded-lg tw-bg-iron-900 tw-p-0 tw-shadow-xl"
              >
                <button
                  type="button"
                  data-autofocus
                  onClick={closeDetails}
                  aria-label={t(locale, "common.close")}
                  className="tw-absolute tw-right-3 tw-top-3 tw-inline-flex tw-size-11 tw-items-center tw-justify-center tw-rounded-md tw-border-0 tw-bg-iron-900 tw-p-1 tw-text-iron-300 tw-transition-colors hover:tw-text-iron-200 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-300"
                >
                  <XMarkIcon className="tw-h-5 tw-w-5" aria-hidden="true" />
                </button>
                <BlockPickerResultTableRowModal
                  predictedBlock={predictedBlock}
                />
              </DialogPanel>
            </div>
          </Dialog>
        )}
      </td>
    </tr>
  );
}
