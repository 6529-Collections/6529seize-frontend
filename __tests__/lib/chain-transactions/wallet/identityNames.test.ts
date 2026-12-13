/**
 * @jest-environment node
 */
// Made-up identities and wallets: test data only.
import { chainGatewayGet } from "@/lib/chain-identity/gateway";
import { readNamedByIdentity } from "@/lib/chain-transactions/wallet/shared";

jest.mock("@/lib/chain-identity/gateway", () => ({
  chainGatewayGet: jest.fn(),
}));

const mockGet = chainGatewayGet as jest.MockedFunction<typeof chainGatewayGet>;

/**
 * Whether an identity's signing rules, in force or waiting, name a wallet,
 * as GET /v1/policy/{identity} serves them (chain-api `account_rules` and
 * `policy_json`). A wallet they name can't take rules of its own. A read
 * that fails, or doesn't read, is "unknown", never a no.
 */

const IDENTITY = `0x${"1A".repeat(32)}`;
const P = `0x${"a1".repeat(20)}`;
const B = `0x${"b2".repeat(20)}`;

const rules = (...addresses: readonly string[]) => ({
  version: 1,
  members: addresses.map((address, index) => ({ index, address })),
  rules: [],
  recovery: false,
  body: {},
});

const answer = (policy: unknown, pending: unknown) => ({
  account: IDENTITY.toLowerCase(),
  kind: "identity",
  status: "active",
  policy,
  pending,
  seq: "1",
  nowMs: "1800000000000",
});

beforeEach(() => {
  mockGet.mockReset();
});

describe("an identity's rules naming a wallet", () => {
  it("reads the identity's rules at the head", async () => {
    mockGet.mockResolvedValue(answer(rules(B), null));
    await expect(readNamedByIdentity(IDENTITY, P)).resolves.toBe(false);
    expect(mockGet).toHaveBeenCalledWith(
      `/v1/policy/${IDENTITY.toLowerCase()}`,
      expect.objectContaining({ query: { at: "head" }, nullOn404: true })
    );
  });

  it("finds the wallet in the rules in force, or in a waiting change", async () => {
    mockGet.mockResolvedValue(answer(rules(B, P.toUpperCase()), null));
    await expect(readNamedByIdentity(IDENTITY, P)).resolves.toBe(true);
    mockGet.mockResolvedValue(
      answer(rules(B), {
        kind: "weakening",
        appliesAtMs: "1800000100000",
        policy: rules(B, P),
      })
    );
    await expect(readNamedByIdentity(IDENTITY, P)).resolves.toBe(true);
  });

  it("is no for an identity with no rules, or none on the chain", async () => {
    mockGet.mockResolvedValue(answer(null, null));
    await expect(readNamedByIdentity(IDENTITY, P)).resolves.toBe(false);
    mockGet.mockResolvedValue(null);
    await expect(readNamedByIdentity(IDENTITY, P)).resolves.toBe(false);
  });

  it("is unknown when the read fails or doesn't read", async () => {
    for (const data of [
      "rules",
      { ...answer(rules(B), null), policy: undefined },
      answer({ members: [{ index: 0, address: "0x12" }] }, null),
      answer(rules(B), { kind: "weakening" }),
      { ...answer(rules(B), null), pending: undefined },
    ]) {
      mockGet.mockResolvedValue(data);
      await expect(readNamedByIdentity(IDENTITY, P)).resolves.toBe("unknown");
    }
    mockGet.mockRejectedValue(new Error("offline"));
    await expect(readNamedByIdentity(IDENTITY, P)).resolves.toBe("unknown");
  });
});
