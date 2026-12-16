import { isChainId } from "@/helpers/chain-id.helpers";

const CHAIN_ID =
  "0x003e385713024eded2c39c1e3876d18acf6a05de935ea5a44215d1b930b77955";

describe("isChainId", () => {
  it.each([CHAIN_ID, CHAIN_ID.toUpperCase(), `0x${"f".repeat(64)}`])(
    "accepts %s",
    (value) => {
      expect(isChainId(value)).toBe(true);
    }
  );

  it.each([
    "",
    CHAIN_ID.slice(2),
    CHAIN_ID.slice(0, -1),
    `${CHAIN_ID}0`,
    `${CHAIN_ID.slice(0, -1)}g`,
    ` ${CHAIN_ID}`,
    "0x0000000000000000000000000000000000000001",
    "842962c6-1996-4e1e-816b-033c6b562205",
    "punk6529",
  ])("rejects %p", (value) => {
    expect(isChainId(value)).toBe(false);
  });
});
