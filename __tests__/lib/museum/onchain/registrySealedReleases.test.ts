/**
 * @jest-environment node
 */
// While a release is open, the Museum is midway through publishing it, over several Safe
// transactions. The registry read gives the registry as its sealed releases leave it, so the
// pages, their counts and Verify agree at every block. The model below follows the contract's
// state changes for releases (REL-2 to REL-6), deletions (DEL-4 to DEL-7) and a publish that
// restores a deleted subject, and refuses what REL-2, REL-5, DEL-4 and DEL-5 refuse. Its one actor
// is the owner, who may restore a subject (DEL-6). The fake client answers the reads
// `readRegistrySnapshot` makes from the model's state.
import {
  ContractFunctionExecutionError,
  ContractFunctionRevertedError,
  encodeErrorResult,
  pad,
  parseAbi,
  stringToHex,
  zeroAddress,
  zeroHash,
  type Hex,
  type PublicClient,
} from "viem";
import { PROVENANCE_REGISTRY_READ_ABI } from "@/lib/museum/onchain/abi";
import {
  ERC165_INTERFACE_ID,
  ONCHAIN_MUSEUM_SOURCE,
} from "@/lib/museum/onchain/constants";
import { releaseCheck } from "@/lib/museum/onchain/museum";
import {
  readRegistrySnapshot,
  RegistryTrustError,
  type RegistrySnapshot,
} from "@/lib/museum/onchain/registry";

jest.mock("@/lib/museum/onchain/constants", () => {
  const actual = jest.requireActual("@/lib/museum/onchain/constants");
  const { keccak256: hash } = jest.requireActual("viem");
  return {
    ...actual,
    ONCHAIN_MUSEUM_SOURCE: {
      ...actual.ONCHAIN_MUSEUM_SOURCE,
      build: {
        ...actual.ONCHAIN_MUSEUM_SOURCE.build,
        runtimeCodeHash: hash("0x60806040"),
      },
    },
  };
});

const CODE: Hex = "0x60806040";

const CURRENT_ERRORS = parseAbi([
  "error SubjectIsDeleted(bytes32 subjectId)",
  "error NoCurrentVersion(bytes32 subjectId)",
]);

interface ModelVersion {
  readonly sequence: number;
  readonly releaseId: number;
  deleted: boolean;
  deletionId: number;
}

interface ModelSubject {
  readonly id: Hex;
  readonly firstSequence: number;
  readonly versions: ModelVersion[];
  deleted: boolean;
  deletionId: number;
}

interface ModelRelease {
  readonly releaseId: number;
  readonly firstSequence: number;
  isSealed: boolean;
  recordCount: number;
}

interface ModelDeletion {
  readonly subjectId: Hex;
  readonly fromVersion: number;
  readonly toVersion: number;
  readonly deletedCount: number;
  readonly wholeSubject: boolean;
}

function idOf(name: string): Hex {
  return pad(stringToHex(name), { size: 32, dir: "right" });
}

/** A registry's state, changed as the contract changes it. */
class ModelRegistry {
  readonly subjects: ModelSubject[] = [];
  readonly releases: ModelRelease[] = [];
  readonly deletions: ModelDeletion[] = [];
  sequenceCount = 0;

  open(): this {
    if (this.releases.at(-1)?.isSealed === false) {
      throw new Error("ReleaseStillOpen");
    }
    this.releases.push({
      releaseId: this.releases.length + 1,
      firstSequence: this.sequenceCount + 1,
      isSealed: false,
      recordCount: 0,
    });
    return this;
  }

  publish(...names: string[]): this {
    const release = this.openRelease();
    for (const name of names) {
      this.sequenceCount += 1;
      let subject = this.subjects.find((item) => item.id === idOf(name));
      if (subject === undefined) {
        subject = {
          id: idOf(name),
          firstSequence: this.sequenceCount,
          versions: [],
          deleted: false,
          deletionId: 0,
        };
        this.subjects.push(subject);
      }
      subject.versions.push({
        sequence: this.sequenceCount,
        releaseId: release.releaseId,
        deleted: false,
        deletionId: 0,
      });
      subject.deleted = false;
    }
    return this;
  }

