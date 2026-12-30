/**
 * @jest-environment node
 */
import { draftMedia, draftReady, requiresIpfs, worksForIpfs, type Draft } from "@/lib/stream/createDraft";

const original = { bytes: new Uint8Array(205_000), mimeType: "image/png", name: "test.png" };
const prepared = { bytes: new Uint8Array(1024), mimeType: "image/webp" };

it("keeps an eligible original when every compression attempt is too large", () => {
  const media = draftMedia(null, original);
  expect(media?.ipfsOnly).toBe(true);
  const draft: Draft = {
    media, moreWorks: [], storage: "ipfs", title: "Large", description: "",
    artistName: "", royalty: "0", editions: false, cap: "", license: "cc0",
    spdxId: "", licenseText: "", preview: false, collaborators: [], shelve: false,
  };
  expect(draftReady(draft, true)).toBe(true);
  expect(requiresIpfs(draft)).toBe(true);
  expect(worksForIpfs(draft)).toEqual([original]);
  expect(draftReady({ ...draft, storage: "onchain" }, true)).toBe(false);
  expect(draftMedia(null, undefined)).toBeNull();
});

it("does not offer on-chain fallback if another work requires IPFS", () => {
  const media = draftMedia(prepared, original);
  expect(requiresIpfs({ media, moreWorks: [] })).toBe(false);
  expect(media?.bytes).toBe(prepared.bytes);
  const extra = { media: draftMedia(null, original), title: "second", description: "" };
  expect(requiresIpfs({ media, moreWorks: [extra] })).toBe(true);
});
