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
 * license is permissive and applies everywhere. A license that doesn't
 * apply in some territories keeps the CIDs off the site whatever its
 * class, since the site can't reliably tell where a visitor is.
 */
export function aiPinnedOpen(entry: AiPinnedEntry): boolean {
  return entry.license.class === "permissive" && !entry.license.territories;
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
