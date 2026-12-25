import { imageTypeOf } from "@/lib/identity-content/imageBytes";

const bytes = (...parts: (string | number[])[]) =>
  Uint8Array.from(
    parts.flatMap((part) =>
      typeof part === "string"
        ? Array.from(part, (character) => character.charCodeAt(0))
        : part
    )
  );

describe("imageTypeOf", () => {
  it.each([
    ["image/png", bytes([0x89], "PNG", [0x0d, 0x0a, 0x1a, 0x0a, 0, 0])],
    ["image/jpeg", bytes([0xff, 0xd8, 0xff, 0xe0])],
    ["image/gif", bytes("GIF89a", [1, 0])],
    ["image/gif", bytes("GIF87a", [1, 0])],
    ["image/webp", bytes("RIFF", [0x24, 0, 0, 0], "WEBPVP8 ")],
  ])("tells %s by its first bytes", (type, data) => {
    expect(imageTypeOf(data)).toBe(type);
  });

  it.each([
    ["SVG", bytes('<svg xmlns="http://www.w3.org/2000/svg"/>')],
    ["a RIFF file that isn't WebP", bytes("RIFF", [0x24, 0, 0, 0], "WAVEfmt ")],
    ["HTML", bytes("<!doctype html>")],
    ["a cut-off PNG signature", bytes([0x89], "PNG")],
    ["nothing", bytes()],
  ])("refuses %s", (_, data) => {
    expect(imageTypeOf(data)).toBeNull();
  });
});
