/**
 * The two gates before a model's CIDs on /ai/models/pinned: a conditional
 * license is accepted first, and a model whose license doesn't apply in
 * some territories stays hidden there, or wherever the site's country
 * check can't tell where the visitor is.
 */

export type AiPinnedGateRow = {
  readonly license: string;
  /** Where the license doesn't apply, in words, or null. */
  readonly territories: string | null;
};

export type AiPinnedAcceptText = {
  readonly title: string;
  /** "… the {license} …". */
  readonly body: string;
  /** "… {territories} …". */
  readonly territories: string;
  readonly button: string;
  readonly short: string;
};

export type AiPinnedGeoText = {
  /** "… {license} … {territories} …". */
  readonly blocked: string;
  readonly unknown: string;
  readonly pending: string;
  readonly short: string;
};

/** Fills "{name}" slots in a string the server rendered. */
export const fill = (template: string, values: Record<string, string>) =>
  template.replace(/\{(\w+)\}/g, (all, key: string) => values[key] ?? all);

/** The EU's member states, for a license that doesn't apply in the EU. */
const EU = new Set([
  "AT",
  "BE",
  "BG",
  "HR",
  "CY",
  "CZ",
  "DK",
  "EE",
  "FI",
  "FR",
  "DE",
  "GR",
  "HU",
  "IE",
  "IT",
  "LV",
  "LT",
  "LU",
  "MT",
  "NL",
  "PL",
  "PT",
  "RO",
  "SK",
  "SI",
  "ES",
  "SE",
]);

/** Where the visitor is, as far as the site's country check tells. */
export type Place = "pending" | "unknown" | "excluded" | "allowed";

export function placeFor(
  excluded: readonly string[],
  country: string,
  pending: boolean
): Place {
  if (excluded.length === 0) return "allowed";
  if (pending) return "pending";
  const code = country.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) return "unknown";
  const out = excluded.some(
    (zone) => zone === code || (zone === "EU" && EU.has(code))
  );
  return out ? "excluded" : "allowed";
}

export function AcceptLicense({
  row,
  onAccept,
  text,
}: {
  readonly row: AiPinnedGateRow;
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
      {row.territories && (
        <p className="tw-m-0 tw-text-sm tw-font-medium tw-leading-6 tw-text-rose-200">
          {fill(text.territories, { territories: row.territories })}
        </p>
      )}
      <div>
        <button
          type="button"
          onClick={onAccept}
          className="tw-inline-flex tw-min-h-11 tw-items-center tw-rounded-lg tw-border tw-border-solid tw-border-amber-300/50 tw-bg-amber-300/10 tw-px-3.5 tw-text-sm tw-font-semibold tw-text-amber-100 tw-transition hover:tw-bg-amber-300/20 focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-amber-300 sm:tw-min-h-9"
        >
          {text.button}
        </button>
      </div>
    </div>
  );
}

export function GeoBlocked({
  row,
  place,
  text,
}: {
  readonly row: AiPinnedGateRow;
  readonly place: Place;
  readonly text: AiPinnedGeoText;
}) {
  const words = { license: row.license, territories: row.territories ?? "" };
  let line = text.pending;
  if (place === "excluded") line = fill(text.blocked, words);
  if (place === "unknown") line = fill(text.unknown, words);
  return (
    <p
      role="status"
      className="tw-m-0 tw-rounded-lg tw-border tw-border-solid tw-border-rose-400/30 tw-bg-rose-400/[0.06] tw-p-4 tw-text-sm tw-leading-6 tw-text-rose-100"
    >
      {line}
    </p>
  );
}
