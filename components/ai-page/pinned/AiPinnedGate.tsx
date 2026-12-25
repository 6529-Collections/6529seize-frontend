import { useCallback, useRef, useState, type ReactNode } from "react";

import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";

/**
 * What a conditional entry's row on /ai/models/pinned shows in place of its
 * CIDs: the license to accept first, or, for a license that doesn't apply
 * in the visitor's country, why the site doesn't offer them there.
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

/** A territory-limited entry's country check. */
export type AiPinnedWhereText = {
  readonly short: string;
  /** The button that checks again after a failed check. */
  readonly retry: string;
  readonly checking: string;
  /** "… {country} …". */
  readonly here: string;
};

export type AiPinnedGateText = {
  readonly locale?: MessageLocale;
  readonly accept: AiPinnedAcceptText;
  readonly notOffered: AiPinnedNotOfferedText;
  readonly where: AiPinnedWhereText;
};

export type AiPinnedNotOfferedText = {
  /** "… {territories} … {country} …". */
  readonly body: string;
  /** "… {territories} …", when the country is unknown. */
  readonly unknown: string;
  /** "… {country} … {group}.", for a country counted with a group. */
  readonly counted: string;
  /** Each excluded group's words, such as "the United Kingdom". */
  readonly groups: Readonly<Record<string, string>>;
  /** When the country check itself failed. */
  readonly failed: string;
  readonly hf: string;
  readonly short: string;
};

/** A territory-limited entry: whether its license applies where the files
 * route places the visitor, by CloudFront's country header. */
export type AiPinnedWhere =
  | "checking"
  | "failed"
  | {
      readonly allowed: boolean;
      readonly country: string | null;
      /** The excluded group the site counts the country with, or null. */
      readonly countedWith: string | null;
    };

const REGIONS = new Intl.DisplayNames([DEFAULT_LOCALE], { type: "region" });

// Codes whose English name takes "the" after "in" or "counts", such as
// "the United States" and "the Isle of Man".
const WITH_THE = new Set([
  "US",
  "GB",
  "NL",
  "AE",
  "BS",
  "PH",
  "MV",
  "KM",
  "SC",
  "GM",
  "CF",
  "DO",
  "KY",
  "VG",
  "VI",
  "FK",
  "FO",
  "MH",
  "SB",
  "TC",
  "MP",
  "UM",
  "IM",
  "AX",
  "CC",
  "CK",
  "PN",
  "TF",
  "HM",
  "IO",
  "BQ",
  "PS",
]);

/**
 * @api A country's name for the middle of a sentence, or null for none.
 * Tests read it.
 */
export function aiPinnedCountryWords(
  code: string | null,
  locale: MessageLocale = DEFAULT_LOCALE
): string | null {
  if (!code) {
    return null;
  }
  let name: string;
  try {
    const regions =
      locale === DEFAULT_LOCALE
        ? REGIONS
        : new Intl.DisplayNames([locale], { type: "region" });
    name = regions.of(code) ?? code;
  } catch {
    return code;
  }
  return locale.startsWith("en-") && WITH_THE.has(code) && name !== code
    ? `the ${name}`
    : name;
}

/** Fills "{name}" slots in a string the server rendered. */
export const fill = (template: string, values: Record<string, string>) =>
  template.replace(/\{(\w+)\}/g, (all, key: string) => values[key] ?? all);

const BUTTON =
  "tw-inline-flex tw-min-h-11 tw-items-center tw-rounded-lg tw-border tw-border-solid tw-border-amber-300/50 tw-bg-amber-300/10 tw-px-3.5 tw-text-sm tw-font-semibold tw-text-amber-100 tw-transition hover:tw-bg-amber-300/20 focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-amber-300 disabled:tw-cursor-wait disabled:tw-opacity-60 sm:tw-min-h-9";

