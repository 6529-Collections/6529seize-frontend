import { runInNewContext } from "node:vm";

import {
  MEMBER_STARTUP_SCRIPT,
  MEMBER_STARTUP_STYLES,
} from "@/components/layout/memberStartup";

const ACCOUNTS = "6529-wallet-accounts";
const LEGACY_ADDRESS = "6529-wallet-address";
const LEGACY_TOKEN = "6529-wallet-refresh-token";

const runWith = (stored: Record<string, string>, pathname = "/") => {
  const setAttribute = jest.fn();
  runInNewContext(MEMBER_STARTUP_SCRIPT, {
    location: { pathname },
    localStorage: { getItem: (key: string) => stored[key] ?? null },
    document: { documentElement: { setAttribute } },
  });
  return setAttribute;
};

it.each([
  ["a stored account", { [ACCOUNTS]: '[{"address":"stored"}]' }, true],
  [
    "a sign-in stored before accounts were a list",
    { [LEGACY_ADDRESS]: "stored", [LEGACY_TOKEN]: "stored" },
    true,
  ],
  ["no storage", {}, false],
  ["an empty account list", { [ACCOUNTS]: "[]" }, false],
  [
    "an empty list beside leftover legacy keys",
    { [ACCOUNTS]: "[]", [LEGACY_ADDRESS]: "a", [LEGACY_TOKEN]: "b" },
    false,
  ],
  ["a legacy address without a token", { [LEGACY_ADDRESS]: "stored" }, false],
  ["unreadable storage", { [ACCOUNTS]: "not json" }, false],
] as const)("marks the page for %s: %#", (_name, stored, marked) => {
  const setAttribute = runWith(stored);

  if (marked) {
    expect(setAttribute).toHaveBeenCalledWith("data-member-startup", "true");
  } else {
    expect(setAttribute).not.toHaveBeenCalled();
  }
});

it("does not examine accounts on other routes", () => {
  const getItem = jest.fn();
  runInNewContext(MEMBER_STARTUP_SCRIPT, {
    localStorage: { getItem },
    location: { pathname: "/waves" },
  });
  expect(getItem).not.toHaveBeenCalled();
});

it("leaves the page alone when storage access is blocked", () => {
  const setAttribute = jest.fn();

  expect(() =>
    runInNewContext(MEMBER_STARTUP_SCRIPT, {
      location: { pathname: "/" },
      get localStorage() {
        throw new Error("Storage blocked");
      },
      document: { documentElement: { setAttribute } },
    })
  ).not.toThrow();
  expect(setAttribute).not.toHaveBeenCalled();
});

it("hides only pending newcomer content, and only for a marked page", () => {
  const style = document.createElement("style");
  style.textContent = MEMBER_STARTUP_STYLES;
  document.head.append(style);
  const rule = style.sheet?.cssRules[0] as CSSStyleRule;
  document.body.innerHTML = `
    <div data-newcomer-content="pending"></div>
    <div data-newcomer-content="ready"></div>
  `;
  const [pending, ready] = Array.from(document.body.children);

  expect(rule.style.display).toBe("none");
  expect(pending?.matches(rule.selectorText)).toBe(false);
  document.documentElement.dataset["memberStartup"] = "true";
  expect(pending?.matches(rule.selectorText)).toBe(true);
  expect(ready?.matches(rule.selectorText)).toBe(false);
  delete document.documentElement.dataset["memberStartup"];
});