  seal(): this {
    const release = this.openRelease();
    release.isSealed = true;
    release.recordCount = this.sequenceCount - release.firstSequence + 1;
    return this;
  }

  deleteVersions(name: string, fromVersion: number, toVersion: number): this {
    const subject = this.subject(name);
    if (
      fromVersion < 1 ||
      fromVersion > toVersion ||
      toVersion > subject.versions.length
    ) {
      throw new Error("InvalidVersionRange");
    }
    const range = subject.versions.slice(fromVersion - 1, toVersion);
    if (range.every((version) => version.deleted)) {
      throw new Error("NothingToDelete");
    }
    const deletionId = this.deletions.length + 1;
    let deletedCount = 0;
    for (const version of range) {
      if (version.deleted) continue;
      version.deleted = true;
      version.deletionId = deletionId;
      deletedCount += 1;
    }
    this.deletions.push({
      subjectId: subject.id,
      fromVersion,
      toVersion,
      deletedCount,
      wholeSubject: false,
    });
    return this;
  }

  deleteSubject(name: string): this {
    const subject = this.subject(name);
    if (subject.deleted) throw new Error("SubjectIsDeleted");
    const deletionId = this.deletions.length + 1;
    let deletedCount = 0;
    for (const version of subject.versions) {
      if (version.deleted) continue;
      version.deleted = true;
      version.deletionId = deletionId;
      deletedCount += 1;
    }
    subject.deleted = true;
    subject.deletionId = deletionId;
    this.deletions.push({
      subjectId: subject.id,
      fromVersion: 1,
      toVersion: subject.versions.length,
      deletedCount,
      wholeSubject: true,
    });
    return this;
  }

  private subject(name: string): ModelSubject {
    const subject = this.subjects.find((item) => item.id === idOf(name));
    if (subject === undefined) throw new Error(`no subject ${name}`);
    return subject;
  }

  private openRelease(): ModelRelease {
    const release = this.releases.at(-1);
    if (release === undefined || release.isSealed) {
      throw new Error("no open release");
    }
    return release;
  }
}

function versionAnswer(subject: ModelSubject, number: number) {
  const version = subject.versions[number - 1];
  if (version === undefined) throw new Error(`no version ${number}`);
  return {
    version: number,
    sequence: version.sequence,
    releaseId: version.releaseId,
    schemaId: zeroHash,
    contentHash: {
      algorithm: 1,
      digest: zeroHash,
      canonicalizationId: zeroHash,
    },
    effectiveAt: 0n,
    publishedAt: 0,
    publisher: zeroAddress,
    deleted: version.deleted,
    deletionId: version.deletionId,
    cid: "0x",
    arweaveId: zeroHash,
    label: "",
  };
}

/** `current` reverting, as viem's multicall reports it. */
function currentReverts(subject: ModelSubject): Error {
  const data = encodeErrorResult({
    abi: CURRENT_ERRORS,
    errorName: subject.deleted ? "SubjectIsDeleted" : "NoCurrentVersion",
    args: [subject.id],
  });
  return new ContractFunctionExecutionError(
    new ContractFunctionRevertedError({
      abi: PROVENANCE_REGISTRY_READ_ABI,
      data,
      functionName: "current",
    }),
    {
      abi: PROVENANCE_REGISTRY_READ_ABI,
      args: [subject.id],
      contractAddress: ONCHAIN_MUSEUM_SOURCE.registry,
      functionName: "current",
    }
  );
}

type Call = { functionName: string; args?: readonly unknown[] };

type Entry =
  | { readonly status: "success"; readonly result: unknown }
  | {
      readonly status: "failure";
      readonly error: unknown;
      readonly result: undefined;
    };

/** A change a test makes to one answer of the multicall. */
type Tamper = (call: Call, entry: Entry) => Entry;

/**
 * A client that answers every read from the model's state at one block, each
 * answer passed through `tamper`.
 */
