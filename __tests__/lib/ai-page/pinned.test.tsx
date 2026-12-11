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
  AI_PINNED_EU,
  AI_PINNED_TERRITORY_PARTS,
  aiPinnedCountedWith,
  aiPinnedCountryAllows,
  aiPinnedOpen,
  aiPinnedViewerCountry,
  getAiPinnedCounts,
  getAiPinnedSnapshot,
  isAiPinnedEntryName,
  type AiPinnedEntry,
  type AiPinnedSnapshot,
} from "@/lib/ai-page/pinned";
import {
  AI_PINNED_LINK_HOSTS,
  aiPinnedLinksOutside,
  isIpfsUrl,
} from "@/__tests__/utils/aiPinnedLinks";

const { GET, POST } = filesRoute;
const URL_OF = (name: string) =>
  `https://6529.io/ai/models/pinned/files/${name}`;
const params = (name: string) => ({ params: Promise.resolve({ name }) });
/** CloudFront's header, as it would set it for a visitor's country. */
const fromCountry = (country?: string): Record<string, string> =>
  country === undefined ? {} : { "CloudFront-Viewer-Country": country };
const getFiles = async (name: string, country?: string) =>
  GET(
    new Request(URL_OF(name), { headers: fromCountry(country) }),
    params(name)
  );
const postFiles = async (name: string, body: string, country?: string) =>
  POST(
    new Request(URL_OF(name), {
      method: "POST",
      headers: { "Content-Type": "application/json", ...fromCountry(country) },
      body,
    }),
    params(name)
  );
const ACCEPT = JSON.stringify({ accept: true });
type FileRow = readonly [string, string, number, string];
const FILES = (filesFile as unknown as { files: Record<string, FileRow[]> })
  .files;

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

/** The snapshot with one permissive entry given a territory limit. */
function withLimitedPermissive(snapshot: AiPinnedSnapshot) {
  const index = snapshot.entries.findIndex(
    (entry) => entry.license.class === "permissive"
  );
  const original = snapshot.entries[index]!;
  const entry = {
    ...original,
    license: {
      ...original.license,
      territories: { appliesTo: ["serve", "pin"], excluded: ["EU"] },
    },
  } as AiPinnedEntry;
  const entries = [...snapshot.entries];
  entries[index] = entry;
  return { snapshot: { ...snapshot, entries }, entry };
}

