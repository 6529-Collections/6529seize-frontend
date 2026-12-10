/** @jest-environment node */
import { isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import AiPinnedModelsRoute, { metadata } from "@/app/ai/models/pinned/page";
import * as filesRoute from "@/app/ai/models/pinned/files/[name]/route";
import AiPinnedPage, {
  aiPinnedRow,
} from "@/components/ai-page/pinned/AiPinnedPage";
import { shortCid } from "@/components/ai-page/pinned/AiPinnedCid";
import { aiPinnedPermissiveCids } from "@/components/ai-page/pinned/AiPinnedPinning";
import AiPinnedView from "@/components/ai-page/pinned/AiPinnedView";
import filesFile from "@/lib/ai-page/content/pinned/files.json";
import {
  getAiPinnedCounts,
  getAiPinnedSnapshot,
  isAiPinnedEntryName,
  type AiPinnedEntry,
} from "@/lib/ai-page/pinned";

const { GET, POST } = filesRoute;
const URL_OF = (name: string) =>
  `https://6529.io/ai/models/pinned/files/${name}`;
const params = (name: string) => ({ params: Promise.resolve({ name }) });
const getFiles = async (name: string) =>
  GET(new Request(URL_OF(name)), params(name));
const postFiles = async (name: string, body: string) =>
  POST(
    new Request(URL_OF(name), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
    }),
    params(name)
  );
const ACCEPT = JSON.stringify({ accept: true });

/** The props of every element of `type` in a tree of unrendered elements. */
function propsOf(node: ReactNode, type: unknown): unknown[] {
  if (Array.isArray(node)) {
    return node.flatMap((child: ReactNode) => propsOf(child, type));
  }
  if (!isValidElement(node)) {
    return [];
  }
  const props = node.props as { children?: ReactNode };
  return [
    ...(node.type === type ? [props] : []),
    ...propsOf(props.children, type),
  ];
}

/**
 * The page's outbound links that it may not have: a host other than
 * GitHub, Hugging Face, the Kubo install docs and the registry's license
 * URLs, or anything shaped like an IPFS gateway, whatever its host.
 */
function linksOutside(html: string): string[] {
  const allowed = new Set([
    "github.com",
    "huggingface.co",
    "docs.ipfs.tech",
    ...getAiPinnedSnapshot().entries.flatMap((entry) =>
      entry.license.url ? [new URL(entry.license.url).host] : []
    ),
  ]);
  const gateway = (url: URL) =>
    /^\/ip[fn]s\//i.test(url.pathname) ||
    /^(baf|qm)[a-z0-9]+\.ip[fn]s\./i.test(url.host) ||
    /(^|\.)dweb\.link$/i.test(url.host) ||
    /(^|\.)gateway\./i.test(url.host);
  return [...html.matchAll(/href="(https?:\/\/[^"]+)"/g)]
    .map((match) => match[1]!.replaceAll("&amp;", "&"))
    .filter((href) => {
      const url = new URL(href);
      return !allowed.has(url.host) || gateway(url);
    });
}

