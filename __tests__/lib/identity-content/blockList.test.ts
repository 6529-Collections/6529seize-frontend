import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { hexToBytes } from "viem";
import {
  BLOCK_LIST_MAX_BYTES,
  cidDigest,
  EMPTY_BLOCK_LIST,
  isBlocked,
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
const parseAll = (...lines: string[]) => parseBlockList(file(lines.join("\n")));
/** The digests the plain `/ipfs/` rules block. */
const parse = (...lines: string[]) => parseAll(...lines).digests;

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
        .digests
    ).toEqual(new Set([PICTURE.digest]));
  });

  it("reads a bare CID as no rule: it neither blocks nor unblocks", () => {
    expect(parse(PICTURE.text)).toEqual(new Set());
    expect(parse(`/ipfs/${PICTURE.text}`, `!${PICTURE.text}`)).toEqual(
      new Set([PICTURE.digest])
    );
    // As a node reads it, space may follow the !.
    expect(parse(`/ipfs/${PICTURE.text}`, `! /ipfs/${PICTURE.text}`)).toEqual(
      new Set()
    );
  });

  it("skips every rule it can't read, and reads the rest", () => {
    expect(
      parse(
        `/ipfs/${PICTURE.text}/a.png`,
        `/ipns/${PICTURE.text}`,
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
    expect(parseBlockList(file(text)).digests).toEqual(
      new Set([PICTURE.digest])
    );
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
    expect(parseBlockList(file("x\n".repeat(1_048_576)))).toEqual(
      EMPTY_BLOCK_LIST
    );
  });

  it("refuses a file that isn't UTF-8", () => {
    const bytes = Uint8Array.from([...file(`/ipfs/${PICTURE.text}\n`), 0xff]);
    expect(() => parseBlockList(bytes)).toThrow();
  });
});

describe("double hashes (IPIP-383)", () => {
  const hex = (bytes: Uint8Array) =>
    createHash("sha256").update(bytes).digest("hex");
  const textHash = (text: string) => hex(file(text));
  /** The modern rule for PICTURE: sha2-256 of its CIDv0 text, as a CIDv0. */
  const HASHED = `//${base58Encode(Uint8Array.from([0x12, 0x20, ...hexToBytes(`0x${textHash(V0)}`)]))}`;
  /** The legacy rule for PICTURE: sha2-256 of its raw CIDv1 text and "/". */
  const LEGACY = `//${textHash(`${PICTURE.text}/`)}`;

  it("blocks the content IPIP-383's own example names, in any form", () => {
    const list = parseAll("//QmX9dhRcQcKUw3Ws8485T5a9dtjrSCQaUAHnG4iK9i4ceM");
    expect(
      isBlocked(
        list,
        "0x69b215e433bc6c5e537dd21d597fe5c95f5c0bc08be8992cf3c8a11762f40248"
      )
    ).toBe(true);
    expect(isBlocked(list, PICTURE.digest)).toBe(false);
  });

  it("blocks by a modern or a legacy double hash of the content's CID", () => {
    expect(isBlocked(parseAll(HASHED), PICTURE.digest)).toBe(true);
    expect(isBlocked(parseAll(LEGACY), PICTURE.digest)).toBe(true);
    expect(isBlocked(parseAll(HASHED, LEGACY), BANNER.digest)).toBe(false);
    expect(parseAll(HASHED, LEGACY).digests).toEqual(new Set());
  });

  it("blocks no raw content by a legacy hash of a dag-pb CID", () => {
    const list = parseAll(
      // sha2-256 of IPIP-383's dag-pb CID text and "/".
      "//d9d295bde21f422d471a90f2a37ec53049fdf3e5fa3ee2e8f20e10003da429e7"
    );
    expect(list.legacy.size).toBe(1);
    expect(
      isBlocked(
        list,
        "0x85b424b617d9c623770c17bf2b682222a5df907628e76d2de3a0f6b0fbcd1cd1"
      )
    ).toBe(false);
  });

  it.each([
    [
      "another hash function",
      "//gW813G35CnLsy7gRYYHuf63hrz71U1xoLFDVeV7actx6oX",
    ],
    ["upper-case hex", LEGACY.toUpperCase()],
    ["hex one digit short", LEGACY.slice(0, -1)],
    ["a path", `${HASHED}/a.png`],
    ["nothing", "//"],
  ])("skips a double hash of %s", (_, rule) => {
    expect(parseAll(rule)).toEqual(EMPTY_BLOCK_LIST);
  });

  it("unblocks only a rule of its own kind", () => {
    const list = parseAll(
      `/ipfs/${PICTURE.text}`,
      HASHED,
      LEGACY,
      `!${HASHED}`
    );
    expect(list.hashed.size).toBe(0);
    expect(list.legacy.size).toBe(1);
    expect(isBlocked(list, PICTURE.digest)).toBe(true);
    expect(isBlocked(parseAll(HASHED, `!${HASHED}`), PICTURE.digest)).toBe(
      false
    );
  });

  it.each([
    ["names another hash function", ["hints:", "  double_hash_fn: blake3"], 0],
    ["names sha2-256", ["hints:", '  double_hash_fn: "SHA2-256"'], 1],
    [
      "names sha256 last",
      ["hints:", "  double_hash_fn: blake3", "\tdouble_hash_fn: sha256"],
      1,
    ],
    ["sits at the top level", ["double_hash_fn: blake3"], 1],
    ["sits under another map", ["other:", "  double_hash_fn: blake3"], 1],
    [
      "comes after hints has ended",
      ["hints:", "name: x", "  double_hash_fn: blake3"],
      1,
    ],
  ] as const)(
    "reads legacy hashes, or not, when double_hash_fn %s",
    (_, header, legacy) => {
      const list = parseAll(...header, "---", LEGACY, HASHED);
      expect(list.legacy.size).toBe(legacy);
      // Modern rules are read whatever the hint says.
      expect(list.hashed.size).toBe(1);
    }
  );

  it("strips every quote around a header value", () => {
    expect(parse("version: \"'1'\"", "---", `/ipfs/${PICTURE.text}`)).toEqual(
      new Set([PICTURE.digest])
    );
    expect(() => parse("version: 01", "---")).toThrow("not version 1");
  });
});