function clientOf(
  model: ModelRegistry,
  tamper: Tamper = (_call, entry) => entry
) {
  const calls: Call[] = [];
  const subjectOf = (id: unknown) => {
    const subject = model.subjects.find((item) => item.id === id);
    if (subject === undefined) throw new Error(`unknown subject ${String(id)}`);
    return subject;
  };
  const answer = (call: Call): unknown => {
    const args = call.args ?? [];
    switch (call.functionName) {
      case "supportsInterface":
        // Not the invalid ID 0xffffffff, which ERC-165 requires it to deny.
        return (
          args[0] === ONCHAIN_MUSEUM_SOURCE.build.interfaceId ||
          args[0] === ERC165_INTERFACE_ID
        );
      case "owner":
        return ONCHAIN_MUSEUM_SOURCE.owner;
      case "frozen":
        return false;
      case "successor":
        return zeroAddress;
      case "subjectCount":
        return BigInt(model.subjects.length);
      case "releaseCount":
        return model.releases.length;
      case "deletionCount":
        return model.deletions.length;
      case "subjects": {
        const offset = Number(args[0]);
        return model.subjects
          .slice(offset, offset + Number(args[1]))
          .map((subject) => subject.id);
      }
      case "getRelease": {
        const release = model.releases[Number(args[0]) - 1];
        if (release === undefined) throw new Error("unknown release");
        return {
          releaseId: release.releaseId,
          isSealed: release.isSealed,
          openedAt: 0,
          sealedAt: 0,
          firstSequence: release.firstSequence,
          // An open release's count is live: every sequence since its first.
          recordCount: release.isSealed
            ? release.recordCount
            : model.sequenceCount - release.firstSequence + 1,
          openedBy: zeroAddress,
          manifestCid: "0x",
          manifestHash: {
            algorithm: 1,
            digest: zeroHash,
            canonicalizationId: zeroHash,
          },
          rootCid: "0x",
          sourceCommit: "0x",
          label: `Release ${release.releaseId}`,
        };
      }
      case "deletion": {
        const deletion = model.deletions[Number(args[0]) - 1];
        if (deletion === undefined) throw new Error("unknown deletion");
        return { ...deletion, reasonDigest: zeroHash, deletedAt: 0 };
      }
      case "subject": {
        const subject = subjectOf(args[0]);
        return {
          recordType: zeroHash,
          versionCount: subject.versions.length,
          firstSequence: subject.firstSequence,
          deleted: subject.deleted,
          liveVersionCount: subject.versions.filter((item) => !item.deleted)
            .length,
          deletionId: subject.deletionId,
        };
      }
      case "current": {
        const subject = subjectOf(args[0]);
        const index = subject.versions.findLastIndex((item) => !item.deleted);
        if (index === -1) throw currentReverts(subject);
        return versionAnswer(subject, index + 1);
      }
      case "latest": {
        const subject = subjectOf(args[0]);
        return versionAnswer(subject, subject.versions.length);
      }
      case "getVersion":
        return versionAnswer(subjectOf(args[0]), Number(args[1]));
      default:
        // Record types, schemas and canonicalizations: none.
        return 0n;
    }
  };
  const client = {
    getBlock: async () => ({
      number: 12_310_603n,
      hash: `0x${"ab".repeat(32)}`,
      timestamp: 1_800_000_000n,
    }),
    getChainId: async () => ONCHAIN_MUSEUM_SOURCE.chainId,
    getCode: async () => CODE,
    multicall: async ({ contracts }: { contracts: readonly Call[] }) =>
      contracts.map((call) => {
        calls.push(call);
        let entry: Entry;
        try {
          entry = { status: "success", result: answer(call) };
        } catch (error) {
          entry = { status: "failure", error, result: undefined };
        }
        return tamper(call, entry);
      }),
  };
  return { client: client as unknown as PublicClient, calls };
}

async function read(model: ModelRegistry) {
  const { client, calls } = clientOf(model);
  const snapshot = await readRegistrySnapshot(client);
  return { snapshot, calls };
}

/** What the pages and Verify draw on: the releases and every subject. */
function drawn(snapshot: RegistrySnapshot) {
  return { releases: snapshot.releases, subjects: snapshot.subjects };
}

function subjectNamed(snapshot: RegistrySnapshot, name: string) {
  return snapshot.subjects.find((subject) => subject.subjectId === idOf(name));
}

/**
 * Releases 1 and 2 as they were sealed, with the deletions made around them.
 * "W-0100" gets a version in each, and two more in the open release 3 below,
 * like the work that read "Version 4 of 4, Release 16" during release 16.
 */