describe("/ai/models/pinned", () => {
  const snapshot = getAiPinnedSnapshot();
  const conditional = snapshot.entries.filter(
    (entry) => entry.license.class === "conditional"
  );
  // Open entries: permissive, with no territory limit. A permissive
  // entry with territories would be neither shown nor hidden by class alone.
  const open = snapshot.entries.filter(aiPinnedOpen);
  const limited = snapshot.entries.filter((entry) => entry.license.territories);
  const cidsOf = (entry: AiPinnedEntry) => [entry.filesCid, entry.manifestCid];
  const allCidsOf = (entry: AiPinnedEntry) => [
    ...cidsOf(entry),
    ...FILES[entry.name]!.map((row) => row[3]),
  ];
  // CIDs that other entries also hold are theirs to show. Today that is
  // one file, the Qwen2.5-VL 7B text encoder that HunyuanVideo-1.5 shares
  // with two Apache-2.0 models.
  const heldByOthers = new Set(
    snapshot.entries
      .filter((entry) => !entry.license.territories)
      .flatMap(allCidsOf)
  );
  // The CIDs only the territory-limited models hold (their folders,
  // manifests and files), and the registry index, which lists them.
  const onlyLimited = new Set([
    snapshot.source.indexCid,
    ...limited.flatMap(allCidsOf).filter((cid) => !heldByOthers.has(cid)),
  ]);
  const carried = (text: string) =>
    [...onlyLimited].filter((cid) => text.includes(cid));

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
    expect(counts.limited).toBe(limited.length);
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
    const files = filesFile as unknown as { commit: string };
    expect(files.commit).toBe(snapshot.source.commit);
    expect(Object.keys(FILES).sort()).toEqual(
      snapshot.entries.map((entry) => entry.name).sort()
    );
    for (const entry of snapshot.entries) {
      const rows = FILES[entry.name]!;
      expect(rows).toHaveLength(entry.files);
      expect(rows.reduce((sum, row) => sum + row[2], 0)).toBe(entry.bytes);
    }
  });

  it("links Hugging Face only through the weights' own source", () => {
    const byName = new Map(snapshot.entries.map((e) => [e.name, e]));
    // Their READMEs name another model: ModernBERT-base, and the L12 size.
    for (const name of [
      "gte-modernbert-base-f16",
      "ms-marco-minilm-l6-v2-f16",
    ]) {
      expect(byName.get(name)?.hf).toBeNull();
    }
    expect(snapshot.entries.filter((e) => e.hf)).toHaveLength(245);
    // The site offers no CIDs for the territory-limited models, so their
    // Hugging Face link is their only download path here.
    for (const entry of limited) {
      expect(entry.hf).not.toBeNull();
    }
  });

  it("lists only open entries' CIDs to pin, with whole folders' size", () => {
    const { cids, entries, bytes } = aiPinnedPermissiveCids(snapshot);
    expect(new Set(cids).size).toBe(cids.length);
    // 203 folders and 269 manifests; the registry index isn't among them.
    expect(cids).toHaveLength(472);
    expect(entries).toBe(269);
    expect(bytes).toBe(5_878_504_828_642);
    expect(carried(cids.join("\n"))).toEqual([]);
    for (const entry of open) {
      expect(cids).toEqual(expect.arrayContaining(cidsOf(entry)));
    }
    for (const entry of conditional) {
      for (const cid of cidsOf(entry)) {
        expect(cids).not.toContain(cid);
      }
    }
  });

  it("keeps a territory-limited entry's CIDs off the page whatever its license class", () => {
    const { snapshot: changed, entry } = withLimitedPermissive(snapshot);
    const row = aiPinnedRow(entry);
    expect(row.filesCid).toBeNull();
    expect(row.manifestCid).toBeNull();
    expect(row.territories).not.toBeNull();
    const list = aiPinnedPermissiveCids(changed);
    expect(list.cids).not.toContain(entry.manifestCid);
    expect(list.entries).toBe(268);
  });

  it("gives the client no conditional or territory-limited entry's CIDs", () => {
    for (const entry of snapshot.entries) {
      const row = aiPinnedRow(entry);
      const isOpen =
        entry.license.class === "permissive" && !entry.license.territories;
      expect(row.filesCid).toBe(isOpen ? entry.filesCid : null);
      expect(row.manifestCid).toBe(isOpen ? entry.manifestCid : null);
    }
    // What the client table gets is what the page's inline data carries.
    const views = propsOf(AiPinnedPage(), AiPinnedView);
    expect(views).toHaveLength(1);
    const payload = JSON.stringify(views[0]);
    expect(carried(payload)).toEqual([]);
    for (const entry of conditional) {
      for (const cid of cidsOf(entry)) {
        expect(payload).not.toContain(cid);
      }
    }
    for (const entry of open) {
      expect(payload).toContain(entry.manifestCid);
    }
  });

  it("hides every CID only the territory-limited models hold, and subtracts only the shared encoder", () => {
    // A floor under the computed set: a subtraction that took too much
    // would leave every check that uses the set passing.
    expect(limited).toHaveLength(3);
    expect(onlyLimited.size).toBe(20);
    expect(onlyLimited.has(snapshot.source.indexCid)).toBe(true);
    for (const entry of limited) {
      expect(onlyLimited.has(entry.filesCid)).toBe(true);
      expect(onlyLimited.has(entry.manifestCid)).toBe(true);
    }
    const shared = [...new Set(limited.flatMap(allCidsOf))].filter((cid) =>
      heldByOthers.has(cid)
    );
    expect(shared).toHaveLength(1);
    const sharedFiles = limited.flatMap((entry) =>
      FILES[entry.name]!.filter((row) => row[3] === shared[0]).map(
        (row) => row[0]
      )
    );
    expect(sharedFiles).toEqual([
      expect.stringMatching(/qwen_2\.5_vl_7b\.safetensors$/),
    ]);
  });

  it("answers no other entry with a CID only the territory-limited models hold", async () => {
    const answered: string[] = [];
    const statuses = new Set<number>();
    for (const entry of snapshot.entries) {
      if (entry.license.territories) continue;
      const isOpen = aiPinnedOpen(entry);
      // GET, an accepting POST and a POST without the acceptance, with
      // every answer scanned, refusals included.
      const responses = [
        [await getFiles(entry.name), isOpen ? 200 : 403],
        [await postFiles(entry.name, ACCEPT), 200],
        [await postFiles(entry.name, "{}"), 400],
      ] as const;
      for (const [response, status] of responses) {
        expect(response.status).toBe(status);
        statuses.add(status);
        answered.push(await response.text());
      }
    }
    expect(answered).toHaveLength(
      3 * (snapshot.entries.length - limited.length)
    );
    expect([...statuses].sort((a, b) => a - b)).toEqual([200, 400, 403]);
    expect(carried(answered.join("\n"))).toEqual([]);
  });

  it("renders every entry and no CID only the territory-limited models hold", () => {
    const html = renderToStaticMarkup(<AiPinnedModelsRoute />);
    expect(html).toContain("Pinned models");
    expect(carried(html)).toEqual([]);
    for (const entry of snapshot.entries) {
      expect(html).toContain(`Show details: ${entry.name}`);
      // A row with a source links it at the pinned revision.
      if (entry.hf) {
        expect(html).toContain(
          `href="https://huggingface.co/${entry.hf.repo}/tree/${entry.hf.revision}"`
        );
      }
    }
    expect(metadata.robots).toMatchObject({ index: false });
    for (const entry of conditional) {
      for (const cid of cidsOf(entry)) {
        expect(html).not.toContain(cid);
      }
    }
    expect(html).toContain("Accept the license first");
    expect(html).toContain("Depends on where you are");
    expect(html).toContain("Only want to download a model?");
    // Every open row shows its own CIDs.
    for (const entry of open) {
      const row = html.slice(html.indexOf(`Show details: ${entry.name}"`));
      const end = row.indexOf("Show details: ", 20);
      const cells = end > 0 ? row.slice(0, end) : row;
      expect(cells).toContain(shortCid(entry.filesCid));
      expect(cells).toContain(shortCid(entry.manifestCid));
    }
  });

  it("links only the hosts it may, and no IPFS gateway, by any attribute", () => {
    const html = renderToStaticMarkup(<AiPinnedModelsRoute />);
    expect(aiPinnedLinksOutside(html)).toEqual([]);
    // Nor names one in its text.
    expect(html).not.toMatch(
      /ipfs\.io|dweb\.link|gateway\.|ipfs:\/\/|ipns:\/\/|ipfs\.6529/i
    );
    // The links an opened row shows come from the data: check them all.
    for (const entry of snapshot.entries) {
      for (const href of [
        entry.license.url,
        entry.hf
          ? `https://huggingface.co/${entry.hf.repo}/tree/${entry.hf.revision}`
          : null,
      ]) {
        if (href === null) continue;
        expect(isIpfsUrl(href)).toBe(false);
        expect(AI_PINNED_LINK_HOSTS.has(new URL(href).host)).toBe(true);
      }
    }
    // Must fail: an IPFS link of any form added to a row turns it red.
    const cid = snapshot.entries[0]!.filesCid;
    for (const [attribute, link] of [
      ["href", `https://ipfs.io/ipfs/${cid}`],
      ["href", `https://${cid}.ipfs.dweb.link/`],
      ["href", `https://gateway.pinata.cloud/ipfs/${cid}`],
      ["href", `https://huggingface.co/ipfs/${cid}`],
      ["href", `https://docs.ipfs.tech.example.com/${cid}`],
      ["href", `//ipfs.io/ipfs/${cid}`],
      ["href", `ipfs://${cid}`],
      ["href", `ipns://${cid}`],
      ["href", `/ipfs/${cid}`],
      ["src", `https://ipfs.io/ipfs/${cid}`],
      ["action", `/ipfs/${cid}`],
      ["srcset", `https://ipfs.io/ipfs/${cid} 2x`],
    ] as const) {
      const tampered = html.replace(
        "</td>",
        `<a ${attribute}="${link}">files</a></td>`
      );
      expect(aiPinnedLinksOutside(tampered)).toEqual([link.split(" ")[0]]);
    }
  });
});

