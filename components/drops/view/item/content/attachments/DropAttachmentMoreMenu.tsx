"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import CommonDropdownItemsDefaultWrapper from "@/components/utils/select/dropdown/CommonDropdownItemsDefaultWrapper";
import { t } from "@/i18n/messages";
import {
  ArrowDownTrayIcon,
  EllipsisHorizontalIcon,
  LinkIcon,
  ShareIcon,
  ShieldCheckIcon,
} from "@heroicons/react/24/outline";
import clsx from "clsx";
import type { RefObject } from "react";
import { ATTACHMENT_LOCALE } from "./DropAttachmentDisplay.view";

export function AttachmentMoreMenu({
  isOpen,
  hasDetails,
  isDetailsOpen,
  viewDetailsLabel,
  hideDetailsLabel,
  copiedLink,
  isDownloading,
  downloadLabel,
  shareLabel,
  buttonRef,
  onToggle,
  onToggleDetails,
  onCopyLink,
  onDownload,
  onShare,
}: {
  readonly isOpen: boolean;
  readonly hasDetails: boolean;
  readonly isDetailsOpen: boolean;
  readonly viewDetailsLabel: string;
  readonly hideDetailsLabel: string;
  readonly copiedLink: boolean;
  readonly isDownloading: boolean;
  readonly downloadLabel: string;
  readonly shareLabel: string;
  readonly buttonRef: RefObject<HTMLButtonElement | null>;
  readonly onToggle: () => void;
  readonly onToggleDetails: () => void;
  readonly onCopyLink: () => void;
  readonly onDownload: () => void;
  /** Opens the share panel in phone apps whose download saves the file. */
  readonly onShare?: (() => void) | undefined;
}) {
  const locale = useBrowserLocale();
  const getMenuItemClassName = (active = false) =>
    clsx(
      "tw-flex tw-w-full tw-cursor-pointer tw-items-center tw-gap-x-3 tw-rounded-lg tw-border-0 tw-bg-transparent tw-px-3 tw-py-2 tw-text-left tw-transition-colors tw-duration-200 desktop-hover:hover:tw-bg-iron-800",
      active
        ? "tw-text-primary-300 desktop-hover:hover:tw-text-primary-300"
        : "tw-text-iron-300 desktop-hover:hover:tw-text-iron-300"
    );

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={onToggle}
        aria-label={t(locale, "drop.attachments.options")}
        title={t(locale, "common.more")}
        className="tw-inline-flex tw-size-8 tw-items-center tw-justify-center tw-rounded-md tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-800 tw-text-iron-100 tw-transition desktop-hover:hover:tw-bg-iron-700"
      >
        <EllipsisHorizontalIcon className="tw-size-4" aria-hidden="true" />
      </button>
      <CommonDropdownItemsDefaultWrapper
        isOpen={isOpen}
        setOpen={(open) => {
          if (!open && isOpen) {
            onToggle();
          }
        }}
        buttonRef={buttonRef}
      >
        <li className="tw-list-none">
          <div className="tw-flex tw-flex-col tw-gap-y-1 tw-py-1">
            {hasDetails && (
              <button
                type="button"
                onClick={onToggleDetails}
                className={getMenuItemClassName()}
              >
                <ShieldCheckIcon
                  className="tw-size-4 tw-flex-shrink-0"
                  aria-hidden="true"
                />
                <span className="tw-text-sm tw-font-medium">
                  {isDetailsOpen ? hideDetailsLabel : viewDetailsLabel}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={onCopyLink}
              className={getMenuItemClassName(copiedLink)}
            >
              <LinkIcon
                className="tw-size-4 tw-flex-shrink-0"
                aria-hidden="true"
              />
              <span className="tw-text-sm tw-font-medium">
                {copiedLink
                  ? t(locale, "common.copied")
                  : t(locale, "common.copyLink")}
              </span>
            </button>
            <button
              type="button"
              onClick={onDownload}
              disabled={isDownloading}
              className={getMenuItemClassName()}
            >
              <ArrowDownTrayIcon
                className="tw-size-4 tw-flex-shrink-0"
                aria-hidden="true"
              />
              <span className="tw-text-sm tw-font-medium">
                {isDownloading
                  ? t(ATTACHMENT_LOCALE, "media.downloading")
                  : downloadLabel}
              </span>
            </button>
            {onShare && (
              <button
                type="button"
                onClick={onShare}
                disabled={isDownloading}
                className={getMenuItemClassName()}
              >
                <ShareIcon
                  className="tw-size-4 tw-flex-shrink-0"
                  aria-hidden="true"
                />
                <span className="tw-text-sm tw-font-medium">{shareLabel}</span>
              </button>
            )}
          </div>
        </li>
      </CommonDropdownItemsDefaultWrapper>
    </>
  );
}
