import { toEventSelector } from "viem";
import {
  profileDocFields,
  readLastSignerChange,
  readSafeSigners,
  readSignerIdentity,
} from "@/lib/museum/safeSigners";

/** A signer's profile document as the gateway served it on 6 December 2026. */
const PROFILE_DOC =
  "00000012363532392e50726f66696c65446f632e7631fbdff827d9beedbde5fe433c7357a54c0df8c6b3f9650b3e1859ecbf0d1134f80000000100000000cab4c60f7c1283b1d698bfa3705579325687e3ee936502f992f92b30e9e877bc000000020000000e636c617373696669636174696f6e0000000950534555444f4e594d0000000b646973706c61794e616d65000000094e57535f6d6179626500000000";

function bytes(hex: string): Uint8Array {
  return Uint8Array.from(hex.match(/../gu) ?? [], (pair) =>
    Number.parseInt(pair, 16)
  );
}

const SAFE = "0xbECfa2bA5a782D11E1a0e821E8F2e30b6684178c";
const A = "0x840710FFf13d70111323380BeBFA9dE5CEBf95Eb";
const B = "0xf5D60f1Ad8B6d0343e0FCE3F4cCb0A74204A0e93";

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
  if (url.endsWith(`/v1/identities/by-wallet/${A.toLowerCase()}`)) {
    return response(200, {
      data: { handle: "nws_maybe", profile: { docCid: "0x0155abcd" } },
    });
  }
  if (url.endsWith("/v1/docs/0x0155abcd"))
    return response(200, bytes(PROFILE_DOC));
  return response(404, { error: { code: "not_found" } });
}) as unknown as typeof fetch;

function client(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    getBlockNumber: jest.fn(async () => 26_570_000n),
    readContract: jest.fn(async ({ functionName }: { functionName: string }) =>
      functionName === "getOwners" ? [A.toLowerCase(), B.toLowerCase()] : 2n
    ),
    getEnsName: jest.fn(async ({ address }: { address: string }) =>
      address === A ? "maybe.eth" : null
    ),
    ...overrides,
  };
}

describe("profileDocFields", () => {
  it("reads the fields of a 6529 profile document", () => {
    expect(profileDocFields(bytes(PROFILE_DOC))).toEqual({
      classification: "PSEUDONYM",
      displayName: "NWS_maybe",
    });
  });

  it("gives no fields for anything else", () => {
    expect(profileDocFields(bytes("00000003616263"))).toEqual({});
    expect(profileDocFields(bytes(PROFILE_DOC.slice(0, 120)))).toEqual({});
  });
});

describe("readSignerIdentity", () => {
  it("gives the handle and the profile's display name", async () => {
    await expect(readSignerIdentity(A, gateway)).resolves.toEqual({
      handle: "nws_maybe",
      displayName: "NWS_maybe",
      picture: null,
    });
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
      block: 26_570_000n,
      identitiesRead: true,
    });
    expect(result.signers).toEqual([
      {
        address: A,
        ens: "maybe.eth",
        identity: {
          handle: "nws_maybe",
          displayName: "NWS_maybe",
          picture: null,
        },
      },
      { address: B, ens: null, identity: null },
    ]);
    for (const call of reader.readContract.mock.calls) {
      expect(call[0]).toMatchObject({
        address: SAFE,
        blockNumber: 26_570_000n,
      });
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
      ["maybe.eth", null],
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
  const added = toEventSelector("AddedOwner(address)");
  const executed = toEventSelector("ExecutionSuccess(bytes32,uint256)");
  const log = (block: bigint, topic: string, hash: string) => ({
    blockNumber: block,
    transactionHash: hash,
    topics: [topic],
  });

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
