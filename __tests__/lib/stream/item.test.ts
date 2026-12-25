import { ITEM_KIND } from "@6529-collections/stream-sdk";

import fixture from "@/__tests__/fixtures/stream/r8-independent-start.json";
import {
  buildItem,
  encodeIndependentMint,
  itemFromStartCalldata,
  itemHashOf,
  mediaHashOf,
  startsFromCalldata,
} from "@/lib/stream/item";
import { encodeFunctionData, multicall3Abi, type Hex } from "viem";

// These vectors were recorded on r9 (its "6529 Works" signing names and hash labels).
window.localStorage.setItem("stream-sepolia-instance", "r9");

describe("6529 Works item encoding", () => {
  const decoded = itemFromStartCalldata(fixture.input as Hex, false);

  it("reads the item back out of an Independent Stream start on r8", () => {
    expect(decoded).not.toBeNull();
    expect(decoded?.item.kind).toBe(ITEM_KIND.EDITION_MASTER);
    expect(decoded?.media).toHaveLength(1);
  });

  it("hashes the item exactly as the contract stored it", () => {
    expect(itemHashOf(decoded!.item)).toBe(fixture.itemHash);
  });

  it("encodes the mint request the same way the start sent it", () => {
    const encoded = encodeIndependentMint(decoded!.item, decoded!.media);
    expect(fixture.input.toLowerCase()).toContain(encoded.slice(2).toLowerCase());
  });

  it("rebuilds the same item from its parts", () => {
    const item = decoded!.item;
    const rebuilt = buildItem({
      artist: item.parties[0]!.account,
      collectionId: item.collectionId,
      contentHash: item.contentHash,
      primaryFileId: decoded!.media[0]!.fileId,
      recordFileId: item.recordFileId,
      cc0TextFileId: item.license.textFileId,
      edition: { maxCount: item.edition.maxCount },
    });
    expect(rebuilt.mediaHash).toBe(mediaHashOf(decoded!.media));
    expect(itemHashOf(rebuilt)).toBe(fixture.itemHash);
  });

  it("ignores calldata of other calls", () => {
    expect(itemFromStartCalldata("0x12345678", false)).toBeNull();
  });
});

describe("startsFromCalldata", () => {
  const TARGET = "0x502BAD250caC71BB533d3B2E93fA828ab5A1fd22";
  const start = fixture.input as Hex;
  const batch = encodeFunctionData({
    abi: multicall3Abi,
    functionName: "aggregate3",
    args: [
      [
        { target: TARGET, allowFailure: false, callData: "0x12345678" },
        { target: TARGET, allowFailure: false, callData: start },
        { target: TARGET, allowFailure: false, callData: start },
      ],
    ],
  });

  it("reads a direct start as one start", () => {
    const starts = startsFromCalldata(start, false);
    expect(starts).toHaveLength(1);
    expect(itemHashOf(starts[0]!.item)).toBe(fixture.itemHash);
  });

  it("reads each start inside a Multicall3 batch and skips the other calls", () => {
    const starts = startsFromCalldata(batch, false);
    expect(starts).toHaveLength(2);
    for (const started of starts) expect(itemHashOf(started.item)).toBe(fixture.itemHash);
    // The batch holds Independent starts: a curated token finds none in it.
    expect(startsFromCalldata(batch, true)).toEqual([]);
  });

  it("answers nothing for any other calldata", () => {
    expect(startsFromCalldata("0x12345678", false)).toEqual([]);
    expect(startsFromCalldata("0x", false)).toEqual([]);
  });
});
