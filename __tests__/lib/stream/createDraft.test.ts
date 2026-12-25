import { artOnChainOnly, draftReady, licenseReady, parseCap, parseRoyalty, parseSpdxId, worksForIpfs, type Draft } from "@/lib/stream/createDraft";

const draft: Draft = {
  media: { bytes: new Uint8Array([1]), mimeType: "image/png" },
  title: "A work",
  description: "",
  artistName: "",
  royalty: "6.529",
  editions: false,
  cap: "",
  license: "cc0",
  spdxId: "",
  licenseText: "",
  preview: false,
  collaborators: [],
  shelve: false,
  moreWorks: [],
  storage: "onchain",
};

describe("parseCap", () => {
  it.each([
    ["", 0],
    ["5", 5],
    [" 12 ", 12],
    ["4294967294", 4_294_967_294],
  ])("accepts %p", (value, expected) => {
    expect(parseCap(value)).toBe(expected);
  });
  it.each(["0", "-1", "1.5", "4294967295", "12abc", "1e3", "abc"])("rejects %p", (value) => {
    expect(parseCap(value)).toBeNull();
  });
});

describe("parseRoyalty", () => {
  it("reads percent as a rate out of 100,000", () => {
    expect(parseRoyalty("6.529")).toBe(6529);
    expect(parseRoyalty("6,5")).toBe(6500);
    expect(parseRoyalty("0")).toBe(0);
    expect(parseRoyalty("25")).toBe(25_000);
  });
  it.each(["26", "-1", "1e1", "0x5", "", "5.", "1.2.3"])("rejects %p", (value) => {
    expect(parseRoyalty(value)).toBeNull();
  });
});

describe("draftReady", () => {
  it("needs art and a title for both products", () => {
    expect(draftReady({ ...draft, media: null }, true)).toBe(false);
    expect(draftReady({ ...draft, title: "  " }, false)).toBe(false);
  });
  it("6529 Stream: ignores the royalty (the network sets the terms)", () => {
    expect(draftReady(draft, true)).toBe(true);
    expect(draftReady({ ...draft, royalty: "99" }, true)).toBe(true);
  });
  it("Independent Stream: needs a valid royalty", () => {
    expect(draftReady(draft, false)).toBe(true);
    expect(draftReady({ ...draft, royalty: "99" }, false)).toBe(false);
  });
  it("checks the edition cap only when editions are on", () => {
    expect(draftReady({ ...draft, editions: true, cap: "12abc" }, true)).toBe(false);
    expect(draftReady({ ...draft, editions: false, cap: "12abc" }, true)).toBe(true);
  });
});

describe("worksForIpfs", () => {
  const original = { bytes: new Uint8Array([1, 2, 3]), mimeType: "image/png", name: "art.png" };
  const onIpfs = { bytes: new Uint8Array([1]), mimeType: "image/png", original };
  // A file IPFS cannot take (an SVG, or one too large) has no original: its art goes on chain.
  const chainOnly = { bytes: new Uint8Array([2]), mimeType: "image/svg+xml" };
  const more = (media: Draft["media"]) => ({ ...draft.moreWorks[0]!, media }) as Draft["moreWorks"][number];

  it("sends each work's picked file to IPFS, in package order, when the draft stores art there", () => {
    const works = { media: onIpfs, moreWorks: [more(chainOnly), more(onIpfs), more(null)] };
    expect(worksForIpfs({ ...works, storage: "ipfs" })).toEqual([original, null, original, null]);
  });

  it("sends nothing to IPFS when the draft stores art on chain", () => {
    expect(worksForIpfs({ media: onIpfs, moreWorks: [more(onIpfs)], storage: "onchain" })).toEqual([null, null]);
  });

  it("knows when the picked art can only go on chain, so the form does not show IPFS as chosen", () => {
    expect(artOnChainOnly({ media: chainOnly, moreWorks: [] })).toBe(true);
    expect(artOnChainOnly({ media: chainOnly, moreWorks: [more(chainOnly), more(null)] })).toBe(true);
    // One file IPFS can take is enough for the choice to mean something.
    expect(artOnChainOnly({ media: chainOnly, moreWorks: [more(onIpfs)] })).toBe(false);
    expect(artOnChainOnly({ media: onIpfs, moreWorks: [] })).toBe(false);
    // Nothing picked yet: the choice stands as made.
    expect(artOnChainOnly({ media: null, moreWorks: [] })).toBe(false);
  });
});

describe("licence choice", () => {
  it("takes SPDX IDs the contracts accept and refuses CC0 and bad characters", () => {
    expect(parseSpdxId(" CC-BY-4.0 ")).toBe("CC-BY-4.0");
    expect(parseSpdxId("GPL-3.0+")).toBe("GPL-3.0+");
    expect(parseSpdxId("cc0-1.0")).toBeNull();
    expect(parseSpdxId("MIT License")).toBeNull();
    expect(parseSpdxId("")).toBeNull();
    expect(parseSpdxId("A".repeat(65))).toBeNull();
  });

  it("needs the text for another licence", () => {
    expect(licenseReady({ license: "cc0", spdxId: "", licenseText: "" })).toBe(true);
    expect(licenseReady({ license: "other", spdxId: "CC-BY-4.0", licenseText: "" })).toBe(false);
    expect(licenseReady({ license: "other", spdxId: "CC-BY-4.0", licenseText: "Attribution 4.0" })).toBe(true);
    expect(draftReady({ ...draft, license: "other", spdxId: "bad id", licenseText: "x" }, false)).toBe(false);
  });
});