describe("/ai/models/pinned/files/[name]", () => {
  const snapshot = getAiPinnedSnapshot();
  const byName = (test: (entry: AiPinnedEntry) => boolean) =>
    snapshot.entries.find(test)!;
  const permissive = byName(aiPinnedOpen);
  const dotted = byName((e) => aiPinnedOpen(e) && e.name.includes("."));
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

  const byLimit = (name: string) => limited.find((e) => e.name === name)!;

  it("refuses a territory-limited entry with no country, an unknown one, or an excluded one", async () => {
    expect(limited).toHaveLength(3);
    // Every CID any limited entry holds, shared ones included, and the
    // index: a refusal carries none of them.
    const theirs = [
      snapshot.source.indexCid,
      ...limited.flatMap((entry) => [
        entry.filesCid,
        entry.manifestCid,
        ...FILES[entry.name]!.map((row) => row[3]),
      ]),
    ];
    // Every country each entry excludes, "EU" as each member state, and
    // values that name no country.
    const refusedIn = (entry: AiPinnedEntry) => [
      undefined,
      "",
      "XX",
      "A1",
      "T1",
      "EU",
      "usa",
      "D E",
      ...entry.license.territories!.excluded.flatMap(
        (code) => AI_PINNED_TERRITORY_PARTS.get(code) ?? [code]
      ),
    ];
    for (const entry of limited) {
      for (const country of refusedIn(entry)) {
        // A POST without the acceptance is refused 400 before the
        // territory check; its body is scanned all the same.
        for (const [response, status] of [
          [await getFiles(entry.name, country), 451],
          [await postFiles(entry.name, ACCEPT, country), 451],
          [await postFiles(entry.name, "{}", country), 400],
        ] as const) {
          expect([country, response.status]).toEqual([country, status]);
          expect(response.headers.get("Cache-Control")).toBe(
            "private, no-store"
          );
          if (status === 451) {
            expect(response.headers.get("Vary")).toBe(
              "CloudFront-Viewer-Country"
            );
          }
          const text = await response.text();
          expect(theirs.filter((cid) => text.includes(cid))).toEqual([]);
        }
      }
    }
  });

  it("refuses minimax-h3 in the United States and the others only where they exclude", async () => {
    const minimax = byLimit("minimax-h3");
    for (const response of [
      await getFiles(minimax.name, "US"),
      await postFiles(minimax.name, ACCEPT, "US"),
    ]) {
      expect(response.status).toBe(451);
      expect(await response.json()).toMatchObject({ country: "US" });
    }
    for (const name of ["hunyuanocr", "hunyuanvideo-1.5"]) {
      expect((await postFiles(name, ACCEPT, "US")).status).toBe(200);
    }
  });

  it("offers a territory-limited entry where its license applies, after acceptance, by country and uncached", async () => {
    // Allowed everywhere these name: outside the EU, GB, KR and the US.
    // NO, CH and IS are in Europe but not the EU.
    for (const entry of limited) {
      for (const country of ["JP", "BR", "NO", "ch", " IS "]) {
        const asked = await getFiles(entry.name, country);
        expect(asked.status).toBe(403);
        expect(asked.headers.get("Vary")).toBe("CloudFront-Viewer-Country");
        expect(asked.headers.get("Cache-Control")).toBe("private, no-store");
        const askedText = await asked.text();
        expect(askedText).not.toContain(entry.filesCid);
        expect(askedText).not.toContain(entry.manifestCid);
        expect(JSON.parse(askedText)).toMatchObject({
          country: country.trim().toUpperCase(),
        });

        const answered = await postFiles(entry.name, ACCEPT, country);
        expect(answered.status).toBe(200);
        expect(answered.headers.get("Cache-Control")).toBe("private, no-store");
        expect(answered.headers.get("Vary")).toBe("CloudFront-Viewer-Country");
        const body = (await answered.json()) as {
          filesCid: string;
          manifestCid: string;
          files: unknown[];
        };
        expect(body.filesCid).toBe(entry.filesCid);
        expect(body.manifestCid).toBe(entry.manifestCid);
        expect(body.files).toHaveLength(entry.files);
      }
    }
  });

  it("checks the European Union by its 27 member states", () => {
    expect(AI_PINNED_EU).toHaveLength(27);
    expect(new Set(AI_PINNED_EU).size).toBe(27);
    const eu = { ...byLimit("hunyuanocr") };
    for (const code of AI_PINNED_EU) {
      expect([code, aiPinnedCountryAllows(eu, code)]).toEqual([code, false]);
    }
    // Former members, candidates and neighbours stay allowed.
    for (const code of ["GB", "NO", "CH", "IS", "LI", "TR", "UA", "RS"]) {
      const allowed = code !== "GB";
      expect([code, aiPinnedCountryAllows(eu, code)]).toEqual([code, allowed]);
    }
    expect(aiPinnedCountryAllows(permissive, null)).toBe(true);
    expect(aiPinnedCountryAllows(eu, null)).toBe(false);
  });

  it("refuses wherever any part of an excluded territory might apply", () => {
    const eu = byLimit("hunyuanocr");
    const us = byLimit("minimax-h3");
    // The EU's outermost regions and Åland have codes of their own.
    for (const code of ["RE", "GP", "MQ", "GF", "YT", "MF", "AX"]) {
      expect([code, aiPinnedCountryAllows(eu, code)]).toEqual([code, false]);
    }
    // So do the US territories, which only minimax-h3 excludes.
    for (const code of ["PR", "GU", "VI", "AS", "MP", "UM"]) {
      expect([code, aiPinnedCountryAllows(us, code)]).toEqual([code, false]);
      expect([code, aiPinnedCountryAllows(eu, code)]).toEqual([code, true]);
    }
    // Gibraltar and the Crown Dependencies: refused where GB is excluded
    // (all three models), allowed for a license excluding only EU or US.
    const only = (excluded: string[]): AiPinnedEntry => ({
      ...eu,
      license: {
        ...eu.license,
        territories: { appliesTo: ["serve", "pin"], excluded },
      },
    });
    for (const code of ["GI", "JE", "GG", "IM"]) {
      for (const entry of limited) {
        const allows = aiPinnedCountryAllows(entry, code);
        expect([entry.name, code, allows]).toEqual([entry.name, code, false]);
      }
      for (const excluded of [["EU"], ["US"]]) {
        const allows = aiPinnedCountryAllows(only(excluded), code);
        expect([excluded, code, allows]).toEqual([excluded, code, true]);
      }
    }
  });

  it("says which group it counts a country with, where the group doesn't name it", async () => {
    const eu = byLimit("hunyuanocr");
    const us = byLimit("minimax-h3");
    for (const [entry, country, group] of [
      [eu, "JE", "GB"],
      [eu, "GI", "GB"],
      [eu, "RE", "EU"],
      [us, "PR", "US"],
      [eu, "GB", null],
      [eu, "DE", null],
      [us, "US", null],
      [eu, "JP", null],
      [eu, null, null],
    ] as const) {
      expect([
        entry.name,
        country,
        aiPinnedCountedWith(entry, country),
      ]).toEqual([entry.name, country, group]);
    }
    const jersey = await getFiles(eu.name, "JE");
    expect(jersey.status).toBe(451);
    expect(await jersey.json()).toMatchObject({
      country: "JE",
      countedWith: "GB",
    });
    const germany = (await (await getFiles(eu.name, "DE")).json()) as object;
    expect(germany).not.toHaveProperty("countedWith");
  });

  it("excludes only codes the country check can match", () => {
    // An exclusion the header can never carry would refuse no real
    // visitor: each must be a group the check expands, or a code the
    // header reader accepts, ICU names, and Intl.Locale keeps as is
    // (so an alias, which it canonicalizes, fails).
    const regions = new Intl.DisplayNames(["en"], { type: "region" });
    const isRegion = (code: string) =>
      aiPinnedViewerCountry(code) === code &&
      regions.of(code) !== code &&
      new Intl.Locale(`und-${code}`).region === code;
    const known = (code: string) =>
      AI_PINNED_TERRITORY_PARTS.has(code) || isRegion(code);
    // The guard itself, one clause at a time. The header reader rejects
    // XX, ZZ and malformed codes. Intl.Locale canonicalizes the aliases UK
    // (to GB) and FX (to FR). DisplayNames names no country QQ.
    for (const code of ["XX", "ZZ", "gb", "G", "GBR", "UK", "FX", "QQ"]) {
      expect([code, known(code)]).toEqual([code, false]);
    }
    for (const code of ["UK", "FX"]) {
      expect(aiPinnedViewerCountry(code)).toBe(code);
      expect(new Intl.Locale(`und-${code}`).region).not.toBe(code);
    }
    expect(aiPinnedViewerCountry("QQ")).toBe("QQ");
    expect(regions.of("QQ")).toBe("QQ");
    for (const entry of limited) {
      for (const code of entry.license.territories!.excluded) {
        expect([entry.name, code, known(code)]).toEqual([
          entry.name,
          code,
          true,
        ]);
      }
    }
    for (const parts of AI_PINNED_TERRITORY_PARTS.values()) {
      for (const code of parts) {
        expect([code, isRegion(code)]).toEqual([code, true]);
      }
    }
  });

  it("reads only a two-letter country from the header", () => {
    expect(aiPinnedViewerCountry("de")).toBe("DE");
    expect(aiPinnedViewerCountry(" US ")).toBe("US");
    for (const value of [
      null,
      "",
      "XX",
      "ZZ",
      "A1",
      "A2",
      "O1",
      "T1",
      "EU",
      "AP",
      "USA",
      "1A",
      "D-",
    ]) {
      expect([value, aiPinnedViewerCountry(value)]).toEqual([value, null]);
    }
  });

  it("refuses an unknown name", async () => {
    for (const name of ["nope", "../etc", "__proto__", "constructor"]) {
      expect((await getFiles(name)).status).toBe(404);
      expect((await postFiles(name, ACCEPT)).status).toBe(404);
    }
  });
});