describe("/ai/models/pinned", () => {
  const snapshot = getAiPinnedSnapshot();
  const conditional = snapshot.entries.filter(
    (entry) => entry.license.class === "conditional"
  );
  const permissive = snapshot.entries.filter(
    (entry) => entry.license.class === "permissive"
  );
  const limited = conditional.filter((entry) => entry.license.territories);
  const cidsOf = (entry: AiPinnedEntry) => [entry.filesCid, entry.manifestCid];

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
      expect(entry.folderBytes).toBeGreaterThanOrEqual(entry.bytes);
    }
    const counts = getAiPinnedCounts(snapshot);
    expect(counts.entries).toBe(297);
    expect(counts.serves).toBe(173);
    expect(counts.conditional).toBe(28);
    expect(counts.notServed).toBe(
      counts.pytorch + counts.noRoute + counts.engineStops
    );
    expect(limited.map((entry) => entry.name).sort()).toEqual([
      "hunyuanocr",
      "hunyuanvideo-1.5",
      "minimax-h3",
    ]);
  });

  it("builds the file lists from the same commit as the entries", () => {
    const files = filesFile as unknown as {
      commit: string;
      files: Record<string, readonly (readonly [string, string, number])[]>;
    };
    expect(files.commit).toBe(snapshot.source.commit);
    expect(Object.keys(files.files).sort()).toEqual(
      snapshot.entries.map((entry) => entry.name).sort()
    );
    for (const entry of snapshot.entries) {
      const rows = files.files[entry.name]!;
      expect(rows).toHaveLength(entry.files);
      expect(rows.reduce((sum, row) => sum + row[2], 0)).toBe(entry.bytes);
    }
  });

  it("lists only the permissive entries' CIDs to pin, with whole folders' size", () => {
    const { cids, entries, bytes } = aiPinnedPermissiveCids(snapshot);
    expect(cids[0]).toBe(snapshot.source.indexCid);
    expect(new Set(cids).size).toBe(cids.length);
    expect(cids).toHaveLength(473);
    expect(entries).toBe(269);
    // 203 folders, each counted whole and once.
    expect(bytes).toBe(5_878_504_828_642);
    for (const entry of permissive) {
      expect(cids).toEqual(expect.arrayContaining(cidsOf(entry)));
    }
    for (const entry of conditional) {
      for (const cid of cidsOf(entry)) {
        expect(cids).not.toContain(cid);
      }
    }
  });

  it("gives the client no conditional entry's CIDs", () => {
    for (const entry of snapshot.entries) {
      const row = aiPinnedRow(entry);
      const open = entry.license.class === "permissive";
      expect(row.filesCid).toBe(open ? entry.filesCid : null);
      expect(row.manifestCid).toBe(open ? entry.manifestCid : null);
    }
    // What the client table gets is what the page's inline data carries.
    const views = propsOf(AiPinnedPage(), AiPinnedView);
    expect(views).toHaveLength(1);
    const payload = JSON.stringify(views[0]);
    for (const entry of conditional) {
      for (const cid of cidsOf(entry)) {
        expect(payload).not.toContain(cid);
      }
    }
    for (const entry of permissive) {
      expect(payload).toContain(entry.manifestCid);
    }
  });

  it("renders every entry, the index CID and no IPFS host or gateway", () => {
    const html = renderToStaticMarkup(<AiPinnedModelsRoute />);
    expect(html).toContain(snapshot.source.indexCid);
    expect(html).toContain("Pinned models");
    for (const entry of snapshot.entries) {
      expect(html).toContain(`Show details: ${entry.name}`);
      // Every row links its Hugging Face source at the pinned revision.
      expect(html).toContain(
        `href="https://huggingface.co/${entry.hf!.repo}/tree/${entry.hf!.revision}"`
      );
    }
    expect(linksOutside(html)).toEqual([]);
    // Must fail: a gateway link added to a row turns the check red.
    const cid = snapshot.entries[0]!.filesCid;
    for (const gateway of [
      `https://ipfs.io/ipfs/${cid}`,
      `https://${cid}.ipfs.dweb.link/`,
      `https://gateway.pinata.cloud/ipfs/${cid}`,
      `https://huggingface.co/ipfs/${cid}`,
      `https://docs.ipfs.tech.example.com/${cid}`,
    ]) {
      const tampered = html.replace(
        "</td>",
        `<a href="${gateway}">files</a></td>`
      );
      expect(linksOutside(tampered)).toEqual([gateway]);
    }
    expect(metadata.robots).toMatchObject({ index: false });
    for (const entry of conditional) {
      for (const cid of cidsOf(entry)) {
        expect(html).not.toContain(cid);
      }
    }
    expect(html).toContain("Accept the license first");
    expect(html).toContain("Not offered on this site");
    expect(html).toContain("Only want to download a model?");
    // Every permissive row shows its own CIDs.
    for (const entry of permissive) {
      const row = html.slice(html.indexOf(`Show details: ${entry.name}"`));
      const end = row.indexOf("Show details: ", 20);
      const cells = end > 0 ? row.slice(0, end) : row;
      expect(cells).toContain(shortCid(entry.filesCid));
      expect(cells).toContain(shortCid(entry.manifestCid));
    }
  });
});

describe("/ai/models/pinned/files/[name]", () => {
  const snapshot = getAiPinnedSnapshot();
  const byName = (test: (entry: AiPinnedEntry) => boolean) =>
    snapshot.entries.find(test)!;
  const permissive = byName((e) => e.license.class === "permissive");
  const dotted = byName(
    (e) => e.license.class === "permissive" && e.name.includes(".")
  );
  const conditional = byName(
    (e) => e.license.class === "conditional" && !e.license.territories
  );
  const limited = snapshot.entries.filter((e) => e.license.territories);

  it("answers per request, prerendering none of them", () => {
    expect("generateStaticParams" in filesRoute).toBe(false);
  });

  it("answers a permissive entry to GET, cacheably", async () => {
    for (const entry of [permissive, dotted]) {
      const response = await getFiles(entry.name);
      expect(response.status).toBe(200);
      expect(response.headers.get("Cache-Control")).toMatch(/^public/);
      const body = (await response.json()) as {
        filesCid: string;
        manifestCid: string;
        files: unknown[];
      };
      expect(body.filesCid).toBe(entry.filesCid);
      expect(body.manifestCid).toBe(entry.manifestCid);
      expect(body.files).toHaveLength(entry.files);
    }
  });

  it("answers a conditional entry only to an accepting POST, uncached", async () => {
    const refused = await getFiles(conditional.name);
    expect(refused.status).toBe(403);
    const refusedText = await refused.text();
    expect(refusedText).not.toContain(conditional.filesCid);
    expect(refusedText).not.toContain(conditional.manifestCid);
    for (const body of ["", "{}", '{"accept":"yes"}', "null", "not json"]) {
      expect((await postFiles(conditional.name, body)).status).toBe(400);
    }
    const answered = await postFiles(conditional.name, ACCEPT);
    expect(answered.status).toBe(200);
    expect(answered.headers.get("Cache-Control")).toBe("private, no-store");
    const body = (await answered.json()) as {
      filesCid: string;
      manifestCid: string;
      files: unknown[];
    };
    expect(body.filesCid).toBe(conditional.filesCid);
    expect(body.manifestCid).toBe(conditional.manifestCid);
    expect(body.files).toHaveLength(conditional.files);
  });

  it("offers a territory-limited entry to no one", async () => {
    expect(limited).toHaveLength(3);
    for (const entry of limited) {
      for (const response of [
        await getFiles(entry.name),
        await postFiles(entry.name, ACCEPT),
      ]) {
        expect(response.status).toBe(451);
        const text = await response.text();
        expect(text).not.toContain(entry.filesCid);
        expect(text).not.toContain(entry.manifestCid);
      }
    }
  });

  it("refuses an unknown name", async () => {
    for (const name of ["nope", "../etc", "__proto__", "constructor"]) {
      expect((await getFiles(name)).status).toBe(404);
      expect((await postFiles(name, ACCEPT)).status).toBe(404);
    }
  });
});
