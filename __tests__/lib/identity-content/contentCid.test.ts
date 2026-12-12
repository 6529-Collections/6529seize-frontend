import { sha256 } from "viem";
import {
  bytesMatchCid,
  contentCidOf,
  contentCidOfHex,
  parseContentCid,
} from "@/lib/identity-content/contentCid";

const BYTES = new TextEncoder().encode("a made-up picture");
const DIGEST = sha256(BYTES).slice(2);

describe("content CIDs", () => {
  it("names bytes as one raw block, in the chain's hex and the document's text", () => {
    const cid = contentCidOf(BYTES);
    expect(cid.hex).toBe(`0x01551220${DIGEST}`);
    expect(cid.digest).toBe(`0x${DIGEST}`);
    // CIDv1, raw, sha2-256, in base32: always "bafkrei" and 52 more.
    expect(cid.text).toMatch(/^bafkrei[a-z2-7]{52}$/);
    expect(parseContentCid(cid.text)).toEqual(cid);
    expect(contentCidOfHex(cid.hex)).toEqual(cid);
    expect(contentCidOfHex(cid.hex.toUpperCase().replace("0X", "0x"))).toEqual(
      cid
    );
  });

  it("checks bytes against the CID", () => {
    const cid = contentCidOf(BYTES);
    expect(bytesMatchCid(BYTES, cid)).toBe(true);
    expect(bytesMatchCid(new TextEncoder().encode("other"), cid)).toBe(false);
  });

  it.each([
    ["a URL", "https://example.com/pfp.png"],
    ["an ipfs URL", `ipfs://${contentCidOf(BYTES).text}`],
    ["upper case", contentCidOf(BYTES).text.toUpperCase()],
    ["a CIDv0", "QmZ41GvrNSPUpSs4mfQy4jxUNudcLM6CXUTFwqtVd2m2XP"],
    // dag-pb (0x70) instead of raw (0x55): a UnixFS file, not one block.
    [
      "a dag-pb CID",
      "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi",
    ],
    ["a short CID", contentCidOf(BYTES).text.slice(0, -1)],
    ["no value", null],
    ["an empty value", ""],
  ])("reads %s as no CID", (_, value) => {
    expect(parseContentCid(value)).toBeNull();
  });

  it("reads only raw sha2-256 CIDs in hex", () => {
    expect(contentCidOfHex(`0x01701220${DIGEST}`)).toBeNull();
    expect(contentCidOfHex(`0x01551220${DIGEST.slice(2)}`)).toBeNull();
    expect(contentCidOfHex("0x")).toBeNull();
  });
});
