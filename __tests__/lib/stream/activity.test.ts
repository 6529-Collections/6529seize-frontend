/**
 * @jest-environment node
 */
import type { Address } from "viem";

import { readMyCollections } from "@/lib/stream/activity";

const VIEWER: Address = "0x7777777777777777777777777777777777777777";
const REGISTRY: Address = "0x2222222222222222222222222222222222222222";
const DEPLOYER_721: Address = "0xcccccccccccccccccccccccccccccccccccccccc";
const DEPLOYER_EDITIONS: Address = "0xc0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0";
const LISTED_1_OF_1: Address = "0x1111111111111111111111111111111111111111";
const LISTED_EDITIONS: Address = "0x3333333333333333333333333333333333333333";
/** Editions never registered, whose 1/1 was later delisted: the relay refuses its reads. */
const REFUSED_EDITIONS: Address = "0x4444444444444444444444444444444444444444";
const ZERO: Address = "0x0000000000000000000000000000000000000000";

interface Read {
  readonly address: Address;
  readonly functionName: string;
  readonly args?: readonly unknown[];
}

const LISTINGS: Readonly<Record<string, { status: number; partner: Address }>> = {
  [LISTED_1_OF_1]: { status: 1, partner: LISTED_EDITIONS },
  [LISTED_EDITIONS]: { status: 1, partner: LISTED_1_OF_1 },
};
const NAMES: Readonly<Record<string, string>> = {
  [LISTED_1_OF_1]: "Listed 1/1",
  [LISTED_EDITIONS]: "Listed editions",
  [REFUSED_EDITIONS]: "Refused editions",
};

function answer(read: Read): unknown {
  if (read.address === REGISTRY && read.functionName === "listingOf") {
    const listing = LISTINGS[String(read.args?.[0])];
    return { artistId: 7n, status: listing?.status ?? 0, form: 0, feeShare: 0, deployer: ZERO, partner: listing?.partner ?? ZERO };
  }
  if (read.functionName === "name") return NAMES[read.address];
  if (read.functionName === "stream") return LISTED_1_OF_1;
  throw new Error(`unexpected read ${read.functionName}`);
}

const refusedError = () => new Error("The call does not target a 6529 Stream contract.");

/**
 * The page's read client, batching like viem's multicall: the reads of one
 * tick go to the relay as one aggregate3, and a refused target fails them all.
 */
const mockBatchedClient = {
  pending: [] as { read: Read; resolve: (value: unknown) => void; reject: (error: Error) => void }[],
  readContract(read: Read): Promise<unknown> {
    return new Promise((resolve, reject) => {
      this.pending.push({ read, resolve, reject });
      if (this.pending.length === 1) {
        setTimeout(() => {
          const batch = this.pending;
          this.pending = [];
          const refused = batch.some(({ read: each }) => each.address === REFUSED_EDITIONS);
          for (const call of batch) {
            if (refused) call.reject(refusedError());
            else call.resolve(answer(call.read));
          }
        }, 0);
      }
    });
  },
};

/** The unbatched client: a refused target fails only its own read. */
const mockUnbatchedClient = {
  readContract: (read: Read): Promise<unknown> =>
    read.address === REFUSED_EDITIONS ? Promise.reject(refusedError()) : Promise.resolve(answer(read)),
};

jest.mock("@/lib/stream/clientSource", () => ({
  getStreamClient: () => mockBatchedClient,
  getStreamLogClient: () => mockUnbatchedClient,
  STREAM_CHAIN: { id: 11_155_111 },
}));

jest.mock("@/lib/stream/instances", () => ({
  getStreamInstance: () => ({
    addresses: {
      independentRegistry: REGISTRY,
      independent721Deployer: DEPLOYER_721,
      independentEditionsDeployer: DEPLOYER_EDITIONS,
    },
  }),
}));

jest.mock("@/lib/stream/reads", () => ({
  ...jest.requireActual<object>("@/lib/stream/reads"),
  scanLogs: ({ address }: { address: Address }) =>
    Promise.resolve(
      (address === DEPLOYER_721 ? [LISTED_1_OF_1] : [LISTED_EDITIONS, REFUSED_EDITIONS]).map((token) => ({ args: { token } }))
    ),
}));

describe("readMyCollections", () => {
  it("still shows a wallet's other contracts when the relay refuses one of them", async () => {
    const collections = await readMyCollections(VIEWER);
    expect(collections).toEqual([
      { token: LISTED_1_OF_1, editions: false, name: "Listed 1/1", status: 1, partner: LISTED_EDITIONS },
      { token: LISTED_EDITIONS, editions: true, name: "Listed editions", status: 1, partner: LISTED_1_OF_1 },
      { token: REFUSED_EDITIONS, editions: true, name: "", status: 0, partner: null },
    ]);
  });
});