function AcceptLicense({
  row,
  state,
  onAccept,
  text,
  note,
}: {
  readonly row: AiPinnedGateRow;
  /** "loading" while the CIDs come, "failed" when they didn't. */
  readonly state: "idle" | "loading" | "failed";
  readonly onAccept: () => void;
  readonly text: AiPinnedAcceptText;
  /** A line under the body, such as where the visitor is. */
  readonly note?: string | undefined;
}) {
  return (
    <div className="tw-flex tw-flex-col tw-gap-3 tw-rounded-lg tw-border tw-border-solid tw-border-amber-400/30 tw-bg-amber-400/[0.06] tw-p-4">
      <h3 className="tw-m-0 tw-text-sm tw-font-semibold tw-text-iron-50">
        {text.title}
      </h3>
      <p className="tw-m-0 tw-text-sm tw-leading-6 tw-text-iron-200">
        {fill(text.body, { license: row.license })}
      </p>
      {note && (
        <p className="tw-m-0 tw-text-sm tw-leading-6 tw-text-iron-300">
          {note}
        </p>
      )}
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
          <output className="tw-text-sm tw-text-iron-300">
            {text.loading}
          </output>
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

function NotOffered({
  row,
  country,
  countedWith,
  text,
  linkClass,
}: {
  readonly row: AiPinnedGateRow;
  /** The visitor's country in words, or null if unknown. */
  readonly country: string | null;
  /** The excluded group the site counts the country with, or null. */
  readonly countedWith: string | null;
  readonly text: AiPinnedNotOfferedText;
  readonly linkClass: string;
}) {
  return (
    <div className="tw-flex tw-flex-col tw-gap-2 tw-rounded-lg tw-border tw-border-solid tw-border-rose-400/30 tw-bg-rose-400/[0.06] tw-p-4 tw-text-sm tw-leading-6 tw-text-rose-100">
      <p className="tw-m-0">
        {fill(country ? text.body : text.unknown, {
          territories: row.territories ?? "",
          country: country ?? "",
        })}
      </p>
      {country && countedWith && (
        <p className="tw-m-0">
          {fill(text.counted, {
            country,
            group: text.groups[countedWith] ?? countedWith,
          })}
        </p>
      )}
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

/** The short words in a closed row's CID cells, and whether they refuse. */
export function aiPinnedGateLabel(
  row: Pick<AiPinnedGateRow, "territories">,
  where: AiPinnedWhere | undefined,
  text: AiPinnedGateText
): { readonly label: string; readonly refused: boolean } {
  if (!row.territories) {
    return { label: text.accept.short, refused: false };
  }
  if (typeof where !== "object") {
    return { label: text.where.short, refused: false };
  }
  return where.allowed
    ? { label: text.accept.short, refused: false }
    : { label: text.notOffered.short, refused: true };
}

/**
 * A closed entry's gate: for a territory-limited one, the country check
 * first, then the license to accept where it applies.
 */
export function Gate({
  row,
  state,
  where,
  onAccept,
  onCheck,
  text,
  linkClass,
}: {
  readonly row: AiPinnedGateRow;
  /** The files route's progress, or anything else once loaded. */
  readonly state: unknown;
  readonly where: AiPinnedWhere | undefined;
  readonly onAccept: () => void;
  /** Checks the country again. */
  readonly onCheck: () => void;
  readonly text: AiPinnedGateText;
  readonly linkClass: string;
}) {
  // A territory-limited gate keeps one focusable wrapper through the
  // check, so "Check again" can hand focus to it before it unmounts.
  const region = useRef<HTMLDivElement>(null);
  const retry = () => {
    region.current?.focus();
    onCheck();
  };
  let accept: "idle" | "loading" | "failed" = "idle";
  if (state === "loading" || state === "failed") {
    accept = state;
  }
  if (!row.territories) {
    return (
      <AcceptLicense
        row={row}
        state={accept}
        onAccept={onAccept}
        text={text.accept}
      />
    );
  }
  let body: ReactNode;
  if (where === undefined || where === "checking") {
    body = (
      <output className="tw-text-sm tw-text-iron-300">
        {text.where.checking}
      </output>
    );
  } else if (where === "failed") {
    body = (
      <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-3">
        <p role="alert" className="tw-m-0 tw-text-sm tw-text-rose-300">
          {text.notOffered.failed}
        </p>
        <button type="button" onClick={retry} className={BUTTON}>
          {text.where.retry}
        </button>
      </div>
    );
  } else {
    const country = aiPinnedCountryWords(where.country, text.locale);
    body = where.allowed ? (
      <AcceptLicense
        row={row}
        state={accept}
        onAccept={onAccept}
        text={text.accept}
        note={fill(text.where.here, { country: country ?? "" })}
      />
    ) : (
      <NotOffered
        row={row}
        country={country}
        countedWith={where.countedWith}
        text={text.notOffered}
        linkClass={linkClass}
      />
    );
  }
  return (
    <div ref={region} tabIndex={-1} className="focus:tw-outline-none">
      {body}
    </div>
  );
}

/**
 * Each opened territory-limited entry's country check, and the call that
 * starts one. The files route's GET answers 403 where the license applies
 * (accept it first) and 451 where it doesn't, with the country either way.
 */
export function useAiPinnedWhere(): readonly [
  Readonly<Record<string, AiPinnedWhere>>,
  (name: string) => Promise<void>,
] {
  const [where, setWhere] = useState<Readonly<Record<string, AiPinnedWhere>>>(
    {}
  );
  const check = useCallback(async (name: string) => {
    setWhere((now) => ({ ...now, [name]: "checking" }));
    try {
      const response = await fetch(
        `/ai/models/pinned/files/${encodeURIComponent(name)}`
      );
      if (response.status !== 403 && response.status !== 451) {
        throw new Error(String(response.status));
      }
      const body = (await response.json()) as {
        country?: unknown;
        countedWith?: unknown;
      };
      const country = typeof body.country === "string" ? body.country : null;
      const countedWith =
        typeof body.countedWith === "string" ? body.countedWith : null;
      setWhere((now) => ({
        ...now,
        [name]: { allowed: response.status === 403, country, countedWith },
      }));
    } catch {
      setWhere((now) => ({ ...now, [name]: "failed" }));
    }
  }, []);

  return [where, check] as const;
}
