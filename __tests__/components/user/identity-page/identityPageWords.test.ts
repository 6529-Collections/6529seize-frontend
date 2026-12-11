import fs from "node:fs";
import path from "node:path";
import messages from "@/i18n/messages/identityPage.en-US.json";
import { comingItems } from "@/components/user/identity-page/IdentityComingSoon";

const COMPONENTS = path.join(
  process.cwd(),
  "components",
  "user",
  "identity-page"
);

describe("the identity page's words", () => {
  const values = Object.values(messages as Record<string, string>);

  it("say identity, never profile", () => {
    for (const value of values) {
      expect(value).not.toMatch(/profile/i);
    }
    expect(values.join(" ")).toMatch(/identity/);
  });

  it("show no xTDH and no chain terms", () => {
    for (const value of values) {
      expect(value).not.toMatch(
        /xTDH|ValidatorAuth|KeyAuth|principal|seat|0x0c1|b32|policy|keyId/i
      );
    }
  });

  it("put no on-screen text in the components outside the messages", () => {
    for (const file of fs.readdirSync(COMPONENTS)) {
      const source = fs.readFileSync(path.join(COMPONENTS, file), "utf8");
      // JSX text between tags that holds letters: none; every word is a message.
      const jsxText = [...source.matchAll(/>\s*([A-Za-z][^<>{}]*?)\s*</g)]
        .map((match) => match[1])
        .filter((text) => text && !/^[\w.]+\s*=>/.test(text));
      expect({ file, jsxText }).toEqual({ file, jsxText: [] });
    }
  });

  it("list what is coming, with the Transactions shortcuts only while that page is off", () => {
    const off = comingItems(false).map((item) => item.key);
    const on = comingItems(true).map((item) => item.key);
    expect(off).toContain("identityPage.coming.transactions");
    expect(on).not.toContain("identityPage.coming.transactions");
    expect(on).toContain("identityPage.coming.validatingToday");
  });
});
