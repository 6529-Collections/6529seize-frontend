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
import filesFile from "@/lib/ai-page/content/pinned/files.json";
import { aiPinnedPermissiveCids } from "@/components/ai-page/pinned/AiPinnedPinning";
import { shortCid } from "@/components/ai-page/pinned/AiPinnedCid";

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
    expect(counts.entries).toBe(297);
    expect(counts.serves).toBe(173);
    expect(counts.conditional).toBe(28);
    expect(counts.notServed).toBe(
      counts.pytorch + counts.noRoute + counts.engineStops
    );
  });

  it("builds the file lists from the same commit as the entries", () => {
    const files = filesFile as unknown as {
      commit: string;
      files: Record<string, readonly unknown[]>;
    };
    expect(files.commit).toBe(snapshot.source.commit);
    expect(Object.keys(files.files).sort()).toEqual(
      snapshot.entries.map((entry) => entry.name).sort()
    );
    for (const entry of snapshot.entries) {
      expect(files.files[entry.name]).toHaveLength(entry.files);
    }
  });

  it("lists only the permissive entries' CIDs to pin in bulk", () => {
    const { cids, entries } = aiPinnedPermissiveCids(snapshot);
    expect(cids[0]).toBe(snapshot.source.indexCid);
    expect(new Set(cids).size).toBe(cids.length);
    expect(entries).toBe(297 - 28);
    for (const entry of snapshot.entries) {
      const listed = entry.license.class === "permissive";
      expect(cids.includes(entry.manifestCid)).toBe(listed);
    }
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
    // Every row links its Hugging Face source at the pinned revision.
    for (const entry of snapshot.entries) {
      expect(html).toContain(
        `href="https://huggingface.co/${entry.hf!.repo}/tree/${entry.hf!.revision}"`
      );
    }
    expect(html).toContain("Only want to download a model?");
    // Every other row shows its own CIDs.
    for (const entry of snapshot.entries) {
      if (entry.license.class !== "permissive") continue;
      const row = html.slice(html.indexOf(`Show details: ${entry.name}"`));
      const end = row.indexOf("Show details: ", 20);
      const cells = end > 0 ? row.slice(0, end) : row;
      expect(cells).toContain(shortCid(entry.filesCid));
      expect(cells).toContain(shortCid(entry.manifestCid));
    }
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
    const dotted = snapshot.entries.find((entry) => entry.name.includes("."))!;
    const dottedResponse = await filesOf(dotted.name);
    expect(dottedResponse.status).toBe(200);
    expect(
      ((await dottedResponse.json()) as { files: unknown[] }).files
    ).toHaveLength(dotted.files);
    for (const name of ["nope", "../etc", "__proto__", "constructor"]) {
      expect((await filesOf(name)).status).toBe(404);
    }
  });
});
