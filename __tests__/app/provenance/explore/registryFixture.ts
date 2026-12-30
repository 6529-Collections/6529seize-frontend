import type { Address, Hex } from "viem";
import { knownBuilds } from "@/lib/provenance-core/config/builds";
import type {
  Release,
  SubjectSummary,
  Version,
} from "@/lib/provenance-core/registry";
import {
  checkVersion,
  explorerClient,
  readHistory,
  readRecordById,
  readRecordPage,
  readRegistryView,
  type RegistryView,
} from "@/lib/provenance-site/explorer";

export const MUSEUM: Address = "0x03412407fB9B9c38fFBA1046712a6d8cd9D52707";
export const BETA3: Address = "0xD21b24aE64D82685B0752db11Fe6af473999A55C";
export const BETA1: Address = "0x10e1c00D13c9281d9aed0c8581C41fEA95C2bc03";
const SAFE: Address = "0x87BD1Be4FbDEf9251C318b4870542217AA2AdB68";
const ZERO: Address = "0x0000000000000000000000000000000000000000";
const ZERO32: Hex = `0x${"0".repeat(64)}`;
export const TYPE_ID: Hex = `0x${"11".repeat(32)}`;
export const SUBJECT: Hex = `0x${"22".repeat(32)}`;
const V1 = knownBuilds.find((build) => build.name === "v1.0.0")!;

export function view(overrides: Partial<RegistryView> = {}): RegistryView {
  return {
    chainId: 1,
    registry: MUSEUM,
    block: { number: 12_300_000n, finalized: true },
    check: {
      hasCode: true,
      codeHash: V1.runtimeCodeHash,
      codeBytes: V1.runtimeCodeBytes,
      build: V1,
      interfaces: [],
    },
    overview: {
      owner: SAFE,
      pendingOwner: ZERO,
      frozen: false,
      frozenAt: 0,
      successor: ZERO,
      subjectCount: 1,
      sequenceCount: 1,
      releaseCount: 1,
      openReleaseId: 0,
      deletionCount: 0,
      schemaCount: 0,
      recordTypeCount: 1,
      canonicalizationCount: 0,
      ownerCount: 1,
      publisherChangeCount: 0,
    },
    owner: { kind: "safe", owners: [SAFE, SAFE, SAFE], threshold: 2 },
    registrations: {
      canonicalizations: [],
      recordTypes: [{ id: TYPE_ID, literal: "PRV_ENTITY", registeredAt: 1 }],
      schemas: [],
    },
    releases: [
      {
        releaseId: 1,
        isSealed: true,
        openedAt: 1_796_400_000,
        sealedAt: 1_796_410_000,
        firstSequence: 1,
        recordCount: 1,
        openedBy: SAFE,
        sealedBy: SAFE,
        manifestCid: "0x",
        manifestHash: {
          algorithm: 1,
          digest: ZERO32,
          canonicalizationId: ZERO32,
        },
        rootCid: "0x",
        arweaveId: ZERO32,
        sourceCommit: "0x0000000000000000000000000000000000000000",
        label: "Catalog release 1",
      } as Release,
    ],
    ...overrides,
  };
}

export const latest = {
  version: 1,
  sequence: 1,
  releaseId: 1,
  schemaId: ZERO32,
  contentHash: { algorithm: 1, digest: ZERO32, canonicalizationId: ZERO32 },
  effectiveAt: 1_796_400_000n,
  publishedAt: 1_796_400_000,
  publisher: SAFE,
  deleted: false,
  deletionId: 0,
  cid: "0x01551220",
  arweaveId: ZERO32,
  label: "Casey Reas",
} as unknown as Version;

export const summary: SubjectSummary = {
  id: SUBJECT,
  subject: {
    recordType: TYPE_ID,
    versionCount: 1,
    firstSequence: 1,
    deleted: false,
    liveVersionCount: 1,
    deletionId: 0,
  },
  latest,
};

export function resetExplorer() {
  window.history.replaceState(null, "", "/provenance/explore");
  jest.mocked(explorerClient).mockClear();
  jest.mocked(readRegistryView).mockReset();
  jest.mocked(readRecordById).mockReset();
  jest.mocked(readRecordPage).mockReset().mockResolvedValue([summary]);
  jest.mocked(readHistory).mockReset();
  jest.mocked(readHistory).mockResolvedValue([latest]);
  jest.mocked(checkVersion).mockReset().mockResolvedValue({
    status: "matches",
    reason: "match",
    url: "https://ipfs.6529.io/ipfs/x",
    size: 120,
  });
}
