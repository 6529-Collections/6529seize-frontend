import {
  keyAuthAtKey,
  keyAuthKey,
  validatorAuthKey,
  validatorCode,
  walletAccount,
} from "@/lib/identity-page/validatorKeys";

// A made-up wallet.
const WALLET = "0xA1c47b3e9d2f0c8a6b5e4d3c2b1a0f9e8d7c9f02";
const ACCOUNT = `${"0".repeat(24)}a1c47b3e9d2f0c8a6b5e4d3c2b1a0f9e8d7c9f02`;

describe("validator state keys", () => {
  it("makes a wallet's account: 12 zero bytes, then the address", () => {
    expect(walletAccount(WALLET)).toBe(ACCOUNT);
    expect(walletAccount(WALLET)).toHaveLength(64);
    expect(() => walletAccount("0x1234")).toThrow(RangeError);
  });

  it("keys ValidatorAuth, KeyAuthAt and KeyAuth by family then fields", () => {
    expect(validatorAuthKey(WALLET)).toBe(`0x0c12${ACCOUNT}`);
    expect(keyAuthAtKey(WALLET, 0)).toBe(`0x0c14${ACCOUNT}00`);
    expect(keyAuthAtKey(WALLET, 17)).toBe(`0x0c14${ACCOUNT}11`);
    const keyId = `0x${"ab".repeat(32)}`;
    expect(keyAuthKey(keyId.toUpperCase().replace("0X", "0x"))).toBe(
      `0x0c13${"ab".repeat(32)}`
    );
  });

  it("refuses an index outside one byte and a key id that isn't 32 bytes", () => {
    expect(() => keyAuthAtKey(WALLET, 256)).toThrow(RangeError);
    expect(() => keyAuthAtKey(WALLET, -1)).toThrow(RangeError);
    expect(() => keyAuthAtKey(WALLET, 1.5)).toThrow(RangeError);
    expect(() => keyAuthKey("0x1234")).toThrow(RangeError);
  });

  it("gives a validator's code: the last 4 bytes of its 48-byte key", () => {
    expect(validatorCode(`0x${"8b".repeat(44)}9F3A2C71`)).toBe("9f3a2c71");
    expect(validatorCode(`0x${"8b".repeat(32)}`)).toBeNull();
    expect(validatorCode(null)).toBeNull();
  });
});
