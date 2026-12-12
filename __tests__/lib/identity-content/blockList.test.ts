import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { hexToBytes } from "viem";
import {
  BLOCK_LIST_MAX_BYTES,
  cidDigest,
  parseBlockList,
} from "@/lib/identity-content/blockList";
import { contentCidOf } from "@/lib/identity-content/contentCid";
import { base32Encode, base58Encode } from "@/lib/provenance-core/cid";

// Every CID here is made up for the test, from made-up bytes, and so are
// the sample files, which a node's parser reads the same way.
const PICTURE = contentCidOf(new TextEncoder().encode("a picture"));
const BANNER = contentCidOf(new TextEncoder().encode("a banner"));
const OTHER = contentCidOf(new TextEncoder().encode("another picture"));
const digestBytes = hexToBytes(PICTURE.digest);
/** The same digest as a dag-pb CIDv1 and as a CIDv0. */
const DAG_PB = `b${base32Encode(Uint8Array.from([0x01, 0x70, 0x12, 0x20, ...digestBytes]))}`;
const V0 = base58Encode(Uint8Array.from([0x12, 0x20, ...digestBytes]));
/** A CIDv1 whose multihash is blake3 (0x1e), not sha2-256. */
const BLAKE3 = `b${base32Encode(Uint8Array.from([0x01, 0x55, 0x1e, 0x20, ...digestBytes]))}`;

const file = (text: string) => new TextEncoder().encode(text);
const parse = (...lines: string[]) => parseBlockList(file(lines.join("\n")));

describe("cidDigest", () => {
  it("reads the sha2-256 digest of a raw CID, a dag-pb CID and a CIDv0 alike", () => {
    expect(cidDigest(PICTURE.text)).toBe(PICTURE.digest);
    expect(cidDigest(DAG_PB)).toBe(PICTURE.digest);
    expect(V0).toHaveLength(46);
    expect(cidDigest(V0)).toBe(PICTURE.digest);
  });

  // The last character of a base32 CID carries 2 spare bits, which must be 0.
  const lastIndex = "abcdefghijklmnopqrstuvwxyz234567".indexOf(
    PICTURE.text.at(-1)!
  );
  const spareBitsSet = `${PICTURE.text.slice(0, -1)}${"abcdefghijklmnopqrstuvwxyz234567"[lastIndex | 1]}`;

  it.each([
    ["another hash function", BLAKE3],
    ["a truncated CID", PICTURE.text.slice(0, -1)],
    ["non-zero spare bits", spareBitsSet],
    ["upper-case base32", PICTURE.text.toUpperCase()],
    ["a path", `${PICTURE.text}/a.png`],
    ["hex", PICTURE.hex],
    [
      "bytes after the digest",
      `b${base32Encode(Uint8Array.from([0x01, 0x55, 0x12, 0x20, ...digestBytes, 0]))}`,
    ],
  ])("reads no digest from %s", (_, text) => {
    expect(cidDigest(text)).toBeNull();
  });
});

