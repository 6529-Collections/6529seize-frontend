import { readFileSync } from "node:fs";
import path from "node:path";
import resolveConfig from "tailwindcss/resolveConfig";
import tailwindConfig from "@/tailwind.config";

const colors: Readonly<Record<string, unknown>> = {
  ...resolveConfig(tailwindConfig).theme.colors,
};
const standard = readFileSync(
  path.join(
    process.cwd(),
    "ops/standards/frontend-accessibility-wcag-22-aa.md"
  ),
  "utf8"
);
function readTable(header: string) {
  const tables = standard
    .split(/\r?\n\r?\n/)
    .filter((part) => part.startsWith(header));
  if (tables.length !== 1)
    throw new Error(`Expected one table starting with ${header}`);
  return tables[0]!
    .trim()
    .split(/\r?\n/)
    .map((line) =>
      line.split("|").map((cell) => cell.trim().replaceAll("`", ""))
    );
}
const palette = readTable("| Foreground |");
const examples = readTable("| Token | Background |");

function luminance(token: string): number {
  const iron = colors["iron"];
  const hex: unknown =
    token.startsWith("iron-") && iron && typeof iron === "object"
      ? Reflect.get(iron, token.slice(5))
      : colors[token];
  if (typeof hex !== "string" || !/^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(hex)) {
    throw new Error(`Expected an opaque sRGB color for ${token}`);
  }
  const digits = hex.slice(1);
  const rgb =
    digits.length === 3 ? [...digits].map((c) => c + c).join("") : digits;
  function linear(offset: number): number {
    const s = Number.parseInt(rgb.slice(offset, offset + 2), 16) / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }
  return 0.2126 * linear(0) + 0.7152 * linear(2) + 0.0722 * linear(4);
}

function contrast(a: string, b: string): number {
  const first = luminance(a);
  const second = luminance(b);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

describe("6529 opaque color contrast", () => {
  const backgrounds = ["iron-950", "iron-900", "iron-800"];
  const foregrounds = [
    "iron-50",
    "iron-400",
    "iron-500",
    "primary-300",
    "error",
    "success",
  ];

  it("documents the tested surfaces in column order", () => {
    expect(palette[0]?.slice(2, 5)).toEqual(backgrounds);
    expect(palette.find((row) => row[1] === "iron-500")?.[5]).toBe(
      "Field borders and icons"
    );
  });

  it.each(foregrounds)("checks %s at full precision before display", (fg) => {
    const ratios = backgrounds.map((bg) => {
      const ratio = contrast(fg, bg);
      expect(ratio).toBeGreaterThanOrEqual(fg === "iron-500" ? 3 : 4.5);
      return ratio.toFixed(2);
    });
    expect(palette.find((row) => row[1] === fg)?.slice(2, 5)).toEqual(ratios);
  });

  it.each(["primary-500", "primary-600"])(
    "keeps white text readable on %s",
    (bg) => {
      expect(contrast("white", bg)).toBeGreaterThanOrEqual(4.5);
    }
  );

  it.each([
    { fg: "white", bg: "primary-500", minimum: 4.5 },
    { fg: "white", bg: "primary-600", minimum: 4.5 },
    { fg: "iron-50", bg: "primary-500", minimum: 4.5 },
    { fg: "iron-500", bg: "iron-800", minimum: 4.5 },
    { fg: "iron-600", bg: "iron-950", minimum: 3 },
  ])("checks the AA example for $fg on $bg", ({ fg, bg, minimum }) => {
    const ratio = contrast(fg, bg);
    const example = examples.find((row) => row[1] === fg && row[2] === bg);
    expect(example?.slice(4, 6)).toEqual([
      ratio.toFixed(minimum === 3 ? 3 : 2),
      ratio >= minimum ? "Pass" : "Fail",
    ]);
  });
});
