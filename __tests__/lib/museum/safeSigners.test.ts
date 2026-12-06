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
} from "@/lib/museum/safeSigners";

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
});
