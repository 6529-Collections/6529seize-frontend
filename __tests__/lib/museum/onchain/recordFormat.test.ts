/**
 * @jest-environment node
 */
import type { OnchainMuseumRecord } from "@/lib/museum/onchain/museum";
import {
  byteSize,
  compactIdRange,
  isIsoDate,
  mediaTypeParts,
  parseAccessionStatement,
  parseCaip10,
  parseCaip19,
  profileVersionNumber,
  publishedFileDigests,
  refusedUses,
  sentenceStart,
  shortHex,
  valueWords,
} from "@/lib/museum/onchain/recordFormat";

const CENTURY =
  "eip155:1/erc721:0xa7d8d9ef8d8ce8992df33d8b8cf4aebabd5bd270/100000031";

describe("chain identifiers", () => {
  it("reads a CAIP-19 token", () => {
    expect(parseCaip19(CENTURY)).toEqual({
      namespace: "eip155",
      chainId: "1",
      assetNamespace: "erc721",
      contract: "0xa7d8d9ef8d8ce8992df33d8b8cf4aebabd5bd270",
      tokenId: "100000031",
    });
  });

  it("reads a CAIP-19 asset without a token ID", () => {
    expect(parseCaip19("eip155:1/erc721:0xabc")?.tokenId).toBeNull();
  });

  it("refuses values that are not CAIP-19", () => {
    expect(
      parseCaip19("eip155:1:0xa7d8d9ef8d8ce8992df33d8b8cf4aebabd5bd270")
    ).toBeNull();
    expect(parseCaip19(`${CENTURY}/extra`)).toBeNull();
    expect(parseCaip19("https://6529.io/a/b")).toBeNull();
    expect(parseCaip19(42)).toBeNull();
  });

  it("reads a CAIP-10 account", () => {
    expect(
      parseCaip10("eip155:11155111:0x10e1c00d13c9281d9aed0c8581c41fea95c2bc03")
    ).toEqual({
      namespace: "eip155",
      chainId: "11155111",
      address: "0x10e1c00d13c9281d9aed0c8581c41fea95c2bc03",
    });
    expect(parseCaip10(CENTURY)).toBeNull();
  });

  it("shortens long hex values only", () => {
    expect(shortHex("0xa7d8d9ef8d8ce8992df33d8b8cf4aebabd5bd270")).toBe(
      "0xa7d8…d270"
    );
    expect(shortHex("100000031")).toBe("100000031");
  });
});

describe("dates", () => {
  it("accepts ISO days and instants", () => {
    expect(isIsoDate("2026-08-01")).toBe(true);
    expect(isIsoDate("2026-08-01T22:55:00Z")).toBe(true);
    expect(isIsoDate("2026-08-23T09:46:57.326Z")).toBe(true);
    expect(isIsoDate("2026-08-01T22:55:00+02:00")).toBe(true);
  });

  it("leaves years, words and impossible dates alone", () => {
    expect(isIsoDate("2023")).toBe(false);
    expect(isIsoDate("not established")).toBe(false);
    expect(isIsoDate("2026-13-45T99:00:00Z")).toBe(false);
    expect(isIsoDate(null)).toBe(false);
  });
});

describe("file facts", () => {
  it("names media types by kind and format", () => {
    expect(mediaTypeParts("image/webp")).toEqual({
      kind: "image",
      format: "WebP",
    });
    expect(mediaTypeParts("image/svg+xml")).toEqual({
      kind: "image",
      format: "SVG",
    });
    expect(mediaTypeParts("text/markdown")).toEqual({
      kind: "text",
      format: "Markdown",
    });
    expect(mediaTypeParts("text/html")).toEqual({
      kind: "webPage",
      format: "HTML",
    });
    expect(mediaTypeParts("application/json")).toEqual({
      kind: "data",
      format: "JSON",
    });
    expect(mediaTypeParts("application/x-thing")).toEqual({
      kind: "file",
      format: "THING",
    });
    expect(mediaTypeParts("webp")).toBeNull();
  });

  it("states sizes in the largest binary unit they fill", () => {
    expect(byteSize(353)).toEqual({
      unit: "bytes",
      value: 353,
      fractionDigits: 0,
    });
    const kb = byteSize(510_514);
    expect(kb.unit).toBe("KB");
    expect(Math.round(kb.value)).toBe(499);
    const mb = byteSize(5 * 1024 * 1024);
    expect(mb).toEqual({ unit: "MB", value: 5, fractionDigits: 1 });
  });

  it("reads the digests of published files", () => {
    expect(
      publishedFileDigests([
        { content: { sha256: "0xD28E" } },
        { content: {} },
        "not a file",
      ])
    ).toEqual(["d28e"]);
    expect(publishedFileDigests(undefined)).toEqual([]);
  });
});

