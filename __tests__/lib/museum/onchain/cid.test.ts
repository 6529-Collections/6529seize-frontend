import {
  cidFromText,
  cidToText,
  rawCidFromSha256,
} from "@/lib/museum/onchain/cid";

const CID = rawCidFromSha256(`0x${"ab".repeat(32)}`);

describe("cidFromText", () => {
  it("decodes the text form cidToText writes", () => {
    expect(cidFromText(cidToText(CID))).toBe(CID);
  });

  it("refuses a text form whose leftover bits are not zero", () => {
    const text = cidToText(CID);
    // 36 bytes leave 2 spare bits at the low end of the last character;
    // setting its lowest bit gives a second text for the same bytes.
    const last = text.at(-1) as string;
    const alphabet = "abcdefghijklmnopqrstuvwxyz234567";
    const sibling = alphabet[alphabet.indexOf(last) | 1];
    expect(sibling).not.toBe(last);
    expect(cidFromText(text.slice(0, -1) + sibling)).toBeNull();
  });

  it("refuses a text form with a whole spare character", () => {
    expect(cidFromText(cidToText(CID) + "a")).toBeNull();
    expect(cidFromText("ba")).toBeNull();
  });

  it("refuses upper case and other alphabets", () => {
    expect(cidFromText(cidToText(CID).toUpperCase())).toBeNull();
    expect(
      cidFromText("QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWnPbdG")
    ).toBeNull();
  });
});
