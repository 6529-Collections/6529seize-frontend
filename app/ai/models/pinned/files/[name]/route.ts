import filesFile from "@/lib/ai-page/content/pinned/files.json";
import {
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

// One pinned entry's two CIDs and files, for the row of /ai/models/pinned
// that opens. Answered per request: building all 297 at build time would
// put the build over its prerendered-route budget.
//
// - An entry under a permissive license: GET, cacheable.
// - An entry under a conditional license: POST {"accept": true}, which the
//   row's "I accept the license" button sends. GET is refused, and nothing
//   about it is cached. This is a notice, not access control: the registry
//   index on IPFS lists every entry's CIDs.
// - An entry whose license doesn't apply in some territories: refused.
//   This server has no country it can trust for the visitor, so the site
//   offers those CIDs nowhere.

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

function answer({ entry, files }: Found, cache: string): Response {
  return Response.json(
    {
      name: entry.name,
      filesCid: entry.filesCid,
      manifestCid: entry.manifestCid,
      files,
    },
    { headers: { "Cache-Control": cache } }
  );
}

function refuse(status: number, error: string): Response {
  return Response.json(
    { error },
    { status, headers: { "Cache-Control": PRIVATE } }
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
  _request: Request,
  { params }: { params: Promise<{ name: string }> }
): Promise<Response> {
  const found = lookup((await params).name);
  if (!found) {
    return refuse(404, "not found");
  }
  if (found.entry.license.territories) {
    return refuse(451, "not offered on this site");
  }
  if (found.entry.license.class !== "permissive") {
    return refuse(403, "accept the license first");
  }
  return answer(found, PUBLIC);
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
    return refuse(451, "not offered on this site");
  }
  return answer(found, PRIVATE);
}