describe("reading forms of stored words", () => {
  it("capitalizes a fragment stored in lower case", () => {
    expect(sentenceStart("photographic submission")).toBe(
      "Photographic submission"
    );
    expect(sentenceStart("On-chain generative software")).toBe(
      "On-chain generative software"
    );
    expect(sentenceStart("")).toBe("");
  });

  it("reads codes as words", () => {
    expect(valueWords("WINNER")).toBe("Winner");
    expect(valueWords("amber")).toBe("Amber");
    expect(valueWords("pass_with_conditions")).toBe("Pass with conditions");
    expect(
      valueWords("pass_with_conditions: no red condition is identified")
    ).toBe("Pass with conditions: no red condition is identified");
  });

  it("leaves sentences as written", () => {
    expect(valueWords("Pass with conditions: token identity matches")).toBe(
      "Pass with conditions: token identity matches"
    );
    expect(valueWords("Note: the record says so")).toBe(
      "Note: the record says so"
    );
  });

  it("reads a profile version literal", () => {
    expect(profileVersionNumber("PRV_PROFILE_V1.1")).toBe("1.1");
    expect(profileVersionNumber("PRV_PROFILE_V1.2")).toBe("1.2");
    expect(profileVersionNumber("PRV_PROFILE_V1..2")).toBeNull();
    expect(profileVersionNumber("v1")).toBeNull();
  });
});

describe("accession statements", () => {
  const seven =
    "Accession 6529NM.2026.001: 7 objects (6529NM.2026.001.01, 6529NM.2026.001.02, 6529NM.2026.001.03, 6529NM.2026.001.04, 6529NM.2026.001.05, 6529NM.2026.001.06, 6529NM.2026.001.07) accessioned by 6529 Network Museum; acquisition method: donation; acceptance date: 2026-08-01T22:55:00Z.";

  it("reads the statement the Museum's tooling assembles", () => {
    expect(parseAccessionStatement(seven)).toEqual({
      accession: "6529NM.2026.001",
      count: 7,
      objects: [
        "6529NM.2026.001.01",
        "6529NM.2026.001.02",
        "6529NM.2026.001.03",
        "6529NM.2026.001.04",
        "6529NM.2026.001.05",
        "6529NM.2026.001.06",
        "6529NM.2026.001.07",
      ],
      institution: "6529 Network Museum",
      method: "donation",
      acceptedAt: "2026-08-01T22:55:00Z",
    });
  });

  it("reads a one-object statement", () => {
    const parsed = parseAccessionStatement(
      "Accession 6529NM.2026.003: 1 object (6529NM.2026.003.01) accessioned by 6529 Network Museum; acquisition method: donation; acceptance date: 2026-08-23T09:46:57.326Z."
    );
    expect(parsed?.count).toBe(1);
    expect(parsed?.objects).toEqual(["6529NM.2026.003.01"]);
  });

  it("leaves any other statement to be shown as stored", () => {
    expect(
      parseAccessionStatement(
        "The Museum accepts this exact token for the permanent Collection."
      )
    ).toBeNull();
    expect(
      parseAccessionStatement(seven.replace("7 objects", "6 objects"))
    ).toBeNull();
    expect(
      parseAccessionStatement(seven.replace("2026-08-01T22:55:00Z", "soon"))
    ).toBeNull();
    expect(parseAccessionStatement(null)).toBeNull();
  });
});

describe("compact ID ranges", () => {
  it("shows consecutive numbers as a range", () => {
    expect(
      compactIdRange([
        "6529NM.2026.001.01",
        "6529NM.2026.001.02",
        "6529NM.2026.001.03",
      ])
    ).toEqual({
      kind: "range",
      first: "6529NM.2026.001.01",
      last: ".03",
    });
  });

  it("keeps a single ID and a gapped list as they are", () => {
    expect(compactIdRange(["6529NM.2026.003.01"])).toEqual({
      kind: "single",
      id: "6529NM.2026.003.01",
    });
    expect(compactIdRange(["A.01", "A.03"])).toEqual({
      kind: "list",
      ids: ["A.01", "A.03"],
    });
    expect(compactIdRange(["A.09", "A.10"])).toEqual({
      kind: "range",
      first: "A.09",
      last: ".10",
    });
    expect(compactIdRange(["A.9", "A.10"])).toEqual({
      kind: "list",
      ids: ["A.9", "A.10"],
    });
    expect(compactIdRange([])).toBeNull();
  });
});

describe("refused uses", () => {
  function rightsRecord(ext: unknown): OnchainMuseumRecord {
    return {
      content: { kind: "json", payload: { ext: { museum: ext } } },
      profile: { ns: "museum" },
    } as unknown as OnchainMuseumRecord;
  }

  it("lists the grants the Museum's rights record denies, in order", () => {
    const record = rightsRecord({
      grants: {
        accessibility: { grant_status: "granted_with_conditions" },
        ai_training: { grant_status: "denied" },
        print: { grant_status: "denied" },
        reproduction: { grant_status: "denied" },
      },
    });
    expect(refusedUses(record)).toEqual([
      "ai_training",
      "print",
      "reproduction",
    ]);
  });

  it("is empty without grants", () => {
    expect(refusedUses(rightsRecord({}))).toEqual([]);
  });
});
