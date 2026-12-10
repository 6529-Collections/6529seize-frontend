/**
 * What a conditional entry's row on /ai/models/pinned shows in place of its
 * CIDs: the license to accept first, or, for a license that doesn't apply
 * in some territories, why the site doesn't offer them at all.
 */

type AiPinnedGateRow = {
  readonly license: string;
  /** Where the license doesn't apply, in words, or null. */
  readonly territories: string | null;
  readonly sourceUrl: string | null;
};

export type AiPinnedAcceptText = {
  readonly title: string;
  /** "Its license is {license} …". */
  readonly body: string;
  readonly button: string;
  readonly short: string;
  readonly loading: string;
  readonly failed: string;
};

export type AiPinnedNotOfferedText = {
  /** "… {territories} …". */
  readonly body: string;
  readonly hf: string;
  readonly short: string;
};

/** Fills "{name}" slots in a string the server rendered. */
export const fill = (template: string, values: Record<string, string>) =>
  template.replace(/\{(\w+)\}/g, (all, key: string) => values[key] ?? all);

const BUTTON =
  "tw-inline-flex tw-min-h-11 tw-items-center tw-rounded-lg tw-border tw-border-solid tw-border-amber-300/50 tw-bg-amber-300/10 tw-px-3.5 tw-text-sm tw-font-semibold tw-text-amber-100 tw-transition hover:tw-bg-amber-300/20 focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-amber-300 disabled:tw-cursor-wait disabled:tw-opacity-60 sm:tw-min-h-9";

export function AcceptLicense({
  row,
  state,
  onAccept,
  text,
}: {
  readonly row: AiPinnedGateRow;
  /** "loading" while the CIDs come, "failed" when they didn't. */
  readonly state: "idle" | "loading" | "failed";
  readonly onAccept: () => void;
  readonly text: AiPinnedAcceptText;
}) {
  return (
    <div className="tw-flex tw-flex-col tw-gap-3 tw-rounded-lg tw-border tw-border-solid tw-border-amber-400/30 tw-bg-amber-400/[0.06] tw-p-4">
      <h3 className="tw-m-0 tw-text-sm tw-font-semibold tw-text-iron-50">
        {text.title}
      </h3>
      <p className="tw-m-0 tw-text-sm tw-leading-6 tw-text-iron-200">
        {fill(text.body, { license: row.license })}
      </p>
      <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-3">
        <button
          type="button"
          onClick={onAccept}
          disabled={state === "loading"}
          className={BUTTON}
        >
          {text.button}
        </button>
        {state === "loading" && (
          <span role="status" className="tw-text-sm tw-text-iron-300">
            {text.loading}
          </span>
        )}
        {state === "failed" && (
          <span role="alert" className="tw-text-sm tw-text-rose-300">
            {text.failed}
          </span>
        )}
      </div>
    </div>
  );
}

export function NotOffered({
  row,
  text,
  linkClass,
}: {
  readonly row: AiPinnedGateRow;
  readonly text: AiPinnedNotOfferedText;
  readonly linkClass: string;
}) {
  return (
    <div className="tw-flex tw-flex-col tw-gap-2 tw-rounded-lg tw-border tw-border-solid tw-border-rose-400/30 tw-bg-rose-400/[0.06] tw-p-4 tw-text-sm tw-leading-6 tw-text-rose-100">
      <p className="tw-m-0">
        {fill(text.body, { territories: row.territories ?? "" })}
      </p>
      {row.sourceUrl && (
        <p className="tw-m-0">
          <a
            href={row.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={linkClass}
          >
            {text.hf}
          </a>
        </p>
      )}
    </div>
  );
}
