/**
 * @jest-environment node
 */
import { toEventSelector } from "viem";
import {
  profileDocFields,
  readLastSignerChange,
  readSafeSigners,
  readSignerIdentity,
  readSignersReport,
  recordedSignerChange,
} from "@/lib/museum/safeSigners";
import { EXAMPLE_PICTURE_CID } from "@/__tests__/utils/avatarSrc";

const TX_ID = "OI6-rpJ2C3Ab4HiZRWt5A1SumhjnYigmSPBPX0ICBj8";

/** A made-up 6529 profile document in the gateway's layout. */
function profileDoc(fields: Record<string, string>): Uint8Array {
  const encoder = new TextEncoder();
  const parts: number[] = [];
  const u32 = (value: number) =>
    parts.push(
      (value >>> 24) & 0xff,
      (value >>> 16) & 0xff,
      (value >>> 8) & 0xff,
      value & 0xff
    );
  const text = (value: string) => {
    const bytes = encoder.encode(value);
    u32(bytes.length);
    parts.push(...bytes);
  };
  text("6529.ProfileDoc.v1");
  parts.push(...new Array<number>(32).fill(1));
  u32(1);
  u32(0);
  parts.push(...new Array<number>(32).fill(2));
  u32(Object.keys(fields).length);
  for (const [key, value] of Object.entries(fields)) {
    text(key);
    text(value);
  }
  u32(0);
  return Uint8Array.from(parts);
}

const SAFE = "0xbECfa2bA5a782D11E1a0e821E8F2e30b6684178c";
const A = "0x1111111111111111111111111111111111111111";
const B = "0x2222222222222222222222222222222222222222";
const DOC = profileDoc({
  classification: "PSEUDONYM",
  displayName: "Signer One",
});

function response(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    arrayBuffer: async () => {
      const view = body as Uint8Array;
      return view.buffer.slice(
        view.byteOffset,
        view.byteOffset + view.byteLength
      );
    },
  } as unknown as Response;
}

/** The gateway: an identity for A with its profile document, none for B. */
const gateway = jest.fn(async (url: string) => {
  if (url.endsWith(`/v1/identities/by-wallet/${A}`)) {
    return response(200, {
      data: { handle: "signer-one", profile: { docCid: "0x0155abcd" } },
    });
  }
  if (url.endsWith("/v1/docs/0x0155abcd")) return response(200, DOC);
  return response(404, { error: { code: "not_found" } });
}) as unknown as typeof fetch;

const added = toEventSelector("AddedOwner(address)");
const executed = toEventSelector("ExecutionSuccess(bytes32,uint256)");
const log = (block: bigint, topic: string, hash: string) => ({
  blockNumber: block,
  transactionHash: hash,
  topics: [topic],
});

function client(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    getBlockNumber: jest.fn(async () => 10_000n),
    readContract: jest.fn(async ({ functionName }: { functionName: string }) =>
      functionName === "getOwners" ? [A, B] : 2n
    ),
    getEnsName: jest.fn(async ({ address }: { address: string }) =>
      address === A ? "signer-one.eth" : null
    ),
    getLogs: jest.fn(async () => []),
    getBlock: jest.fn(async () => ({ timestamp: 1_796_500_000n })),
    ...overrides,
  };
}

describe("profileDocFields", () => {
  it("reads the fields of a 6529 profile document", () => {
    expect(profileDocFields(DOC)).toEqual({
      classification: "PSEUDONYM",
      displayName: "Signer One",
    });
  });

  it("gives no fields for anything else", () => {
    expect(profileDocFields(Uint8Array.from([0, 0, 0, 3, 97, 98, 99]))).toEqual(
      {}
    );
    expect(profileDocFields(DOC.subarray(0, 60))).toEqual({});
  });
});

describe("readSignerIdentity", () => {
  it("gives the handle and the profile's display name", async () => {
    await expect(readSignerIdentity(A, gateway)).resolves.toEqual({
      handle: "signer-one",
      displayName: "Signer One",
      picture: null,
    });
  });

  it("gives each gateway request a time limit", async () => {
    const calls = (gateway as unknown as jest.Mock).mock.calls;
    const before = calls.length;
    await readSignerIdentity(A, gateway);
    expect(calls.length - before).toBe(2);
    for (const call of calls.slice(before)) {
      expect(call[1]).toMatchObject({ signal: expect.any(AbortSignal) });
    }
  });

  it("gives null for a wallet no identity has", async () => {
    await expect(readSignerIdentity(B, gateway)).resolves.toBeNull();
  });

  /** The picture readSignerIdentity gives for a profile whose avatar is `value`. */
  const pictureFor = async (value: string) => {
    const fetcher = jest.fn(async (url: string) =>
      url.endsWith("/v1/docs/0x0155abcd")
        ? response(200, profileDoc({ avatar: value }))
        : response(200, {
            data: { handle: "alice", profile: { docCid: "0x0155abcd" } },
          })
    ) as unknown as typeof fetch;
    return (await readSignerIdentity(A, fetcher))?.picture;
  };

  it.each([
    `ipfs://${EXAMPLE_PICTURE_CID}`,
    `ar://${TX_ID}`,
    EXAMPLE_PICTURE_CID,
    `https://ipfs.io/ipfs/${EXAMPLE_PICTURE_CID}`,
    "https://example.com/avatar.png",
  ])("keeps a picture a page can show: %s", async (value) => {
    await expect(pictureFor(value)).resolves.toBe(value);
  });

  it.each([
    "ipfs://not-a-cid",
    "http://example.com/avatar.png",
    "javascript:alert(1)",
  ])("leaves out a picture a page can't show: %s", async (value) => {
    await expect(pictureFor(value)).resolves.toBeNull();
  });
});

