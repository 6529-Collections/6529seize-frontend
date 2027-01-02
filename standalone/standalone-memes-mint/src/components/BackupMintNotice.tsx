import { t } from "@/i18n/messages";

const MAIN_SITE = "6529.io";
const MAIN_MINT_URL = `https://${MAIN_SITE}/the-memes/mint`;
// The static export is built in en-US (see i18n/messages/standalone-mint.ts).
const LOCALE = "en-US";

/**
 * Shown at the top of the standalone mint page: it is a backup for when
 * 6529.io is unavailable, and the main mint page is the normal way to mint.
 */
export default function BackupMintNotice() {
  return (
    <aside
      aria-label={t(LOCALE, "standaloneMint.backupNotice.landmarkLabel")}
      lang={LOCALE}
      className="tailwind-scope tw-border-b tw-border-solid tw-border-x-0 tw-border-t-0 tw-border-iron-700/60 tw-bg-[#16130b] tw-px-4 tw-py-3 tw-text-sm tw-text-iron-200"
    >
      <div className="tw-mx-auto tw-flex tw-max-w-5xl tw-flex-col tw-items-start tw-gap-2 sm:tw-flex-row sm:tw-items-center sm:tw-justify-between">
        <p className="tw-mb-0 tw-leading-relaxed">
          <strong className="tw-font-semibold tw-text-iron-50">
            {t(LOCALE, "standaloneMint.backupNotice.heading")}
          </strong>{" "}
          {t(LOCALE, "standaloneMint.backupNotice.body", { site: MAIN_SITE })}
        </p>
        <a
          href={MAIN_MINT_URL}
          className="tw-inline-flex tw-min-h-10 tw-shrink-0 tw-items-center tw-rounded-lg tw-bg-iron-50 tw-px-3 tw-font-semibold tw-text-iron-950 tw-no-underline hover:tw-bg-iron-200 focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-[#00f0ff]/60"
        >
          {t(LOCALE, "standaloneMint.backupNotice.mainMintLink", {
            site: MAIN_SITE,
          })}
        </a>
      </div>
    </aside>
  );
}
