import {
  boundDeviceLabel,
  capRawLabel,
  cutVisible,
  dropInvisible,
  isDevicePlatform,
  limitMarks,
} from "@/lib/e2ee/device-label";

const cp = (...points: number[]) => String.fromCodePoint(...points);

describe("device names from the server (D258)", () => {
  it("accepts only the three platforms, never a built-in property", () => {
    expect(["web", "desktop", "phone"].every(isDevicePlatform)).toBe(true);
    for (const value of ["constructor", "__proto__", "Web", "", 1, null]) {
      expect(isDevicePlatform(value)).toBe(false);
    }
  });

  it("drops characters that render as nothing but keeps emoji joiners", () => {
    const hidden = [
      cp(0xad),
      cp(0x200b),
      cp(0x2060),
      cp(0xfeff),
      cp(0x34f),
      cp(0x2800),
      cp(0x3164),
      cp(0xe0041),
      cp(0xe000),
    ].join("");
    expect(dropInvisible(`a${hidden}b`)).toBe("ab");
    const family = cp(0x1f468, 0x200d, 0x1f469, 0x200d, 0x1f467);
    expect(dropInvisible(family)).toBe(family);
    // A lone surrogate is dropped too.
    expect(dropInvisible(`a${String.fromCharCode(0xd800)}b`)).toBe("ab");
  });

  it("keeps Mongolian variation selectors, which shape letters", () => {
    const withSelector = cp(0x182d, 0x180b);
    expect(dropInvisible(withSelector)).toBe(withSelector);
  });

  it("caps the raw name without leaving half a surrogate pair", () => {
    expect(capRawLabel("short")).toBe("short");
    expect(capRawLabel("x".repeat(5000))).toHaveLength(2048);
    const smile = cp(0x1f600);
    // The pair would straddle the cap: its high half is dropped too.
    expect(capRawLabel(`${"x".repeat(2047)}${smile}`)).toBe("x".repeat(2047));
    // Past the cap, "Mac" is never reached; without it, it would survive
    // the mark limit and the cut.
    const strike = cp(0x336);
    expect(boundDeviceLabel(`a${strike.repeat(3000)}Mac`)).toBe(
      `a${strike.repeat(3)}`
    );
  });

  it("keeps at most three combining marks on a character", () => {
    const mark = cp(0x336);
    expect(limitMarks(`a${mark.repeat(10)}b${mark}`)).toBe(
      `a${mark.repeat(3)}b${mark}`
    );
  });

  it("does not restart the mark count at a zero-width joiner", () => {
    const mark = cp(0x336);
    const joiner = cp(0x200d);
    expect(limitMarks(`a${`${mark.repeat(3)}${joiner}`.repeat(5)}`)).toBe(
      `a${mark.repeat(3)}${joiner.repeat(5)}`
    );
    // An emoji ZWJ sequence keeps its variation selectors.
    const eyeInBubble = cp(0x1f441, 0xfe0f, 0x200d, 0x1f5e8, 0xfe0f);
    expect(limitMarks(eyeInBubble)).toBe(eyeInBubble);
  });

  it("cuts by visible character and by a total of 160 units", () => {
    const flag = cp(0x1f1ef, 0x1f1f5);
    expect(cutVisible(`ab${flag}cd`, 3)).toBe(`ab${flag}`);
    const wide = cp(0x1f600).repeat(100);
    expect(cutVisible(wide, 1000).length).toBe(160);
    const marked = `a${cp(0x336).repeat(300)}`.repeat(48);
    expect(boundDeviceLabel(marked).length).toBeLessThanOrEqual(160);
  });

  it("falls back to code points where Intl.Segmenter is missing", () => {
    const intl = Intl as { Segmenter?: unknown };
    const original = intl.Segmenter;
    delete intl.Segmenter;
    try {
      jest.isolateModules(() => {
        const isolated = jest.requireActual<
          typeof import("@/lib/e2ee/device-label")
        >("@/lib/e2ee/device-label");
        const smile = cp(0x1f600);
        expect(isolated.cutVisible(`ab${smile}cd`, 3)).toBe(`ab${smile}`);
      });
    } finally {
      intl.Segmenter = original;
    }
  });
});