describe("readSafeSigners", () => {
  it("reads the signers and threshold at one block, with ENS names and identities", async () => {
    const reader = client();
    const result = await readSafeSigners(reader as never, SAFE, gateway);
    expect(result).toMatchObject({
      threshold: 2,
      block: 10_000n,
      identitiesRead: true,
    });
    expect(result.signers).toEqual([
      {
        address: A,
        ens: "signer-one.eth",
        identity: {
          handle: "signer-one",
          displayName: "Signer One",
          picture: null,
        },
      },
      { address: B, ens: null, identity: null },
    ]);
    for (const call of reader.readContract.mock.calls) {
      expect(call[0]).toMatchObject({ address: SAFE, blockNumber: 10_000n });
    }
  });

  it("keeps addresses and ENS names when the gateway does not answer", async () => {
    const down = jest.fn(async () => {
      throw new Error("offline");
    }) as unknown as typeof fetch;
    const result = await readSafeSigners(client() as never, SAFE, down);
    expect(result.identitiesRead).toBe(false);
    expect(
      result.signers.map((signer) => [signer.ens, signer.identity])
    ).toEqual([
      ["signer-one.eth", null],
      [null, null],
    ]);
  });

  it("fails when Ethereum cannot be read", async () => {
    const reader = client({
      getBlockNumber: jest.fn(async () => {
        throw new Error("rpc");
      }),
    });
    await expect(
      readSafeSigners(reader as never, SAFE, gateway)
    ).rejects.toThrow("rpc");
  });
});

describe("readLastSignerChange", () => {
  it("finds the newest change, reading windows back from the latest block", async () => {
    const getLogs = jest.fn(
      async ({ fromBlock, toBlock }: { fromBlock: bigint; toBlock: bigint }) =>
        [
          log(9_500n, executed, "0xexec"),
          log(7_000n, added, "0xolder"),
          log(7_100n, added, "0xnewer"),
        ].filter(
          (item) => item.blockNumber >= fromBlock && item.blockNumber <= toBlock
        )
    );
    const getBlock = jest.fn(async () => ({ timestamp: 1_796_500_000n }));
    const change = await readLastSignerChange(
      { getLogs, getBlock } as never,
      SAFE,
      10_000n
    );
    expect(change).toEqual({
      block: 7_100n,
      transactionHash: "0xnewer",
      timestamp: 1_796_500_000n,
    });
    expect(getLogs.mock.calls[0]?.[0]).toMatchObject({
      address: SAFE,
      fromBlock: 8_001n,
      toBlock: 10_000n,
    });
    expect(getBlock).toHaveBeenCalledWith({ blockNumber: 7_100n });
  });

  it("gives null when no change falls within the blocks it reads", async () => {
    const getLogs = jest.fn(async () => [log(4_000n, executed, "0xexec")]);
    const change = await readLastSignerChange(
      { getLogs, getBlock: jest.fn() } as never,
      SAFE,
      5_000n
    );
    expect(change).toBeNull();
    // Three windows reach block 0; it reads no further.
    expect(getLogs).toHaveBeenCalledTimes(3);
  });
});

describe("readSignersReport", () => {
  it("gives one plain answer, with the change when there is one", async () => {
    const reader = client({
      getLogs: jest.fn(async () => [log(9_000n, added, "0xchange")]),
    });
    const report = await readSignersReport(reader as never, SAFE, gateway);
    expect(report).toMatchObject({
      safe: SAFE,
      threshold: 2,
      block: "10000",
      identitiesRead: true,
      change: {
        block: "9000",
        transactionHash: "0xchange",
        timestamp: "1796500000",
      },
    });
    expect(JSON.parse(JSON.stringify(report))).toEqual(report);
  });

  it("leaves the change out when the look-back fails", async () => {
    const reader = client({
      getLogs: jest.fn(async () => {
        throw new Error("range");
      }),
    });
    const report = await readSignersReport(reader as never, SAFE, gateway);
    expect(report.change).toBeNull();
    expect(report.signers).toHaveLength(2);
  });

  const recorded = {
    block: "25095608",
    transactionHash: `0x${"a".repeat(64)}` as const,
    timestamp: "1778788595",
  };

  it("gives the recorded change when the look-back finds none", async () => {
    const report = await readSignersReport(
      client() as never,
      SAFE,
      gateway,
      recorded
    );
    expect(report.change).toEqual(recorded);
  });

  it("gives the recorded change when the look-back fails", async () => {
    const reader = client({
      getLogs: jest.fn(async () => {
        throw new Error("range");
      }),
    });
    const report = await readSignersReport(
      reader as never,
      SAFE,
      gateway,
      recorded
    );
    expect(report.change).toEqual(recorded);
  });

  it("prefers the change the look-back finds", async () => {
    const reader = client({
      getLogs: jest.fn(async () => [log(9_000n, added, "0xchange")]),
    });
    const report = await readSignersReport(
      reader as never,
      SAFE,
      gateway,
      recorded
    );
    expect(report.change).toEqual({
      block: "9000",
      transactionHash: "0xchange",
      timestamp: "1796500000",
    });
  });
});

