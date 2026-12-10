"use client";

import { useState } from "react";

import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/desktop-copy-link";

const BUTTON_CLASS =
  "tw-min-h-11 tw-rounded-lg tw-border tw-border-solid tw-border-iron-600 tw-bg-transparent tw-px-4 tw-py-2 tw-font-semibold tw-text-white focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400";
const REGION_CLASS = "tw-block tw-text-sm tw-text-iron-200 empty:tw-hidden";

/** Copies the sign-in link. Rejects with no link or no clipboard. */
async function copyLink(link: string | undefined): Promise<void> {
  if (!link) throw new Error("No sign-in link");
  // Missing outside a secure context, whatever the DOM types say.
  await navigator.clipboard.writeText(link);
}

/**
 * "Copy link for another browser" while 6529 Desktop waits for a browser
 * sign-in: it copies the page the default browser was sent to, for a wallet
 * in another browser. It loads with the dialog, which loads only when 6529
 * Desktop opens it. The result is said in its own live regions, after the
 * dialog's instruction, which stays.
 */
export default function DesktopCopyLink({
  locale,
  getLink,
}: {
  readonly locale: SupportedLocale;
  /** The waiting request's link; undefined once it ended. */
  readonly getLink: () => string | undefined;
}) {
  // The last result (null: none yet).
  const [copied, setCopied] = useState<boolean | null>(null);

  const copy = () => {
    const link = getLink();
    // A copy that settles after the wait ended or a new request began
    // belongs to the earlier wait, and is ignored, as a stale start is.
    const settle = (ok: boolean) => {
      if (getLink() === link) setCopied(ok);
    };
    copyLink(link)
      .then(() => settle(true))
      .catch(() => settle(false));
  };

  return (
    <>
      {/* Both regions are here from the start; only their text changes. */}
      <output aria-live="polite" className={REGION_CLASS}>
        {copied ? t(locale, "desktopCopyLink.copied") : null}
      </output>
      <div role="alert" className={REGION_CLASS}>
        {copied === false ? t(locale, "desktopCopyLink.failed") : null}
      </div>
      <button type="button" className={BUTTON_CLASS} onClick={copy}>
        {t(locale, "desktopCopyLink.button")}
      </button>
    </>
  );
}
