/** @jest-environment node */
import { renderToStaticMarkup } from "react-dom/server";

import AiPinnedModelsRoute, { metadata } from "@/app/ai/models/pinned/page";
import {
  GET,
  generateStaticParams,
} from "@/app/ai/models/pinned/files/[name]/route";
import {
  getAiPinnedCounts,
  getAiPinnedSnapshot,
  isAiPinnedEntryName,
} from "@/lib/ai-page/pinned";

const filesOf = async (name: string) =>
  GET(new Request(`https://6529.io/ai/models/pinned/files/${name}`), {
    params: Promise.resolve({ name }),
  });

describe("/ai/models/pinned", () => {
  const snapshot = getAiPinnedSnapshot();

  it("holds the registry snapshot it was built from", () => {
    expect(snapshot.schema).toBe("6529.io.ai-pinned-models.v1");
    expect(snapshot.source.indexCid).toMatch(/^bafkrei[a-z2-7]{52}$/);
    expect(snapshot.source.commit).toMatch(/^[0-9a-f]{40}$/);
    const names = snapshot.entries.map((entry) => entry.name);
    expect(new Set(names).size).toBe(names.length);
    for (const entry of snapshot.entries) {
      expect(isAiPinnedEntryName(entry.name)).toBe(true);
      expect(entry.filesCid).toMatch(/^bafy[a-z2-7]+$/);
      expect(entry.manifestCid).toMatch(/^bafkrei[a-z2-7]+$/);
    }
    const counts = getAiPinnedCounts(snapshot);
    expect(counts.entries).toBe(snapshot.entries.length);
    expect(counts.serves).toBeLessThan(counts.entries);
  });

  it("renders every entry, the index CID and no IPFS host", () => {
    const html = renderToStaticMarkup(<AiPinnedModelsRoute />);
    expect(html).toContain(snapshot.source.indexCid);
    expect(html).toContain("Pinned models");
    for (const entry of snapshot.entries) {
      expect(html).toContain(`Show details: ${entry.name}`);
    }
    expect(html).not.toMatch(/https?:\/\/[^"]*ipfs/i);
    expect(html).not.toMatch(/gateway\.|\.ipfs\.|dweb\.link/i);
    expect(metadata.robots).toMatchObject({ index: false });
    // Case 1: a conditional license's CIDs wait for its acceptance.
    // Case 2: with no country known, a territory-limited model stays hidden.
    const conditional = snapshot.entries.filter(
      (entry) => entry.license.class === "conditional"
    );
    expect(conditional.length).toBeGreaterThan(0);
    for (const entry of conditional) {
      expect(html).not.toContain(entry.manifestCid);
    }
    const limited = conditional.filter((e) => e.license.territories);
    expect(limited.length).toBeGreaterThan(0);
    expect(html).toContain("Not available here");
    const open = snapshot.entries.find(
      (entry) => entry.license.class === "permissive"
    )!;
    expect(html).toContain(open.manifestCid.slice(0, 8));
  });

  it("serves one entry's files and refuses an unknown name", async () => {
    const params = generateStaticParams();
    expect(params).toHaveLength(snapshot.entries.length);
    const first = snapshot.entries[0]!;
    const response = await filesOf(first.name);
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      files: [string, string, number, string][];
    };
    expect(body.files).toHaveLength(first.files);
    for (const name of ["nope", "../etc", "__proto__", "constructor"]) {
      expect((await filesOf(name)).status).toBe(404);
    }
  });
});
