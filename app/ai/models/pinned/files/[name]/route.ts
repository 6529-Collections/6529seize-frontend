import filesFile from "@/lib/ai-page/content/pinned/files.json";
import {
  getAiPinnedSnapshot,
  isAiPinnedEntryName,
  type AiPinnedFile,
} from "@/lib/ai-page/pinned";

type FilesFile = {
  readonly files: Readonly<Record<string, readonly AiPinnedFile[]>>;
};

const FILES = (filesFile as unknown as FilesFile).files;

// Public: one pinned entry's files, as its public manifest lists them, for
// the row of /ai/models/pinned that opens. Built once for every entry.
export const dynamicParams = false;

export function generateStaticParams(): { name: string }[] {
  return getAiPinnedSnapshot().entries.map((entry) => ({ name: entry.name }));
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ name: string }> }
): Promise<Response> {
  const { name } = await params;
  const files =
    isAiPinnedEntryName(name) && Object.hasOwn(FILES, name)
      ? FILES[name]
      : undefined;
  if (!files) {
    return Response.json({ error: "not found" }, { status: 404 });
  }
  return Response.json(
    { name, files },
    {
      headers: {
        "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
      },
    }
  );
}
