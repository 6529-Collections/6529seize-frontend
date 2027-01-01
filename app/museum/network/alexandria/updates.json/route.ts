import { z } from "zod";

const commits = z
  .array(
    z.object({
      sha: z.string().regex(/^[0-9a-f]{40}$/),
      commit: z.object({
        message: z.string().min(1),
        committer: z.object({ date: z.iso.datetime() }),
      }),
    })
  )
  .min(1)
  .max(5);

export async function GET() {
  try {
    const response = await fetch(
      "https://api.github.com/repos/6529-Collections/alexandria/commits?sha=main&per_page=5",
      {
        headers: {
          Accept: "application/vnd.github+json",
          "User-Agent": "6529-Network-Museum",
        },
        redirect: "error",
        signal: AbortSignal.timeout(6000),
        next: { revalidate: 90 },
      }
    );
    if (!response.ok) throw new Error("History unavailable");
    const changes = commits
      .parse(await response.json())
      .map(({ sha, commit }) => ({
        sha,
        date: commit.committer.date,
        title: commit.message.split("\n", 1)[0]?.trim().slice(0, 180) ?? "",
      }));
    return Response.json(changes, {
      headers: { "Cache-Control": "public, max-age=15, s-maxage=60" },
    });
  } catch {
    return Response.json([], {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }
}
