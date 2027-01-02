import {
  displayHandle,
  isKnownHandle,
  isOrdinaryHandle,
  isTestnetHandle,
} from "@/helpers/chainHandle";

it.each(["abc", "123_45", "abcdefghijklmno"])("keeps %s ordinary", (value) => {
  expect(isOrdinaryHandle(value)).toBe(true);
  expect(isKnownHandle(value)).toBe(true);
  expect(isTestnetHandle(value)).toBe(false);
  expect(displayHandle(value)).toBe(value);
});

it.each(["t-a123456_", "t-abcdefghijklm"])(
  "keeps the prefix on %s",
  (value) => {
    expect(isKnownHandle(value)).toBe(true);
    expect(isTestnetHandle(value)).toBe(true);
    expect(isOrdinaryHandle(value)).toBe(false);
    expect(displayHandle(value)).toBe("T" + value.slice(1));
  }
);

it.each([
  "ab",
  "abcdefghijklmnop",
  "t-1234567",
  "t-abcdefghijklmn",
  "t-a-bcdefg",
  "T-abcdefgh",
  "x-abcdefgh",
  " t-abcdefgh",
  "t-äbcdefgh",
])("rejects noncanonical %s", (value) => {
  expect(isKnownHandle(value)).toBe(false);
  expect(displayHandle(value)).toBe(value);
});
