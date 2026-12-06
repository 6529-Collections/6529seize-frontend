/**
 * The longest record name a card or work header shows before it is cut with an
 * ellipsis. Longer names stay whole on the work's "About this work" facts.
 */
const RECORD_NAME_MAX = 40;

// Control characters, and the bidirectional overrides and isolates that could
// make a name appear to read differently from what the record holds.
const HIDDEN = new RegExp(
  "[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]",
  "g"
);

/**
 * The artist name a work's record declares, made safe to show on one line:
 * hidden and direction-changing characters removed, runs of white space
 * collapsed, and cut to RECORD_NAME_MAX characters (by code point, so no
 * character is split). Null when nothing printable is left.
 */
export function cleanRecordName(
  name: string | null | undefined
): string | null {
  if (!name) return null;
  const flat = name.replace(/\s+/g, " ").replace(HIDDEN, "").replace(/ {2,}/g, " ").trim();
  if (flat.length === 0) return null;
  const chars = Array.from(flat);
  return chars.length <= RECORD_NAME_MAX
    ? flat
    : `${chars
        .slice(0, RECORD_NAME_MAX - 1)
        .join("")
        .trimEnd()}…`;
}

export type ArtistLine =
  /** The artist account's 6529 profile handle. */
  | { readonly kind: "handle"; readonly handle: string }
  /** The record's name, always shown with the address: a record name is declared, not verified. */
  | {
      readonly kind: "recordName";
      readonly name: string;
      readonly address: string;
    }
  /** The address alone (or the ENS name the site already shows for it). */
  | { readonly kind: "address"; readonly address: string };

/**
 * Which name an artist line shows: the 6529 profile handle if the account has
 * one; else the work record's artist name with the address beside it; else the
 * address alone. A record name is never shown without the address.
 */
export function artistLineOf(args: {
  readonly handle: string | null;
  readonly recordName: string | null | undefined;
  readonly address: string;
}): ArtistLine {
  const handle = args.handle?.trim();
  if (handle) return { kind: "handle", handle };
  const name = cleanRecordName(args.recordName);
  if (name) return { kind: "recordName", name, address: args.address };
  return { kind: "address", address: args.address };
}
