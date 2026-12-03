import {
  COMBINING_TILDE,
  LEADING_MARK_NAMES,
  MARKED_CATEGORY_SHAPES,
  NETWORK_ACCEPTS,
  NETWORK_REFUSES,
} from "@/__tests__/fixtures/repCategoryNames";
import { getRepCategoryViolation } from "@/components/utils/input/rep-category/repCategoryValidation";
import { t } from "@/i18n/messages";
import { isRepCategoryName } from "@/lib/chain/codec/rules";

const DISALLOWED = "rep.categories.validation.disallowedChars";
const NEW_NAME_CHARS = "rep.categories.validation.newNameChars";
const START_WITH = { key: "rep.categories.validation.startWith" };

// 6529.io's category filter, as the backend writes it (REP_CATEGORY_PATTERN).
const SITE_FILTER = /^[\p{L}\p{N}?!,.'() ]{1,100}$/u;

// An empty name is the caller's to handle (the category is required).
const ALL_NAMES = [
  ...NETWORK_ACCEPTS,
  ...NETWORK_REFUSES,
  ...MARKED_CATEGORY_SHAPES,
  ...LEADING_MARK_NAMES.flatMap((it) => [it.refused, it.withoutLeadingMarks]),
].filter((name) => name !== "");

describe("getRepCategoryViolation", () => {
  it("agrees with the network's rule on every kind of name", () => {
    for (const name of ALL_NAMES) {
      expect([name, getRepCategoryViolation(name) === null]).toEqual([
        name,
        isRepCategoryName(name),
      ]);
    }
  });

  it("takes a new name only where both the network and 6529.io's filter take it", () => {
    for (const name of ALL_NAMES) {
      expect([
        name,
        getRepCategoryViolation(name, { newName: true }) === null,
      ]).toEqual([name, isRepCategoryName(name) && SITE_FILTER.test(name)]);
    }
  });

  it("takes the existing categories that hold , ! ? ( ) or doubled spaces, as typed too", () => {
    for (const name of MARKED_CATEGORY_SHAPES) {
      expect(getRepCategoryViolation(name)).toBeNull();
      expect(getRepCategoryViolation(name, { newName: true })).toBeNull();
    }
  });

  it("asks for a letter or number first, and takes the name once its first marks are dropped", () => {
    for (const { refused, withoutLeadingMarks } of LEADING_MARK_NAMES) {
      expect(getRepCategoryViolation(refused, { newName: true })).toEqual(
        START_WITH
      );
      if (withoutLeadingMarks !== "") {
        expect(
          getRepCategoryViolation(withoutLeadingMarks, { newName: true })
        ).toBeNull();
      }
    }
    for (const name of [
      "!Art",
      "(Art",
      ".Art",
      "'Art",
      "?Art",
      ",Art",
      ")Art",
    ]) {
      expect(getRepCategoryViolation(name)).toEqual(START_WITH);
    }
  });

  it("names letters and numbers outside A to Z and 0 to 9", () => {
    expect(getRepCategoryViolation("Diseño")).toEqual({
      key: "rep.categories.validation.plainLetters",
      params: { chars: '"ñ"' },
    });
    expect(getRepCategoryViolation("Ωmega 木 Ω x²")).toEqual({
      key: "rep.categories.validation.plainLetters",
      params: { chars: '"Ω", "木", "²"' },
    });
  });

  it("names an accent typed after its letter, or an emoji's variation selector, by code point", () => {
    expect(getRepCategoryViolation(`Disen${COMBINING_TILDE}o`)).toEqual({
      key: DISALLOWED,
      params: { chars: "U+0303" },
    });
    const heart = `${String.fromCodePoint(0x2764)}${String.fromCodePoint(0xfe0f)}`;
    expect(getRepCategoryViolation(`I ${heart} art`)).toEqual({
      key: DISALLOWED,
      params: { chars: `"${String.fromCodePoint(0x2764)}", U+FE0F` },
    });
  });

  it("takes & - _ in an existing category, and names them in a new one", () => {
    for (const name of ["Art & Design", "Sci-Fi", "Art_Design"]) {
      expect(getRepCategoryViolation(name)).toBeNull();
    }
    expect(
      getRepCategoryViolation("Sci-Fi & Art_Design", { newName: true })
    ).toEqual({
      key: NEW_NAME_CHARS,
      params: { chars: '"-", "&", "_"' },
    });
    expect(getRepCategoryViolation("-Unreliable", { newName: true })).toEqual({
      key: NEW_NAME_CHARS,
      params: { chars: '"-"' },
    });
    // In an existing category a leading dash is a first-character problem.
    expect(getRepCategoryViolation("-Unreliable")).toEqual(START_WITH);
  });

  it("lists the other disallowed characters once each", () => {
    expect(getRepCategoryViolation("web3:expert/artist:2")).toEqual({
      key: DISALLOWED,
      params: { chars: '":", "/"' },
    });
    expect(getRepCategoryViolation('Say "hi"', { newName: true })).toEqual({
      key: NEW_NAME_CHARS,
      params: { chars: "'\"'" },
    });
  });

  it("names the length rule with the actual count", () => {
    expect(getRepCategoryViolation("a".repeat(100))).toBeNull();
    expect(getRepCategoryViolation("a".repeat(101))).toEqual({
      key: "rep.categories.validation.tooLong",
      params: { length: 101, max: 100 },
    });
  });

  it("refuses a space at either end", () => {
    expect(getRepCategoryViolation(" Art")).toEqual(START_WITH);
    expect(getRepCategoryViolation("Art ")).toEqual({
      key: "rep.categories.validation.endsWithSpace",
    });
  });

  it("labels invisible characters by locale-neutral code point", () => {
    const violation = getRepCategoryViolation("line\nbreak\ttab");
    // \n -> U+000A, \t -> U+0009 (no English words baked into the message).
    expect(violation?.params?.["chars"]).toBe("U+000A, U+0009");
    for (const [codePoint, label] of [
      [0x200b, "U+200B"],
      [0xa0, "U+00A0"],
      [0, "U+0000"],
      [0x7f, "U+007F"],
    ] as const) {
      expect(
        getRepCategoryViolation(`gm${String.fromCodePoint(codePoint)}gm`)
          ?.params?.["chars"]
      ).toBe(label);
    }
  });

  it("every violation key resolves to a real en-US message", () => {
    for (const [category, newName] of [
      ["a".repeat(101), false],
      ["Diseño", false],
      ["a:b", false],
      ["a-b", true],
      ["!a", false],
      ["a ", false],
    ] as const) {
      const violation = getRepCategoryViolation(category, { newName });
      expect(violation).not.toBeNull();
      const message = t(
        "en-US",
        violation!.key,
        violation!.params ? { ...violation!.params } : {}
      );
      expect(message.length).toBeGreaterThan(0);
      // No unresolved {placeholders} left behind.
      expect(message).not.toMatch(/\{\w+\}/);
    }
  });
});
