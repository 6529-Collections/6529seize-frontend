import pinnedFile from "./content/pinned/pinned.json";

/**
 * The models 6529 has pinned on its IPFS origin for 6529 AI, for
 * /ai/models/pinned. scripts/ai-page/build-pinned-models.mjs writes
 * content/pinned/pinned.json and files.json from the public 6529-ai
 * repository at one commit, and they are replaced as a whole: the page
 * reads their format, `6529.io.ai-pinned-models.v1` and
 * `6529.io.ai-pinned-files.v1`, and nothing else.
 */

export type AiPinnedRoute =
  | "chat"
  | "embeddings"
  | "image"
  | "speechToText"
  | "textToSpeech";

/** Why the 6529 AI service doesn't serve an entry yet. */
export type AiPinnedCannotServe =
  | "pytorch"
  | "engine"
  | "noRoute"
  | "engineStops"
  | "macOnly";

export type AiPinnedEntry = {
  readonly name: string;
  readonly model: string;
  readonly publisher: string | null;
  readonly format: string;
  readonly quantization: string | null;
  readonly inputs: readonly string[];
  readonly outputs: readonly string[];
  readonly engines: readonly string[];
  readonly route: AiPinnedRoute | null;
  readonly cannotServe: AiPinnedCannotServe | null;
  readonly refusalsRemoved: boolean;
  readonly converted: boolean;
  readonly license: {
    readonly class: "permissive" | "conditional";
    readonly name: string | null;
    readonly url: string | null;
    readonly summary: string;
    /** Where the license doesn't apply, for serving or for pinning. */
    readonly territories: {
      readonly appliesTo: readonly string[];
      readonly excluded: readonly string[];
    } | null;
  };
  readonly bytes: number;
  readonly files: number;
  /** The whole folder, which entries sharing it each list only part of:
   * pinning the folder CID pins all of it. */
  readonly folderBytes: number;
  readonly folderFiles: number;
  readonly filesCid: string;
  readonly manifestCid: string;
  readonly hf: { readonly repo: string; readonly revision: string } | null;
};

/** A folder on the origin that no registry entry lists. */
export type AiPinnedOther = {
  readonly folder: string;
  readonly files: number;
  readonly bytes: number;
  readonly dirCid: string | null;
  readonly reason: "leftOut" | "notListed" | "partial";
};

export type AiPinnedSnapshot = {
  readonly schema: string;
  readonly source: {
    readonly repository: string;
    readonly commit: string;
    readonly date: string;
    readonly indexCid: string;
  };
  readonly origin: {
    readonly folders: number;
    readonly complete: number;
    readonly files: number;
    readonly bytes: number;
  };
  readonly entries: readonly AiPinnedEntry[];
  readonly other: readonly AiPinnedOther[];
};

/** One file of an entry: path, role, bytes and CID. */
export type AiPinnedFile = readonly [string, string, number, string];

export function getAiPinnedSnapshot(): AiPinnedSnapshot {
  return pinnedFile as unknown as AiPinnedSnapshot;
}

/** Whether 6529 AI serves the entry somewhere: a Mac-only model counts. */
function aiPinnedServes(entry: AiPinnedEntry): boolean {
  return entry.cannotServe === null || entry.cannotServe === "macOnly";
}

/**
 * Whether the page may show an entry's CIDs with no question asked: its
 * license is permissive and applies everywhere. An entry whose license
 * doesn't apply in some territories is never open: its row asks the files
 * route, which offers it only by the visitor's country.
 */
export function aiPinnedOpen(entry: AiPinnedEntry): boolean {
  return entry.license.class === "permissive" && !entry.license.territories;
}

/**
 * @api The European Union's 27 member states, as ISO 3166-1 alpha-2 codes.
 * Tests read it.
 */
export const AI_PINNED_EU = [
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
] as const;

