/**
 * @jest-environment node
 */
import { artistLineOf, cleanRecordName } from "@/lib/stream/artistLine";

const ADDRESS = "0x111C000000000000000000000000000000AE1B";

describe("artistLineOf", () => {
  it("shows the 6529 profile handle when the artist account has one, even with a record name", () => {
    expect(
      artistLineOf({
        handle: "punk6529",
        recordName: "Mara Lindqvist",
        address: ADDRESS,
      })
    ).toEqual({
      kind: "handle",
      handle: "punk6529",
    });
  });

  it("otherwise shows the record's name with the address beside it", () => {
    expect(
      artistLineOf({
        handle: null,
        recordName: "Mara Lindqvist",
        address: ADDRESS,
      })
    ).toEqual({
      kind: "recordName",
      name: "Mara Lindqvist",
      address: ADDRESS,
    });
  });

  it("otherwise shows the address alone", () => {
    expect(
      artistLineOf({ handle: null, recordName: null, address: ADDRESS })
    ).toEqual({ kind: "address", address: ADDRESS });
    expect(
      artistLineOf({ handle: "  ", recordName: "   ", address: ADDRESS })
    ).toEqual({ kind: "address", address: ADDRESS });
  });
});

describe("cleanRecordName", () => {
  it("removes control and direction-changing characters and collapses white space", () => {
    expect(cleanRecordName("Mara\u202e tsiuqdniL")).toBe("Mara tsiuqdniL");
    expect(cleanRecordName("  Teo\n\tArkwright\u0007 ")).toBe("Teo Arkwright");
    expect(cleanRecordName("\u2066\u200f")).toBeNull();
  });

  it("cuts a long name to 40 characters with an ellipsis, without splitting a character", () => {
    const long = "A".repeat(60);
    const cut = cleanRecordName(long);
    expect(Array.from(cut ?? "")).toHaveLength(40);
    expect(cut?.endsWith("…")).toBe(true);
    const emoji = "\u{1f3a8}".repeat(45);
    const cutEmoji = cleanRecordName(emoji) ?? "";
    expect(Array.from(cutEmoji)).toHaveLength(40);
    expect(cutEmoji.slice(0, -1)).toBe("\u{1f3a8}".repeat(39));
  });

  it("keeps a short name as it is", () => {
    expect(cleanRecordName("Odile Ferran")).toBe("Odile Ferran");
  });
});
