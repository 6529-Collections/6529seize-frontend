/**
 * @jest-environment node
 */
import { getAddress, type Hex } from "viem";

import { profileFieldsOf } from "@/lib/stream/accounts";
import { profileDocHashOf, profileIdOf } from "@/lib/stream/independent";

const mockClient = { readContract: jest.fn() };
jest.mock("@/lib/stream/client", () => ({ getStreamClient: () => mockClient, STREAM_CHAIN: { id: 11_155_111 } }));
jest.mock("@/lib/stream/instances", () => ({
  getStreamInstance: () => ({ addresses: { accounts: "0x1111111111111111111111111111111111111111" } }),
}));

const WALLET = getAddress("0x625a35f75aB095D331b189B0DF59C46717fA1EA2");
const STORED_ID = `0x${"5a".repeat(32)}` as Hex;
const STORED_DOC = `0x${"d0".repeat(32)}` as Hex;

function chain(artistId: bigint) {
  mockClient.readContract.mockImplementation(({ functionName }: { functionName: string }) => {
    if (functionName === "artistIdOf") return Promise.resolve(artistId);
    if (functionName === "artist") {
      return Promise.resolve([{ root: WALLET, payout: WALLET, profileId: STORED_ID, profileDocHash: STORED_DOC }, 0]);
    }
    return Promise.reject(new Error(`unexpected read ${functionName}`));
  });
}

beforeEach(() => mockClient.readContract.mockReset());

describe("profileFieldsOf (listing and acceptance profile)", () => {
  it("sends the stored profile when the account exists", async () => {
    chain(77n);
    await expect(profileFieldsOf(WALLET)).resolves.toEqual({ profileId: STORED_ID, profileDocHash: STORED_DOC });
    expect(mockClient.readContract).toHaveBeenCalledWith(expect.objectContaining({ functionName: "artist", args: [77n] }));
  });

  it("sends the new account's profile when there is none", async () => {
    chain(0n);
    await expect(profileFieldsOf(WALLET)).resolves.toEqual({ profileId: profileIdOf(WALLET), profileDocHash: profileDocHashOf(WALLET) });
  });
});