describe("recordedSignerChange", () => {
  const OTHER_SAFE = "0x3333333333333333333333333333333333333333";
  const hash = (digit: string) => `0x${digit.repeat(64)}`;

  /** A made-up custody reading of a Safe, as the records keep one. */
  function reading(
    localId: string,
    safe: string,
    lastChange: unknown,
    overrides: Record<string, unknown> = {}
  ) {
    return {
      subjectId: hash("0"),
      recordType: "PRV_OBSERVATION",
      profile: {
        recordType: "PRV_OBSERVATION",
        kind: "chain_state",
        localId,
        status: "active",
        body: { result: { safe: { address: safe }, last_change: lastChange } },
        ...overrides,
      },
    };
  }

  const first = reading("6529NM-SAFE-SIGNERS-20261206", SAFE, {
    block: 25_095_608,
    time: "2026-05-14T19:56:35Z",
    transaction: hash("a"),
  });
  const later = reading("6529NM-SAFE-SIGNERS-20261220", SAFE.toUpperCase(), {
    block: 26_600_000,
    time: "2026-12-19T08:00:00Z",
    transaction: hash("b"),
  });
  const otherSafe = reading("6529NM-SAFE-SIGNERS-20261231", OTHER_SAFE, {
    block: 26_700_000,
    time: "2026-12-30T08:00:00Z",
    transaction: hash("c"),
  });

  it("gives the reading's last change, its time in seconds", () => {
    expect(recordedSignerChange([first] as never, SAFE)).toEqual({
      block: "25095608",
      transactionHash: hash("a"),
      timestamp: "1778788595",
    });
  });

  it("takes the newest reading of the Safe, in any case, and no other Safe's", () => {
    expect(
      recordedSignerChange([otherSafe, later, first] as never, SAFE)
    ).toEqual({
      block: "26600000",
      transactionHash: hash("b"),
      timestamp: "1797667200",
    });
    expect(recordedSignerChange([otherSafe] as never, SAFE)).toBeNull();
  });

  it("finds the Safe in body.target when the result does not name it", () => {
    const targeted = reading(
      "6529NM-SAFE-SIGNERS-20261206",
      SAFE,
      {
        block: 25_095_608,
        time: "2026-05-14T19:56:35Z",
        transaction: hash("a"),
      },
      {
        body: {
          target: `eip155:1:${SAFE}`,
          result: {
            last_change: {
              block: 25_095_608,
              time: "2026-05-14T19:56:35Z",
              transaction: hash("a"),
            },
          },
        },
      }
    );
    expect(recordedSignerChange([targeted] as never, SAFE)?.block).toBe(
      "25095608"
    );
    expect(recordedSignerChange([targeted] as never, OTHER_SAFE)).toBeNull();
  });

  it("passes over withdrawn readings, other records and malformed changes", () => {
    const records = [
      reading(
        "6529NM-SAFE-SIGNERS-20261230",
        SAFE,
        { block: 1, time: "2026-12-29T00:00:00Z", transaction: hash("d") },
        { status: "withdrawn" }
      ),
      reading(
        "6529NM-SAFE-SIGNERS-20261229",
        SAFE,
        { block: 2, time: "2026-12-28T00:00:00Z", transaction: hash("e") },
        { kind: "api_status" }
      ),
      reading("6529NM.2026.006.CHAIN.01", SAFE, {
        block: 3,
        time: "2026-12-27T00:00:00Z",
        transaction: hash("f"),
      }),
      reading("6529NM-SAFE-SIGNERS-20261228", SAFE, {
        block: "4",
        time: "2026-12-26T00:00:00Z",
        transaction: hash("1"),
      }),
      reading("6529NM-SAFE-SIGNERS-20261227", SAFE, {
        block: 5,
        time: "not a time",
        transaction: hash("2"),
      }),
      reading("6529NM-SAFE-SIGNERS-20261226", SAFE, {
        block: 6,
        time: "2026-12-25T00:00:00Z",
        transaction: "0x1234",
      }),
      first,
    ];
    expect(recordedSignerChange(records as never, SAFE)?.block).toBe(
      "25095608"
    );
    expect(recordedSignerChange([], SAFE)).toBeNull();
  });
});
