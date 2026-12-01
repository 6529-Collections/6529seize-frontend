/**
 * @jest-environment node
 */
import { getAddress, zeroAddress } from "viem";

import { readSplit } from "@/lib/stream/money";

const mockClient = { readContract: jest.fn(), getBlock: jest.fn() };
jest.mock("@/lib/stream/client", () => ({
  getStreamClient: () => mockClient,
  getStreamLogClient: () => mockClient,
  STREAM_CHAIN: { id: 11_155_111 },
}));

const ROOT = getAddress("0x1e6078F7d688591823f77B0c1104D66aE1A442B5");
const NEXT = getAddress("0x8ad6488f23176914FA2B43ccfd4FA99B07d50fa7");
const COLLAB = getAddress("0x625a35f75aB095D331b189B0DF59C46717fA1EA2");
const ARTIST_ID = BigInt(ROOT);
const payees = [
  { artistId: 0n, account: COLLAB, share: 30_000 },
  { artistId: ARTIST_ID, account: zeroAddress, share: 70_000 },
];

function chain(state: { payout: string; pendingPayout?: string; frozenUntil?: number }) {
  mockClient.getBlock.mockResolvedValue({ timestamp: 1_800_000_000n });
  mockClient.readContract.mockImplementation(({ functionName }: { functionName: string }) => {
    switch (functionName) {
      case "walletFor":
        return Promise.resolve(getAddress("0xB4c2000000000000000000000000000000008D41"));
      case "releasable":
        return Promise.resolve(10n);
      case "released":
        return Promise.resolve(0n);
      case "payoutAddress":
        return Promise.resolve(state.payout);
      case "artist":
        return Promise.resolve([{ root: ROOT, payout: ROOT, profileId: `0x${"11".repeat(32)}`, profileDocHash: `0x${"22".repeat(32)}` }, state.frozenUntil ?? 0]);
      case "pendingChange":
        return Promise.resolve(
          state.pendingPayout
            ? { kind: 1, executableAt: 0, contestedAt: 0, next: { root: ROOT, payout: state.pendingPayout, profileId: `0x${"11".repeat(32)}`, profileDocHash: `0x${"22".repeat(32)}` } }
            : { kind: 0, executableAt: 0, contestedAt: 0, next: { root: zeroAddress, payout: zeroAddress, profileId: `0x${"00".repeat(32)}`, profileDocHash: `0x${"00".repeat(32)}` } }
        );
      default:
        return Promise.reject(new Error(`unexpected read ${functionName}`));
    }
  });
}

beforeEach(() => {
  mockClient.readContract.mockReset();
  mockClient.getBlock.mockReset();
});

describe("readSplit: an artist payee whose payouts are paused", () => {
  it("is paid at the payout address when nothing waits", async () => {
    chain({ payout: ROOT });
    const split = await readSplit(payees);
    expect(split.payees[1]).toMatchObject({ paidTo: ROOT, paused: null });
  });

  it("says the payout address is changing, and keeps who it is held for", async () => {
    chain({ payout: zeroAddress, pendingPayout: NEXT });
    const split = await readSplit(payees);
    expect(split.payees[1]).toMatchObject({ paidTo: null, paused: "changing", heldFor: ROOT });
    // A fixed-address payee is not affected.
    expect(split.payees[0]).toMatchObject({ paidTo: COLLAB, paused: null });
  });

  it("says the account is frozen", async () => {
    chain({ payout: zeroAddress, frozenUntil: 1_900_000_000 });
    const split = await readSplit(payees);
    expect(split.payees[1]).toMatchObject({ paused: "frozen", heldFor: ROOT });
  });
});
