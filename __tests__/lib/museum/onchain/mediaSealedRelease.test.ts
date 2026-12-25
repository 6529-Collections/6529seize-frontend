/**
 * @jest-environment node
 */
// The media layer reads file indexes from sealed releases only: a release
// the registry has opened and not sealed can still take records, so its
// index names neither the images nor the source files a page links.
import { keccak256, sha256, toBytes, type Hex } from "viem";
import { cidToText, rawCidFromSha256 } from "@/lib/museum/onchain/cid";
import type { CidFetcher } from "@/lib/museum/onchain/ipfs";
import { canonicalizeJsonBytes } from "@/lib/museum/onchain/jcs";
import { loadOnchainMedia } from "@/lib/museum/onchain/media";
import type { RegistryRelease } from "@/lib/museum/onchain/registry";

const encoder = new TextEncoder();

function file(bytes: Uint8Array) {
  const digest = sha256(bytes);
  return { bytes, digest: digest.slice(2), cid: rawCidFromSha256(digest) };
}

type File = ReturnType<typeof file>;

function entry(item: File) {
  return {
    sha256: item.digest,
    bytes: item.bytes.length,
    cid: cidToText(item.cid),
  };
}

function indexOf(files: Record<string, File>): File {
  return file(
    canonicalizeJsonBytes({
      kind: "6529-provenance file index v1",
      catalog: "6529NM-PUBCAT-test",
      files: Object.fromEntries(
        Object.entries(files).map(([path, item]) => [path, entry(item)])
      ),
    })
  );
}

function release(id: number, rootCid: Hex, isSealed: boolean): RegistryRelease {
  return {
    releaseId: id,
    isSealed,
    openedAt: 1,
    sealedAt: isSealed ? 2 : 0,
    firstSequence: 1,
    recordCount: 0,
    openedBy: "0x87BD1Be4FbDEf9251C318b4870542217AA2AdB68",
    manifestCid: "0x",
    manifestHash: {
      algorithm: 1,
      digest: keccak256(toBytes("catalog")),
      canonicalizationId: keccak256(toBytes("RFC8785_JCS")),
    },
    rootCid,
    sourceCommit: "0x92966f2836ebf2af06edfe0fe2cff25041307c92",
    label: "",
  };
}

function fetcher(files: readonly File[]): CidFetcher {
  const store = new Map(files.map((item) => [item.cid.toLowerCase(), item]));
  return async (cid, accept) => {
    const found = store.get(cid.toLowerCase());
    if (found === undefined) return null;
    return {
      bytes: found.bytes,
      host: "media.6529.io",
      accepted: accept?.(found.bytes) ?? true,
    };
  };
}

const essay = file(encoder.encode("# An essay"));
const essayInOpenRelease = file(encoder.encode("# An essay, not yet sealed"));
const note = file(encoder.encode("a note in the open release"));
const sealedIndex = indexOf({ "docs/essay.md": essay });
const openIndex = indexOf({
  "docs/essay.md": essayInOpenRelease,
  "notes/open.md": note,
});
const store = fetcher([sealedIndex, openIndex]);

describe("loadOnchainMedia and open releases", () => {
  it("reads the latest sealed release's index, not an open one after it", async () => {
    const media = await loadOnchainMedia(
      [release(3, sealedIndex.cid, true), release(4, openIndex.cid, false)],
      store
    );
    expect(media.index).toMatchObject({ state: "verified", releaseId: 3 });
    // Source files resolve through sealed indexes only.
    expect(media.fileCids).toEqual({ "docs/essay.md": cidToText(essay.cid) });
  });

  it("reports no index when the only release that names one is open", async () => {
    const media = await loadOnchainMedia(
      [release(1, "0x", true), release(2, openIndex.cid, false)],
      store
    );
    expect(media.index.state).toBe("absent");
    expect(media.index.releaseId).toBeNull();
    expect(media.fileCids).toEqual({});
  });
});
