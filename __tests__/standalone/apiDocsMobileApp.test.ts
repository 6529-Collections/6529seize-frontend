import {
  getBrowserUrl,
  getReturnUrl,
  isMobileAppUserAgent,
} from "../../standalone/api-docs/src/lib/mobile-app";

const PRODUCTION = "https://6529.io";
const BASE_PATH = "/tools/api";

describe("isMobileAppUserAgent", () => {
  it.each([
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 6529Mobile/1.4",
    "Mozilla/5.0 (Linux; Android 15; wv) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36 6529Mobile/2.0",
  ])("finds the app in %s", (userAgent) => {
    expect(isMobileAppUserAgent(userAgent)).toBe(true);
  });

  it.each([
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
    "Mozilla/5.0 Foo6529Mobile/1.4",
    "Mozilla/5.0 6529Mobile/",
  ])("finds no app in %s", (userAgent) => {
    expect(isMobileAppUserAgent(userAgent)).toBe(false);
  });
});

describe("getReturnUrl", () => {
  it("goes back to the app page that linked to the docs", () => {
    expect(
      getReturnUrl("https://6529.io/waves/abc?drop=1", PRODUCTION, BASE_PATH)
    ).toBe("https://6529.io/waves/abc?drop=1");
  });

  it.each([
    ["no referrer", ""],
    ["another docs page", "https://6529.io/tools/api/concepts"],
    ["the docs home", "https://6529.io/tools/api"],
    ["another site", "https://example.com/waves/abc"],
    ["the browser host", "https://www.6529.io/waves/abc"],
  ])("goes to the home page after %s", (_, referrer) => {
    expect(getReturnUrl(referrer, PRODUCTION, BASE_PATH)).toBe("/");
  });

  it("keeps app pages that only start like the docs path", () => {
    expect(
      getReturnUrl("https://6529.io/tools/apis", PRODUCTION, BASE_PATH)
    ).toBe("https://6529.io/tools/apis");
  });
});

describe("getBrowserUrl", () => {
  it("opens the page, query and hash at the browser host on production", () => {
    expect(getBrowserUrl(PRODUCTION, "/tools/api/chat-in-waves?x=1#send")).toBe(
      "https://www.6529.io/tools/api/chat-in-waves?x=1#send"
    );
  });

  it.each(["https://staging.6529.io", "http://localhost:3001"])(
    "has no browser host on %s",
    (origin) => {
      expect(getBrowserUrl(origin, "/tools/api")).toBeNull();
    }
  );
});