describe("the block list samples a node's parser reads", () => {
  const dir = path.join(
    __dirname,
    "../../fixtures/identity-content-block-list"
  );
  const sample = (name: string) => readFileSync(path.join(dir, name));
  type Sample = {
    readonly rules: Record<
      "plain" | "hashed" | "legacy",
      Record<string, string>
    >;
    readonly is_blocked: Record<string, string | null>;
    readonly sha256: string;
  };
  const expected = JSON.parse(sample("expected.json").toString("utf8")) as {
    readonly "accepted.deny": Sample;
    readonly "double-hashes-only.deny": Sample;
    readonly "refused-version.deny": { readonly sha256: string };
    readonly "refused-header.deny": { readonly sha256: string };
    readonly digests: Record<string, string>;
  };
  const bytesOf = (name: Exclude<keyof typeof expected, "digests">) => {
    const bytes = sample(name);
    // The files are byte for byte the samples, CRLF line ends included.
    expect(createHash("sha256").update(bytes).digest("hex")).toBe(
      expected[name].sha256
    );
    return new Uint8Array(bytes);
  };
  const keys = (rules: Record<string, string>) =>
    new Set(Object.keys(rules).map((key) => `0x${key}`));

  it.each([["accepted.deny"], ["double-hashes-only.deny"]] as const)(
    "reads %s as the node does",
    (name) => {
      const list = parseBlockList(bytesOf(name));
      const { rules, is_blocked: blocked } = expected[name];
      expect(list).toEqual({
        digests: keys(rules.plain),
        hashed: keys(rules.hashed),
        legacy: keys(rules.legacy),
      });
      for (const [content, digest] of Object.entries(expected.digests)) {
        expect([content, isBlocked(list, `0x${digest}`)]).toEqual([
          content,
          blocked[content] !== null,
        ]);
      }
    }
  );

  it.each([["refused-version.deny"], ["refused-header.deny"]] as const)(
    "refuses %s whole",
    (name) => {
      expect(() => parseBlockList(bytesOf(name))).toThrow();
    }
  );
});
