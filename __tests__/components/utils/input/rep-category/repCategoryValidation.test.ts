import {
  LEADING_MARK_NAMES,
  MARKED_CATEGORY_SHAPES,
  NETWORK_ACCEPTS,
  NETWORK_REFUSES,
} from "@/__tests__/fixtures/repCategoryNames";
import { getRepCategoryViolation } from "@/components/utils/input/rep-category/repCategoryValidation";
import { t } from "@/i18n/messages";
import { isRepCategoryName } from "@/lib/chain/codec/rules";

const DISALLOWED = "rep.categories.validation.disallowedChars";
const NETWORK_MARKS = "& ' . - _ , ! ? ( )";
const NEW_NAME_MARKS = ", . ? ! ' ( )";

describe("getRepCategoryViolation", () => {
  it("agrees with the network's rule on every kind of name", () => {
    // An empty name is the caller's to handle (the category is required).
    const names = [
      ...NETWORK_ACCEPTS,
      ...NETWORK_REFUSES,
      ...MARKED_CATEGORY_SHAPES,
      ...LEADING_MARK_NAMES.flatMap((it) => [
        it.refused,
        it.withoutLeadingMarks,
      ]),
    ].filter((name) => name !== "");
    for (const name of names) {
      expect([name, getRepCategoryViolation(name) === null]).toEqual([
        name,
        isRepCategoryName(name),
      ]);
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
      expect(getRepCategoryViolation(refused, { newName: true })).toEqual({
        key: "rep.categories.validation.startWith",
      });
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
      expect(getRepCategoryViolation(name)).toEqual({
        key: "rep.categories.validation.startWith",
      });
    }
  });

  it("names letters outside A to Z, whether the accent is part of the letter or typed after it", () => {
    expect(getRepCategoryViolation("Diseño")).toEqual({
      key: "rep.categories.validation.plainLetters",
      params: { chars: '"ñ"' },
    });
    expect(getRepCategoryViolation("Ωmega 木 Ω")).toEqual({
      key: "rep.categories.validation.plainLetters",
      params: { chars: '"Ω", "木"' },
    });
    // n followed by a combining tilde: the tilde is a mark, not a letter.
    expect(getRepCategoryViolation("Diseño")).toEqual({
      key: DISALLOWED,
      params: { chars: '"̃"', marks: NETWORK_MARKS },
    });
  });

  it("takes & - _ in an existing category, and names them in a new one", () => {
    for (const name of ["Art & Design", "Sci-Fi", "Art_Design"]) {
      expect(getRepCategoryViolation(name)).toBeNull();
    }
    expect(
      getRepCategoryViolation("Sci-Fi & Art_Design", { newName: true })
    ).toEqual({
      key: DISALLOWED,
      params: { chars: '"-", "&", "_"', marks: NEW_NAME_MARKS },
    });
    expect(getRepCategoryViolation("-Unreliable", { newName: true })).toEqual({
      key: DISALLOWED,
      params: { chars: '"-"', marks: NEW_NAME_MARKS },
    });
    // In an existing category a leading dash is a first-character problem.
    expect(getRepCategoryViolation("-Unreliable")).toEqual({
      key: "rep.categories.validation.startWith",
    });
  });

  it("lists the other disallowed characters once each", () => {
    expect(getRepCategoryViolation("web3:expert/artist:2")).toEqual({
      key: DISALLOWED,
      params: { chars: '":", "/"', marks: NETWORK_MARKS },
    });
    expect(getRepCategoryViolation('Say "hi"', { newName: true })).toEqual({
      key: DISALLOWED,
      params: { chars: "'\"'", marks: NEW_NAME_MARKS },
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
    expect(getRepCategoryViolation(" Art")).toEqual({
      key: "rep.categories.validation.startWith",
    });
    expect(getRepCategoryViolation("Art ")).toEqual({
      key: "rep.categories.validation.endsWithSpace",
    });
  });

  it("labels invisible characters by locale-neutral code point", () => {
    const violation = getRepCategoryViolation("line\nbreak\ttab");
    // \n -> U+000A, \t -> U+0009 (no English words baked into the message).
    expect(violation?.params?.["chars"]).toBe("U+000A, U+0009");
  });

  it("labels a zero-width space or a no-break space by code point", () => {
    expect(getRepCategoryViolation("gm​gm")?.params?.["chars"]).toBe("U+200B");
    expect(getRepCategoryViolation("gm gm")?.params?.["chars"]).toBe("U+00A0");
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