describe("parseBlockList", () => {
  it("reads the header and the items after it", () => {
    expect(
      parse(
        "version: 1",
        "name: 6529 block list",
        'sequence: "3"',
        "hints:",
        "  gateway: example",
        "---",
        "# a comment",
        `/ipfs/${PICTURE.text} reason:copyright`,
        "",
        `/ipfs/${BANNER.text}/* reason:privacy`,
        ""
      )
    ).toEqual(new Set([PICTURE.digest, BANNER.digest]));
  });

  it("reads a file with no header", () => {
    expect(parse(`/ipfs/${PICTURE.text}`)).toEqual(new Set([PICTURE.digest]));
  });

  it("blocks by digest, whatever the codec or version", () => {
    expect(parse(`/ipfs/${DAG_PB}`)).toEqual(new Set([PICTURE.digest]));
    expect(parse(`/ipfs/${V0}`)).toEqual(new Set([PICTURE.digest]));
  });

  it("trims each item line before reading it", () => {
    expect(parse(` \t/ipfs/${PICTURE.text}  reason:spam \t`)).toEqual(
      new Set([PICTURE.digest])
    );
  });

  it("lets the last line naming a digest decide", () => {
    expect(
      parse(
        `/ipfs/${PICTURE.text}`,
        `!/ipfs/${PICTURE.text}`,
        `/ipfs/${BANNER.text}`,
        `!/ipfs/${OTHER.text}`
      )
    ).toEqual(new Set([BANNER.digest]));
    expect(parse(`!/ipfs/${DAG_PB}`, `/ipfs/${PICTURE.text}`)).toEqual(
      new Set([PICTURE.digest])
    );
  });

  it("drops one CR before each LF", () => {
    expect(
      parseBlockList(file(`version: 1\r\n---\r\n/ipfs/${PICTURE.text}\r\n`))
    ).toEqual(new Set([PICTURE.digest]));
  });

  it("reads a bare CID as no rule: it neither blocks nor unblocks", () => {
    expect(parse(PICTURE.text)).toEqual(new Set());
    expect(parse(`/ipfs/${PICTURE.text}`, `!${PICTURE.text}`)).toEqual(
      new Set([PICTURE.digest])
    );
    // The ! must come right before /ipfs/.
    expect(parse(`/ipfs/${PICTURE.text}`, `! /ipfs/${PICTURE.text}`)).toEqual(
      new Set([PICTURE.digest])
    );
  });

  it("skips every rule it can't read, and reads the rest", () => {
    expect(
      parse(
        `/ipfs/${PICTURE.text}/a.png`,
        `/ipns/${PICTURE.text}`,
        `//${PICTURE.digest.slice(2)}`,
        `/ipfs/${BLAKE3}`,
        "/ipfs/bafkreinotacid",
        `/ipfs/${BANNER.text}`
      )
    ).toEqual(new Set([BANNER.digest]));
  });

  it("skips an item line over 4,096 bytes once trimmed", () => {
    const rule = `/ipfs/${PICTURE.text} reason:`;
    const exact = `${rule}${"x".repeat(4096 - rule.length)}`;
    expect(parse(`  ${exact}  `)).toEqual(new Set([PICTURE.digest]));
    expect(parse(`${exact}x`, `/ipfs/${BANNER.text}`)).toEqual(
      new Set([BANNER.digest])
    );
  });

  it.each([
    ["a version other than 1", ["version: 2"], "not version 1"],
    ["an empty version", ["version:"], "not version 1"],
    ["a header line with no key", ["version: 1", "just words"], "no key"],
    ["a sequence that isn't a number", ["sequence: 3a"], "not a number"],
    [
      "a sequence over a u64",
      ["sequence: 18446744073709551616"],
      "not a number",
    ],
  ])("refuses the whole file for %s", (_, header, message) => {
    expect(() => parse(...header, "---", `/ipfs/${PICTURE.text}`)).toThrow(
      message
    );
  });

  it("keeps a byte order mark, so that the key after it isn't read", () => {
    expect(parse("﻿version: 2", "---", `/ipfs/${PICTURE.text}`)).toEqual(
      new Set([PICTURE.digest])
    );
  });

  it("reads no header when the --- line starts at byte 1,048,576, CRs counted", () => {
    const head = [
      "version: 2",
      ...Array.from({ length: 262 }, () => `#${"x".repeat(3999)}`),
      `#${"x".repeat(99)}`,
    ].join("\r\n");
    const text = `${head}\r\n---\r\n/ipfs/${PICTURE.text}\r\n`;
    const dashes = file(`${head}\r\n`).length;
    expect(dashes).toBeGreaterThanOrEqual(1_048_576);
    // Without its CRs, the line would start within the first 1 MiB.
    expect(dashes - 264).toBeLessThan(1_048_576);
    // With no header, "version: 2" and "---" are rules it can't read.
    expect(parseBlockList(file(text))).toEqual(new Set([PICTURE.digest]));
  });

  it("refuses a file over 8 MiB or over 1,048,576 rule lines", () => {
    const line = `/ipfs/${PICTURE.text}\n`;
    expect(() =>
      parseBlockList(
        file(line.repeat(Math.ceil((BLOCK_LIST_MAX_BYTES + 1) / line.length)))
      )
    ).toThrow("over 8 MiB");
    // Rules it skips count too.
    expect(() => parseBlockList(file("x\n".repeat(1_048_577)))).toThrow(
      "too many lines"
    );
    expect(parseBlockList(file("x\n".repeat(1_048_576)))).toEqual(new Set());
  });

  it("refuses a file that isn't UTF-8", () => {
    const bytes = Uint8Array.from([...file(`/ipfs/${PICTURE.text}\n`), 0xff]);
    expect(() => parseBlockList(bytes)).toThrow();
  });
});

describe("the block list samples a node's parser reads", () => {
  const dir = path.join(
    __dirname,
    "../../fixtures/identity-content-block-list"
  );
  const sample = (name: string) => readFileSync(path.join(dir, name));
  const expected = JSON.parse(sample("expected.json").toString("utf8")) as {
    readonly "accepted.deny": {
      readonly blocked: Record<string, string>;
      readonly sha256: string;
    };
    readonly "refused-version.deny": { readonly sha256: string };
    readonly "refused-header.deny": { readonly sha256: string };
  };
  const bytesOf = (name: keyof typeof expected) => {
    const bytes = sample(name);
    // The files are byte for byte the samples, CRLF line ends included.
    expect(createHash("sha256").update(bytes).digest("hex")).toBe(
      expected[name].sha256
    );
    return new Uint8Array(bytes);
  };

  it("keeps the sample's five digests", () => {
    expect(parseBlockList(bytesOf("accepted.deny"))).toEqual(
      new Set(
        Object.keys(expected["accepted.deny"].blocked).map((hex) => `0x${hex}`)
      )
    );
  });

  it.each([["refused-version.deny"], ["refused-header.deny"]] as const)(
    "refuses %s whole",
    (name) => {
      expect(() => parseBlockList(bytesOf(name))).toThrow();
    }
  );
});