function sealedReleases(): ModelRegistry {
  return new ModelRegistry()
    .open()
    .publish("W-0100", "corrected", "updated", "withdrawn", "restored")
    .publish("emptied", "earlier", "untouched")
    .seal()
    .open()
    .publish("W-0100", "corrected", "emptied", "earlier")
    .deleteSubject("restored")
    .deleteVersions("emptied", 1, 2)
    .deleteVersions("earlier", 2, 2)
    .seal();
}

/**
 * Release 3, open at the snapshot block: midway, after some of its batches.
 * Deletions made while it is open apply to sealed versions too.
 */
function openReleaseMidway(): ModelRegistry {
  return sealedReleases()
    .open()
    .publish("W-0100", "updated", "new work", "corrected")
    .publish("withdrawn", "restored", "emptied", "earlier", "W-0100")
    .deleteSubject("withdrawn")
    .deleteVersions("corrected", 3, 3);
}

describe("readRegistrySnapshot while a release is open", () => {
  it("gives the registry as its sealed releases leave it", async () => {
    const midway = await read(openReleaseMidway());
    // The same deletion of a sealed version, with release 3 never opened.
    const sealed = await read(sealedReleases().deleteSubject("withdrawn"));

    expect(drawn(midway.snapshot)).toEqual(drawn(sealed.snapshot));
    expect(midway.snapshot.blockNumber).toBe(12_310_603);
  });

  it("shows the last sealed version of a work the open release changes", async () => {
    const { snapshot } = await read(openReleaseMidway());
    const work = subjectNamed(snapshot, "W-0100");
    expect(work?.version).toMatchObject({
      version: 2,
      releaseId: 2,
      deleted: false,
    });
    expect(work?.versionCount).toBe(2);
    // Its two live versions in the open release are not counted.
    expect(work?.liveVersionCount).toBe(2);
    expect(subjectNamed(snapshot, "new work")).toBeUndefined();
    expect(snapshot.releases.map((release) => release.releaseId)).toEqual([
      1, 2,
    ]);
  });

  it("keeps the counts and the release check in step with the records shown", async () => {
    const { snapshot } = await read(openReleaseMidway());
    expect(releaseCheck(snapshot)).toEqual({
      releases: 2,
      records: 8,
      versions: 12,
      releasedVersions: 12,
      matches: true,
    });
    // Verify counts the records with a live version.
    expect(
      snapshot.subjects.filter((subject) => !subject.version.deleted)
    ).toHaveLength(5);
  });

  it("applies a deletion made while the release is open at once", async () => {
    const { snapshot } = await read(openReleaseMidway());
    expect(subjectNamed(snapshot, "withdrawn")).toMatchObject({
      deleted: true,
      deletionId: 4,
      versionCount: 1,
      liveVersionCount: 0,
      version: { version: 1, deleted: true, deletionId: 4 },
    });
  });

  it("applies at once a deletion of the newest version of a subject the open release leaves alone", async () => {
    const midway = await read(
      sealedReleases()
        .open()
        .publish("W-0100", "new work")
        .deleteVersions("corrected", 2, 2)
        .deleteVersions("untouched", 1, 1)
    );
    const sealed = await read(
      sealedReleases()
        .deleteVersions("corrected", 2, 2)
        .deleteVersions("untouched", 1, 1)
    );

    expect(drawn(midway.snapshot)).toEqual(drawn(sealed.snapshot));
    expect(subjectNamed(midway.snapshot, "corrected")).toMatchObject({
      deleted: false,
      versionCount: 2,
      liveVersionCount: 1,
      version: { version: 1, releaseId: 1, deleted: false },
    });
    expect(subjectNamed(midway.snapshot, "untouched")).toMatchObject({
      deleted: false,
      versionCount: 1,
      liveVersionCount: 0,
      version: { version: 1, deleted: true, deletionId: 5 },
    });
    expect(releaseCheck(midway.snapshot).matches).toBe(true);
  });

  it("keeps a subject deleted until a sealed release restores it", async () => {
    const { snapshot } = await read(openReleaseMidway());
    expect(subjectNamed(snapshot, "restored")).toMatchObject({
      deleted: true,
      deletionId: 1,
      versionCount: 1,
      liveVersionCount: 0,
      version: { version: 1, deleted: true },
    });
    expect(subjectNamed(snapshot, "emptied")).toMatchObject({
      deleted: false,
      versionCount: 2,
      liveVersionCount: 0,
      version: { version: 2, deleted: true },
    });
  });

  it("reads earlier versions only for subjects the open release changed", async () => {
    const { calls } = await read(openReleaseMidway());
    const reads = calls
      .filter((call) => call.functionName === "getVersion")
      .map((call) => call.args);
    expect(reads).toEqual(
      expect.arrayContaining([
        [idOf("W-0100"), 3],
        [idOf("W-0100"), 2],
        [idOf("corrected"), 3],
        [idOf("earlier"), 2],
        [idOf("earlier"), 1],
      ])
    );
    expect(reads).not.toContainEqual([idOf("untouched"), 1]);
    // "corrected" reads its open, deleted version 3 and stops at its live
    // version 2, already read.
    expect(reads).not.toContainEqual([idOf("corrected"), 2]);
  });

  it("shows no record and no release while a new registry's first release is open", async () => {
    const model = new ModelRegistry()
      .open()
      .publish("W-0100", "corrected", "updated");
    const { snapshot, calls } = await read(model);
    expect(drawn(snapshot)).toEqual({ releases: [], subjects: [] });
    expect(calls.map((call) => call.functionName)).not.toContain("getVersion");
  });

  it("leaves out a release opened with no version yet, and reads nothing more", async () => {
    const opened = await read(sealedReleases().open());
    const sealed = await read(sealedReleases());
    expect(drawn(opened.snapshot)).toEqual(drawn(sealed.snapshot));
    expect(opened.calls.map((call) => call.functionName)).not.toContain(
      "getVersion"
    );
  });
});

