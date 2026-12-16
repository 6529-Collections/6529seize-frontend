import fs from "node:fs";
import path from "node:path";
import chainMessages from "@/i18n/messages/chainIdentity.en-US.json";
import messages from "@/i18n/messages/identityPage.en-US.json";
import { comingItems } from "@/components/user/identity-page/IdentityComingSoon";

const COMPONENTS = path.join(
  process.cwd(),
  "components",
  "user",
  "identity-page"
);

/**
 * JSX text between tags that holds letters. A tag ends in ">" (not "=>"),
 * and the next one starts "</" or "<" and a letter (not "<=" or "< 0").
 */
const JSX_TEXT = /(?<![=-])>\s*([A-Za-z][^<>{}]*?)\s*<(?=[/A-Za-z])/g;
const jsxTextIn = (source: string) =>
  [...source.matchAll(JSX_TEXT)].map((match) => match[1]).filter(Boolean);

describe("the identity page's words", () => {
  const values = Object.values(messages as Record<string, string>);

  it("say identity, never profile", () => {
    for (const value of values) {
      expect(value).not.toMatch(/profile/i);
    }
    expect(values.join(" ")).toMatch(/identity/);
  });

  it("say details or identity, never profile, in the changes moved from /network/identity", () => {
    for (const value of Object.values(
      chainMessages as Record<string, string>
    )) {
      expect(value).not.toMatch(/profile/i);
    }
  });

  it("show no xTDH and no chain terms", () => {
    for (const value of values) {
      expect(value).not.toMatch(
        /xTDH|ValidatorAuth|KeyAuth|principal|seat|0x0c1|b32|policy|keyId/i
      );
    }
  });

  it("put no on-screen text in the components outside the messages", () => {
    expect(jsxTextIn("<p>Send</p> <b>Claim<i>x</i></b>")).toEqual([
      "Send",
      "Claim",
      "x",
    ]);
    expect(jsxTextIn("(a) => n <= 3 && b < 0 ? x : y")).toEqual([]);
    for (const file of fs.readdirSync(COMPONENTS)) {
      const source = fs.readFileSync(path.join(COMPONENTS, file), "utf8");
      const jsxText = jsxTextIn(source);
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

  it("say what is coming in the same words as the validator app", () => {
    expect(messages["identityPage.coming.pictures"]).toBe(
      "Upload your own picture and banner"
    );
    // The About and website already come from the 6529 chain's document.
    expect(messages["identityPage.coming.shared"]).toBe(
      "Classification and statements shared between validators"
    );
  });

  it("leave out of the end list what the shown tab lists itself", () => {
    const keys = (tab: string) =>
      comingItems(false, tab).map((item) => item.key);
    expect(keys("validators")).not.toContain(
      "identityPage.coming.validatingToday"
    );
    expect(keys("history")).not.toContain("identityPage.coming.chainHistory");
    expect(keys("validators")).not.toContain(
      "identityPage.coming.chainHistory"
    );
    // Tabs without their own rows keep every item in the end list.
    expect(keys("wallets")).toEqual(comingItems(false).map((item) => item.key));
  });
});
