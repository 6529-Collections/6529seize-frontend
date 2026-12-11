import filesFile from "@/lib/ai-page/content/pinned/files.json";
import {
  aiPinnedCountryAllows,
  aiPinnedCountedWith,
  aiPinnedViewerCountry,
  getAiPinnedSnapshot,
  isAiPinnedEntryName,
  type AiPinnedEntry,
  type AiPinnedFile,
} from "@/lib/ai-page/pinned";

type FilesFile = {
  readonly files: Readonly<Record<string, readonly AiPinnedFile[]>>;
};

const FILES = (filesFile as unknown as FilesFile).files;
const ENTRIES: ReadonlyMap<string, AiPinnedEntry> = new Map(
  getAiPinnedSnapshot().entries.map((entry) => [entry.name, entry])
);

const PUBLIC = "public, max-age=3600, stale-while-revalidate=86400";
const PRIVATE = "private, no-store";
const SEND_ACCEPT = 'send {"accept": true}';
// CloudFront sets it from the visitor's network address, on this route only.
const COUNTRY_HEADER = "CloudFront-Viewer-Country";

// One pinned entry's two CIDs and files, for the row of /ai/models/pinned
// that opens. Answered per request: building all 297 at build time would
// put the build over its prerendered-route budget.
//
// - An entry under a permissive license: GET, cacheable.
// - An entry under a conditional license: POST {"accept": true}, which the
//   row's "I accept the license" button sends. GET is refused, and nothing
//   about it is cached. This is a notice, not access control: the registry
//   index on IPFS lists every entry's CIDs.
// - An entry whose license doesn't apply in some territories: like a
//   conditional one, but only where CloudFront's country header names a
//   country the license applies in. With no header, an unknown country or
//   an excluded one, it's refused with 451. The answer varies by country
//   and is never cached.

type Found = {
  readonly entry: AiPinnedEntry;
  readonly files: readonly AiPinnedFile[];
};

function lookup(name: string): Found | null {
  if (!isAiPinnedEntryName(name) || !Object.hasOwn(FILES, name)) {
    return null;
  }
  const entry = ENTRIES.get(name);
  const files = FILES[name];
  return entry && files ? { entry, files } : null;
}

function answer(
  { entry, files }: Found,
  headers: Record<string, string>
): Response {
  return Response.json(
    {
      name: entry.name,
      filesCid: entry.filesCid,
      manifestCid: entry.manifestCid,
      files,
    },
    { headers }
  );
}

function refuse(status: number, error: string): Response {
  return Response.json(
    { error },
    { status, headers: { "Cache-Control": PRIVATE } }
  );
}

/** For a territory-limited entry: the answer depends on the country. */
const BY_COUNTRY = { "Cache-Control": PRIVATE, Vary: COUNTRY_HEADER };

function countryOf(request: Request): string | null {
  return aiPinnedViewerCountry(request.headers.get(COUNTRY_HEADER));
}

/** 451 with the country, and the group the site counts it with when the
 * group doesn't plainly name it, such as "GB" for Jersey. */
function notHere(entry: AiPinnedEntry, country: string | null): Response {
  const countedWith = aiPinnedCountedWith(entry, country);
  return Response.json(
    {
      error: "not licensed where you are",
      country,
      ...(countedWith ? { countedWith } : {}),
    },
    { status: 451, headers: BY_COUNTRY }
  );
}

function accepted(body: unknown): boolean {
  return (
    typeof body === "object" &&
    body !== null &&
    (body as { accept?: unknown }).accept === true
  );
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ name: string }> }
): Promise<Response> {
  const found = lookup((await params).name);
  if (!found) {
    return refuse(404, "not found");
  }
  if (found.entry.license.territories) {
    // The row asks this first, to know whether to offer the license.
    const country = countryOf(request);
    if (!aiPinnedCountryAllows(found.entry, country)) {
      return notHere(found.entry, country);
    }
    return Response.json(
      { error: "accept the license first", country },
      { status: 403, headers: BY_COUNTRY }
    );
  }
  if (found.entry.license.class !== "permissive") {
    return refuse(403, "accept the license first");
  }
  return answer(found, { "Cache-Control": PUBLIC });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ name: string }> }
): Promise<Response> {
  const found = lookup((await params).name);
  if (!found) {
    return refuse(404, "not found");
  }
  const body: unknown = await request.json().catch(() => null);
  if (!accepted(body)) {
    return refuse(400, SEND_ACCEPT);
  }
  if (found.entry.license.territories) {
    const country = countryOf(request);
    if (!aiPinnedCountryAllows(found.entry, country)) {
      return notHere(found.entry, country);
    }
    return answer(found, BY_COUNTRY);
  }
  return answer(found, { "Cache-Control": PRIVATE });
}
