/**
 * @jest-environment node
 */
import { chainGatewayGet } from "@/lib/chain-identity/gateway";
import { readHeldTokens } from "@/lib/chain-assets/reads";

/**
 * The token burn screen's chain read, fed the answer the 6529 validator's
 * API gives at 0d5bd14f (chain-api reads.rs `wallet_assets`): u128 figures
 * as decimal strings, and a row the chain has no Asset record for.
 */

jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGatewayGet: jest.fn(),
}));

const get = chainGatewayGet as jest.Mock;
const word = (byte: string) => `0x${byte.repeat(32)}`;
const MADE = word("0a");
const OTHER = word("0b");
const WALLET = "0x9c1f2e3d4c5b6a7980716253443526170819fa0b";
/** The most rows one read lists (chain-api MAX_ROWS). */
const PAGE = 1000;

const heldRow = (
  assetId: string,
  amount: string,
  kind: number | null = 2,
  decimals: number | null = 6
) => ({
  assetId,
  amount,
  kind,
  kindName: kind === null ? null : "created",
  symbol: kind === null ? null : "TKN",
  decimals: kind === null ? null : decimals,
});

beforeEach(() => get.mockReset());

describe("GET /v1/assets/by-wallet/{a}", () => {
  it("reads each row in its asset's base units, with a row the chain has no record for", async () => {
    get.mockResolvedValue([heldRow(MADE, "95"), heldRow(OTHER, "7", null)]);
    const held = await readHeldTokens(WALLET.toUpperCase().replace("0X", "0x"));
    expect(held).toEqual({
      rows: [
        { assetId: MADE, amount: 95n, kind: 2, symbol: "TKN", decimals: 6 },
        {
          assetId: OTHER,
          amount: 7n,
          kind: null,
          symbol: null,
          decimals: null,
        },
      ],
      partial: false,
    });
    expect(get).toHaveBeenCalledWith(`/v1/assets/by-wallet/${WALLET}`, {
      signal: undefined,
      query: { at: "head", limit: PAGE },
      nullOn404: true,
    });
  });

  it("says a full page may not be all the wallet holds, and one row short is all", async () => {
    const rows = (count: number) =>
      Array.from({ length: count }, (_, i) =>
        heldRow(`0x${(i + 1).toString(16).padStart(64, "0")}`, "1")
      );
    get.mockResolvedValue(rows(PAGE));
    expect(await readHeldTokens(WALLET)).toMatchObject({ partial: true });
    get.mockResolvedValue(rows(PAGE - 1));
    expect(await readHeldTokens(WALLET)).toMatchObject({ partial: false });
  });

  it("reads no holdings as none, not as a failed read", async () => {
    get.mockResolvedValue(null);
    expect(await readHeldTokens(WALLET)).toEqual({ rows: [], partial: false });
  });

  it("is unknown for a row that doesn't fit, a bad address or no answer", async () => {
    get.mockResolvedValue([heldRow(MADE, "95"), { assetId: MADE, amount: 5 }]);
    expect(await readHeldTokens(WALLET)).toBe("unknown");
    get.mockResolvedValue({ rows: [] });
    expect(await readHeldTokens(WALLET)).toBe("unknown");
    get.mockRejectedValue(new Error("down"));
    expect(await readHeldTokens(WALLET)).toBe("unknown");
    get.mockClear();
    expect(await readHeldTokens("0x12")).toBe("unknown");
    expect(get).not.toHaveBeenCalled();
  });

  it("accepts the largest uint128 balance and refuses one unit more", async () => {
    const limit = 1n << 128n;
    get.mockResolvedValue([heldRow(MADE, (limit - 1n).toString())]);
    expect(await readHeldTokens(WALLET)).not.toBe("unknown");
    get.mockResolvedValue([heldRow(MADE, limit.toString())]);
    expect(await readHeldTokens(WALLET)).toBe("unknown");
  });

  it("is unknown for a list that names one token twice, in any case", async () => {
    get.mockResolvedValue([heldRow(MADE, "95"), heldRow(OTHER, "7")]);
    expect(await readHeldTokens(WALLET)).not.toBe("unknown");
    get.mockResolvedValue([
      heldRow(MADE, "95"),
      heldRow(OTHER, "7"),
      heldRow(MADE, "3"),
    ]);
    expect(await readHeldTokens(WALLET)).toBe("unknown");
    get.mockResolvedValue([
      heldRow(MADE, "95"),
      heldRow(`0x${"0A".repeat(32)}`, "3"),
    ]);
    expect(await readHeldTokens(WALLET)).toBe("unknown");
  });
});
