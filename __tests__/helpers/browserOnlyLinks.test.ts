import {
  getBrowserOnlyLinkUrl,
  isBrowserOnlyPath,
} from "@/helpers/browserOnlyLinks";

const PRODUCTION = "https://6529.io";

describe("isBrowserOnlyPath", () => {
  it.each([
    "/tools/api",
    "/tools/api/",
    "/tools/api/chat-in-waves",
    "/tools/api/reference/decisions/get-wave-competition-v3",
    "/tools/api.txt",
  ])("keeps %s in the browser", (path) => {
    expect(isBrowserOnlyPath(path)).toBe(true);
  });

  it.each(["/tools", "/tools/apis", "/tools/app-wallets", "/api", "/"])(
    "keeps %s in the app",
    (path) => {
      expect(isBrowserOnlyPath(path)).toBe(false);
    }
  );
});

describe("getBrowserOnlyLinkUrl", () => {
  it.each([
    ["/tools/api", "https://www.6529.io/tools/api"],
    [
      "https://6529.io/tools/api/chat-in-waves?x=1#send",
      "https://www.6529.io/tools/api/chat-in-waves?x=1#send",
    ],
    ["/tools/api.txt", "https://www.6529.io/tools/api.txt"],
  ])("opens %s at the browser host", (href, expected) => {
    expect(getBrowserOnlyLinkUrl(href, PRODUCTION)).toBe(expected);
  });

  it.each([
    "/waves/1",
    "/tools/apis",
    "https://www.6529.io/tools/api",
    "https://example.com/tools/api",
    "https://user:secret@6529.io/tools/api",
    "http://6529.io/tools/api",
  ])("follows %s as usual", (href) => {
    expect(getBrowserOnlyLinkUrl(href, PRODUCTION)).toBeNull();
  });

  it.each(["https://staging.6529.io", "http://localhost:3001"])(
    "has no browser host on %s",
    (origin) => {
      expect(getBrowserOnlyLinkUrl("/tools/api", origin)).toBeNull();
    }
  );
});
