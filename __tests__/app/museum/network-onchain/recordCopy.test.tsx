import { renderToStaticMarkup } from "react-dom/server";
import type { Hex } from "viem";
import {
  accountText,
  fileSummary,
  formatRecordDate,
  tokenText,
  usesList,
} from "@/app/museum/network-onchain/_components/labels";
import {
  DecisionStatement,
  recordTitle,
  stateDetail,
} from "@/app/museum/network-onchain/records/_components/RecordSummary";
import type { OnchainMuseumRecord } from "@/lib/museum/onchain/museum";
import type { OnchainMuseumView } from "@/lib/museum/onchain/presentation";

const CENTURY =
  "eip155:1/erc721:0xa7d8d9ef8d8ce8992df33d8b8cf4aebabd5bd270/100000031";
const DROP =
  "https://6529.io/waves/5f207393-5418-4a75-8738-e40edb44a94d?drop=002bfa4f";

describe("reading forms of record values", () => {
  it("describes a token in words", () => {
    expect(tokenText(CENTURY, "Art Blocks Curated")).toBe(
      "Ethereum, Art Blocks Curated contract 0xa7d8…d270, token 100000031"
    );
    expect(tokenText(CENTURY, null)).toBe(
      "Ethereum, contract 0xa7d8…d270, token 100000031"
    );
    expect(tokenText("not a token", null)).toBeNull();
  });

  it("describes an account in words", () => {
    expect(
      accountText("eip155:11155111:0x10e1c00d13c9281d9aed0c8581c41fea95c2bc03")
    ).toBe("Sepolia test network, 0x10e1…bc03");
    expect(
      accountText("eip155:5:0x10e1c00d13c9281d9aed0c8581c41fea95c2bc03")
    ).toBe("chain eip155:5, 0x10e1…bc03");
  });

  it("formats ISO dates and keeps years", () => {
    expect(formatRecordDate("2026-08-01T22:55:00Z")).toBe("Aug 1, 2026");
    expect(formatRecordDate("2026-08-02")).toBe("Aug 2, 2026");
    expect(formatRecordDate("2023")).toBe("2023");
  });

  it("states a file by role, kind, format and size", () => {
    expect(fileSummary("derivative", "image/webp", 510_514)).toBe(
      "Derivative: Image (WebP), 499 KB"
    );
    expect(fileSummary(null, "text/markdown", 353)).toBe(
      "Text (Markdown), 353 bytes"
    );
    expect(fileSummary(null, null, null)).toBe("File");
  });

  it("lists refused uses as words", () => {
    expect(usesList(["ai_training", "derivative_use", "print"])).toBe(
      "AI training, derivative use, and print"
    );
    expect(usesList(["new_use"])).toBe("New use");
  });
});

describe("DecisionStatement", () => {
  it("reads an assembled accession statement as a sentence", () => {
    const stored =
      "Accession 6529NM.2026.001: 7 objects (6529NM.2026.001.01, 6529NM.2026.001.02, 6529NM.2026.001.03, 6529NM.2026.001.04, 6529NM.2026.001.05, 6529NM.2026.001.06, 6529NM.2026.001.07) accessioned by 6529 Network Museum; acquisition method: donation; acceptance date: 2026-08-01T22:55:00Z.";
    const html = renderToStaticMarkup(<DecisionStatement statement={stored} />);
    expect(html).toContain(
      "6529 Network Museum accessioned 7 objects, 6529NM.2026.001.01 to .07, received by donation and accepted on Aug 1, 2026."
    );
    expect(html).toContain("<details");
    expect(html).toContain(stored);
  });

  it("shows any other statement as stored", () => {
    const stored = "The Museum accepts this exact token.";
    expect(renderToStaticMarkup(<DecisionStatement statement={stored} />)).toBe(
      stored
    );
  });
});

function record(
  subjectId: string,
  fields: Partial<OnchainMuseumRecord> & {
    readonly profile?: unknown;
  }
): OnchainMuseumRecord {
  return {
    subjectId: subjectId as Hex,
    state: "verified",
    text: null,
    cidMatches: true,
    label: subjectId,
    content: null,
    ...fields,
  } as unknown as OnchainMuseumRecord;
}

function profile(
  recordType: string,
  kind: string,
  body: Readonly<Record<string, unknown>>
) {
  return {
    recordType,
    kind,
    body,
    localId: "X",
    ns: "museum",
    effectiveAt: "2026-08-08T10:15:02Z",
    status: "active",
    about: [],
    profileVersion: "PRV_PROFILE_V1.2",
    revisionReason: null,
    assertionMode: null,
    lang: "en",
  };
}

describe("recordTitle", () => {
  const observation = record("0x01", {
    profile: profile("PRV_OBSERVATION", "api_status", {
      target: DROP,
      observed_to: "2026-08-08T10:15:02Z",
      result: { source_status: "WINNER", rater_count: 29 },
    }),
  });
  const set = record("0x02", {
    profile: profile("PRV_ENTITY", "set", {}),
    content: {
      kind: "json",
      payload: { evidence: [{ ref: DROP, label: "Readback" }] },
    },
  });
  const object = record("0x03", {
    profile: profile("PRV_ENTITY", "object", {
      identifiers: [
        { scheme: "accession_number", value: "6529NM.2026.001.01" },
      ],
    }),
  });
  const labels: Readonly<Record<string, string>> = {
    "0x01": "Status observation, Aug 8, 2026",
    "0x02": "Conflict at Its Edges",
    "0x03": "CENTURY #31",
  };
  function view(records: OnchainMuseumRecord[]): OnchainMuseumView {
    return {
      snapshot: { records },
      labelOf: (item: OnchainMuseumRecord) =>
        labels[item.subjectId] ?? item.label,
      groupKeyOf: (item: OnchainMuseumRecord) =>
        item.subjectId === "0x02" ? "acquisition" : null,
    } as unknown as OnchainMuseumView;
  }

  it("titles a status observation by what it was about and what it found", () => {
    expect(recordTitle(view([observation, set]), observation)).toBe(
      "Status of the Conflict at Its Edges drop on Aug 8, 2026: Winner"
    );
  });

  it("names the observed host when no record cites the page", () => {
    expect(recordTitle(view([observation]), observation)).toBe(
      "Status of a 6529.io drop on Aug 8, 2026: Winner"
    );
  });

  it("titles an accessioned object with its number", () => {
    expect(recordTitle(view([object]), object)).toBe(
      "CENTURY #31, accessioned object 6529NM.2026.001.01"
    );
  });
});

describe("stateDetail", () => {
  it("says what a verified record matches, without claiming its bytes are on-chain", () => {
    const entity = record("0x04", {
      profile: profile("PRV_ENTITY", "work", {}),
    });
    const detail = stateDetail(entity, false);
    expect(detail).toBe(
      "This record matches the hash the Museum stored in the registry and its IPFS content ID."
    );
    expect(detail).not.toMatch(/on-chain/u);
  });

  it("adds the text's SHA-256 for a text", () => {
    const text = record("0x05", {
      profile: profile("PRV_DOCUMENT", "essay", {}),
      text: { state: "verified" } as OnchainMuseumRecord["text"],
    });
    expect(stateDetail(text, false)).toBe(
      "This record matches the hash the Museum stored in the registry and its IPFS content ID. The text also matches its SHA-256."
    );
  });
});
