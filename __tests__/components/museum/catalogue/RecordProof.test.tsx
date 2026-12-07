import { render, screen } from "@testing-library/react";
import {
  RecordProof,
  releaseText,
  versionText,
} from "@/components/museum/catalogue/RecordProof";
import type {
  CatalogueSource,
  RecordProof as Proof,
} from "@/lib/museum/catalogue/types";

const source: CatalogueSource = {
  source: "fixture",
  chainId: 11155111,
  registryAddress: null,
  blockNumber: null,
  blockHash: null,
  blockTimestamp: null,
  records: 10,
  verified: 10,
  releases: 4,
  openReleases: [4],
  loadedAt: "2026-12-06T00:00:00.000Z",
  custodyAccount: null,
};

function proof(overrides: Partial<Proof>): Proof {
  return {
    subjectId: `0x${"ab".repeat(32)}`,
    recordType: "PRV_ENTITY",
    kind: "work",
    versionCount: 2,
    version: 2,
    sequence: 40,
    releaseId: 3,
    digest: null,
    cid: null,
    transactionHash: null,
    blockNumber: null,
    ...overrides,
  };
}

describe("versionText", () => {
  it("names the version the page shows, the newest not deleted", () => {
    expect(versionText({ versionCount: 1, version: 1 })).toBe("Version 1");
    expect(versionText({ versionCount: 2, version: 2 })).toBe("Version 2 of 2");
    // Version 2 was deleted, so the page holds version 1.
    expect(versionText({ versionCount: 2, version: 1 })).toBe(
      "Version 1 of 2; version 2 was deleted"
    );
    expect(versionText({ versionCount: 4, version: 1 })).toBe(
      "Version 1 of 4; versions 2 to 4 were deleted"
    );
  });

  it("takes the last version when no number is recorded", () => {
    expect(versionText({ versionCount: 3, version: null })).toBe(
      "Version 3 of 3"
    );
  });
});

describe("releaseText", () => {
  it("marks a release the registry has not sealed", () => {
    expect(releaseText(3, [4])).toBe("Release 3");
    expect(releaseText(4, [4])).toBe("Release 4, still open to new records");
  });
});

describe("RecordProof", () => {
  it("shows the held version's number after a later version was deleted", () => {
    render(<RecordProof proof={proof({ version: 1 })} source={source} />);
    expect(
      screen.getByText("Version 1 of 2; version 2 was deleted")
    ).toBeInTheDocument();
    expect(screen.queryByText("Version 2 of 2")).not.toBeInTheDocument();
    expect(screen.getByText("Release 3")).toBeInTheDocument();
  });

  it("marks a record in an open release", () => {
    render(<RecordProof proof={proof({ releaseId: 4 })} source={source} />);
    expect(screen.getByText("Version 2 of 2")).toBeInTheDocument();
    expect(
      screen.getByText("Release 4, still open to new records")
    ).toBeInTheDocument();
  });
});
