import fs from "node:fs";
import path from "node:path";
import chainMessages from "@/i18n/messages/chainIdentity.en-US.json";
import messages from "@/i18n/messages/identityPage.en-US.json";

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

  it("does not advertise future features in a shared footer", () => {
    expect(
      Object.keys(messages).filter((key) =>
        key.startsWith("identityPage.coming.")
      )
    ).toEqual([]);
  });
});