describe("readRegistrySnapshot once every release is sealed", () => {
  it("gives every release and version, with no extra reads", async () => {
    const model = openReleaseMidway().seal();
    const { snapshot, calls } = await read(model);
    expect(snapshot.releases.map((release) => release.releaseId)).toEqual([
      1, 2, 3,
    ]);
    expect(subjectNamed(snapshot, "W-0100")?.version).toMatchObject({
      version: 4,
      releaseId: 3,
    });
    expect(subjectNamed(snapshot, "new work")).toBeDefined();
    expect(releaseCheck(snapshot).matches).toBe(true);
    expect(calls.map((call) => call.functionName)).not.toContain("getVersion");
  });
});

describe("readRegistrySnapshot when reading a version back fails", () => {
  /** Changes the answers to `getVersion` for "updated", which is read back. */
  const atUpdated =
    (change: (entry: Entry) => Entry): Tamper =>
    (call, entry) =>
      call.functionName === "getVersion" && call.args?.[0] === idOf("updated")
        ? change(entry)
        : entry;
  const withFields =
    (fields: Record<string, unknown>) =>
    (entry: Entry): Entry =>
      entry.status === "success"
        ? {
            status: "success",
            result: { ...(entry.result as object), ...fields },
          }
        : entry;

  it.each([
    [
      "`getVersion` reverts",
      atUpdated(() => ({
        status: "failure",
        error: new Error("UnknownVersion"),
        result: undefined,
      })),
    ],
    [
      "`getVersion` answers with another version number",
      atUpdated(withFields({ version: 7 })),
    ],
    [
      "a subject's first version is answered as in the open release",
      atUpdated(withFields({ sequence: 99 })),
    ],
  ] as const)(
    "fails the whole read, so no catalog is drawn from it, when %s",
    async (_case, tamper) => {
      const { client, calls } = clientOf(openReleaseMidway(), tamper);
      const error: unknown = await readRegistrySnapshot(client).catch(
        (caught: unknown) => caught
      );
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message).toBe("registry_read_failed:getVersion");
      // An ordinary read failure, not a wrong registry: the server keeps its
      // last snapshot, shows the Museum as unavailable for 30 seconds, then
      // serves that snapshot again while it retries. Verify says the read
      // failed.
      expect(error).not.toBeInstanceOf(RegistryTrustError);
      expect(
        calls.map((call) => [call.functionName, call.args])
      ).toContainEqual(["getVersion", [idOf("updated"), 1]]);
    }
  );
});
