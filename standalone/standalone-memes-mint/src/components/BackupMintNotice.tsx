const MAIN_MINT_URL = "https://6529.io/the-memes/mint";

/**
 * Shown at the top of the standalone mint page: it is a backup for when
 * 6529.io is unavailable, and the main mint page is the normal way to mint.
 */
export default function BackupMintNotice() {
  return (
    <aside
      aria-label="Backup mint page"
      className="tailwind-scope tw-border-b tw-border-solid tw-border-x-0 tw-border-t-0 tw-border-iron-700/60 tw-bg-[#16130b] tw-px-4 tw-py-3 tw-text-sm tw-text-iron-200"
    >
      <div className="tw-mx-auto tw-flex tw-max-w-5xl tw-flex-col tw-items-start tw-gap-2 sm:tw-flex-row sm:tw-items-center sm:tw-justify-between">
        <p className="tw-mb-0 tw-leading-relaxed">
          <strong className="tw-font-semibold tw-text-iron-50">
            This is the backup mint page for The Memes.
          </strong>{" "}
          Mint here only if 6529.io is unavailable. The main mint page is on
          6529.io.
        </p>
        <a
          href={MAIN_MINT_URL}
          className="tw-inline-flex tw-min-h-10 tw-shrink-0 tw-items-center tw-rounded-lg tw-bg-iron-50 tw-px-3 tw-font-semibold tw-text-iron-950 tw-no-underline hover:tw-bg-iron-200 focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-[#00f0ff]/60"
        >
          Go to the main mint page on 6529.io
        </a>
      </div>
    </aside>
  );
}