/**
 * Places a license's territory may cover that geolocation codes on their
 * own. A license excluding the EU, the US or GB is refused in these too, so
 * the site fails closed wherever any part of that territory might apply.
 * @api Tests read it.
 */
export const AI_PINNED_TERRITORY_PARTS: ReadonlyMap<string, readonly string[]> =
  new Map([
    // The EU's outermost regions and Åland, which ISO 3166-1 codes apart
    // from their member states.
    ["EU", [...AI_PINNED_EU, "RE", "GP", "MQ", "GF", "YT", "MF", "AX"]],
    // US territories with codes of their own.
    ["US", ["US", "PR", "GU", "VI", "AS", "MP", "UM"]],
    // Gibraltar and the Crown Dependencies.
    ["GB", ["GB", "GI", "JE", "GG", "IM"]],
  ]);

// Codes a geolocation service gives when it can't name a country: unknown,
// anonymous proxies, satellite links, Tor exits, and region blocks.
const NOT_A_COUNTRY = new Set(["XX", "ZZ", "A1", "A2", "O1", "T1", "EU", "AP"]);

/** The visitor's country from CloudFront's header, or null if unknown. */
export function aiPinnedViewerCountry(header: string | null): string | null {
  const code = header?.trim().toUpperCase() ?? "";
  return /^[A-Z]{2}$/.test(code) && !NOT_A_COUNTRY.has(code) ? code : null;
}

/**
 * Whether an entry's license applies in the visitor's country. An entry
 * with no territory limit applies everywhere. One with a limit applies
 * only in a known country outside its excluded list, in which "EU", "US"
 * and "GB" stand for every code in AI_PINNED_TERRITORY_PARTS. An unknown
 * country is refused.
 */
export function aiPinnedCountryAllows(
  entry: AiPinnedEntry,
  country: string | null
): boolean {
  const territories = entry.license.territories;
  if (!territories) {
    return true;
  }
  if (!country) {
    return false;
  }
  return aiPinnedExcludedBy(entry, country) === null;
}

function aiPinnedExcludedBy(
  entry: AiPinnedEntry,
  country: string
): string | null {
  return (
    entry.license.territories?.excluded.find((code) =>
      (AI_PINNED_TERRITORY_PARTS.get(code) ?? [code]).includes(country)
    ) ?? null
  );
}

/**
 * The excluded group the site counts the visitor's country with, when the
 * country is one of its other parts, such as "GB" for Jersey or "EU" for
 * Réunion. Null for a country the group plainly names: GB itself, the US
 * itself, or an EU member state.
 */
export function aiPinnedCountedWith(
  entry: AiPinnedEntry,
  country: string | null
): string | null {
  const by = country ? aiPinnedExcludedBy(entry, country) : null;
  if (!country || !by) {
    return null;
  }
  const named =
    by === "EU"
      ? (AI_PINNED_EU as readonly string[]).includes(country)
      : by === country;
  return named ? null : by;
}

export function getAiPinnedCounts(snapshot: AiPinnedSnapshot) {
  const { entries } = snapshot;
  return {
    entries: entries.length,
    serves: entries.filter(aiPinnedServes).length,
    conditional: entries.filter((e) => e.license.class === "conditional")
      .length,
    notServed: entries.filter((e) => !aiPinnedServes(e)).length,
    pytorch: entries.filter((e) => e.cannotServe === "pytorch").length,
    noRoute: entries.filter((e) => e.cannotServe === "noRoute").length,
    engineStops: entries.filter((e) => e.cannotServe === "engineStops").length,
    refusalsRemoved: entries.filter((e) => e.refusalsRemoved).length,
    /** Entries whose license doesn't apply in some territories. */
    limited: entries.filter((e) => e.license.territories).length,
  };
}

/** An entry's name in the URL of its file list. */
const ENTRY_NAME = /^[a-z0-9][a-z0-9._-]{0,127}$/;

export function isAiPinnedEntryName(name: string): boolean {
  return ENTRY_NAME.test(name);
}
