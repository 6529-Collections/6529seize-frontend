import { drawExplorer } from "@/app/museum/network/series/_squiggle/steps/explorerDraw";
import {
  applyEdits,
  byteKey,
  byteLines,
  byteRole,
  curveSamples,
  editedBytes,
  hueRun,
  MUSEUM_HASH_FALLBACK,
  parseTokenNumber,
  placeLabels,
  positionCount,
  ribCount,
  speedDown,
  speedUp,
  STEP_IDS,
  stepLines,
  tokenWithHash,
  typeChanges,
  withEdit,
} from "@/app/museum/network/series/_squiggle/steps/stepModel";
import {
  byteDecision,
  changedText,
  heightBytes,
  linesList,
  stepParagraphs,
} from "@/app/museum/network/series/_squiggle/steps/stepText";
import {
  controlPoints,
  drawSquiggle,
  SQUIGGLE_TYPES,
  squiggleParams,
  type SquiggleContext,
} from "@/lib/museum/squiggle/script";

const museum = squiggleParams(MUSEUM_HASH_FALLBACK);

/** #6529's hash with some bytes replaced, to reach the other types. */
function withBytes(changes: Record<number, number>): string {
  return applyEdits(MUSEUM_HASH_FALLBACK, changes);
}

/** A canvas context that writes down every call and style it is given. */
function recorder(): {
  readonly context: SquiggleContext;
  readonly calls: string[];
} {
  const calls: string[] = [];
  const log =
    (name: string) =>
    (...args: unknown[]) => {
      calls.push(`${name}(${args.join(",")})`);
    };
  const styles: Record<string, unknown> = {};
  const context = {
    setTransform: log("setTransform"),
    scale: log("scale"),
    translate: log("translate"),
    fillRect: log("fillRect"),
    beginPath: log("beginPath"),
    moveTo: log("moveTo"),
    bezierCurveTo: log("bezierCurveTo"),
    closePath: log("closePath"),
    fill: log("fill"),
    stroke: log("stroke"),
  } as unknown as SquiggleContext;
  for (const name of ["fillStyle", "strokeStyle", "lineWidth", "lineCap"]) {
    Object.defineProperty(context, name, {
      get: () => styles[name],
      set: (value: unknown) => {
        styles[name] = value;
        calls.push(`${name}=${String(value)}`);
      },
    });
  }
  return { context, calls };
}

describe("the explorer's numbers for #6529", () => {
  it("marks bytes 0 to 20 as heights, 21 as unread, 22 to 31 as rules", () => {
    for (let index = 0; index <= 20; index++) {
      expect(byteRole(museum, index)).toBe("heights");
    }
    expect(byteRole(museum, 21)).toBe("unread");
    expect(byteRole(museum, 22)).toBe("pipe");
    expect(byteRole(museum, 24)).toBe("ribs");
    expect(byteRole(museum, 31)).toBe("slinky");
    expect(byteKey(museum)[1]).toEqual({ family: "unread", from: 21, to: 21 });
  });

  it("counts the positions and ribs the script draws", () => {
    expect(museum.type).toBe("Ribbed");
    expect(museum.spans).toBe(18);
    expect(museum.div).toBe(3);
    expect(positionCount(museum)).toBe(3618);
    expect(ribCount(museum)).toBe(1224);
    expect(hueRun(museum).first).toBe(75);
    expect(hueRun(museum).last).toBeCloseTo(182.6865, 3);
  });

  it("writes #6529's numbers into the steps", () => {
    const text = (step: (typeof STEP_IDS)[number]) =>
      stepParagraphs(step, museum).join(" ");
    expect(text("hash")).toContain("The script never reads byte 21.");
    expect(text("points")).toContain(
      "Byte 26 is 232, so the line has 19.28 segments and the script draws 18 spans."
    );
    expect(text("points")).toContain("21 control points, from bytes 0 to 20.");
    expect(text("points")).toContain("height ÷ 3.004");
    expect(text("curve")).toContain(
      "from point 1 to point 19; points 0 and 20"
    );
    expect(text("discs")).toContain("201 positions");
    expect(text("discs")).toContain("3,618 discs");
    expect(text("colour")).toContain("the hue starts at 75 of 255");
    expect(text("colour")).toContain("the colour spread is 33.59");
    expect(text("colour")).toContain("the last is hue 182.7.");
    expect(text("type")).toContain(
      "Byte 24 is 5, below 30, so the line is Ribbed"
    );
    expect(text("type")).toContain("positions 0, 3, 6 and so on");
    expect(text("type")).toContain("grey 85");
    expect(text("type")).toContain("1,224 ribs");
    expect(heightBytes(museum)).toBe(
      "162, 100, 69, 119, 95, 77, 235, 241, 92, 171, 96, 171, 46, 243, 45, 219, 146, 110, 33, 70, 78"
    );
  });

  it("says what each byte decides", () => {
    expect(byteDecision(museum, 26)).toBe(
      "Byte 26 = 232 → 19.28 segments → 18 spans"
    );
    expect(byteDecision(museum, 24)).toBe(
      "Byte 24 = 5 → below 30: a rib every 3 positions, unless another type applies"
    );
    expect(byteDecision(museum, 25)).toBe("Byte 25 = 85 → ribs in grey 85");
    expect(byteDecision(museum, 21)).toBe(
      "Byte 21 = 114 → not read by the script"
    );
    expect(byteDecision(museum, 28)).toBe(
      "Byte 28 = 162 → colour spread 33.59 → the hue moves on by one every 33.59 discs"
    );
  });

  it("names lines that exist in the 167-line script", () => {
    for (const hash of [
      MUSEUM_HASH_FALLBACK,
      withBytes({ 23: 5 }),
      withBytes({ 31: 10 }),
      withBytes({ 31: 10, 22: 10 }),
      withBytes({ 22: 10 }),
      withBytes({ 24: 200 }),
    ]) {
      const params = squiggleParams(hash);
      for (const step of STEP_IDS) {
        for (const [from, to] of stepLines(step, params)) {
          expect(from).toBeGreaterThanOrEqual(1);
          expect(to).toBeLessThanOrEqual(167);
          expect(from).toBeLessThanOrEqual(to);
        }
      }
    }
    expect(linesList(stepLines("curve", museum))).toBe("52–55");
    expect(linesList(stepLines("discs", museum))).toBe("49, 52 and 84–89");
    expect(linesList(byteLines("ribs"))).toBe("29 and 48");
  });
});

describe("the other types", () => {
  it("names the rule that made each type", () => {
    const type = (hash: string) => {
      const params = squiggleParams(hash);
      return [params.type, stepParagraphs("type", params).join(" ")];
    };
    expect(type(withBytes({ 23: 5 }))).toEqual([
      "Bold",
      expect.stringContaining("Byte 23 is 5, below 15, so the line is Bold"),
    ]);
    expect(type(withBytes({ 23: 5 }))[1]).toContain(
      "the script draws no ribs on a Bold line"
    );
    expect(type(withBytes({ 31: 10 }))[0]).toBe("Slinky");
    expect(type(withBytes({ 31: 10, 22: 10 }))[0]).toBe("Pipe");
    expect(type(withBytes({ 22: 10 }))[0]).toBe("Fuzzy");
    expect(type(withBytes({ 24: 200 }))).toEqual([
      "Normal",
      expect.stringContaining("so the line is Normal"),
    ]);
  });

  it("says which bytes a shorter line leaves unread", () => {
    const short = squiggleParams(withBytes({ 26: 0 }));
    expect(short.spans).toBe(10);
    expect(byteRole(short, 12)).toBe("heights");
    expect(byteRole(short, 13)).toBe("unread");
    expect(stepParagraphs("hash", short).join(" ")).toContain(
      "Bytes 13 to 20 would set heights on a longer line"
    );
  });

  it("runs the hue in reverse when byte 30 is below 128", () => {
    const reverse = squiggleParams(withBytes({ 30: 10 }));
    expect(stepParagraphs("colour", reverse)[0]).toContain(
      "it starts at 180, byte 29 mirrored on the wheel, and counts down"
    );
  });
});

describe("changes to the hash", () => {
  it("keeps only bytes that differ from the token's own", () => {
    let edits = withEdit({}, museum.bytes, 24, 40);
    expect(edits).toEqual({ 24: 40 });
    edits = withEdit(edits, museum.bytes, 29, 300);
    expect(edits).toEqual({ 24: 40, 29: 255 });
    edits = withEdit(edits, museum.bytes, 24, 5);
    expect(editedBytes(edits)).toEqual([29]);
    expect(changedText(6529, { 24: 40, 29: 10 })).toBe(
      "Changed from #6529: byte 24 set to 40 and byte 29 set to 10."
    );
  });

  it("reaches every type with the fewest byte changes", () => {
    for (const type of SQUIGGLE_TYPES) {
      const hash = withBytes(typeChanges(museum.bytes, type));
      expect(squiggleParams(hash).type).toBe(type);
    }
    expect(typeChanges(museum.bytes, "Ribbed")).toEqual({});
    expect(typeChanges(museum.bytes, "Normal")).toEqual({ 24: 128 });
  });

  it("finds a hash among the index's hashes only on a token boundary", () => {
    const other = "ab".repeat(32);
    const hashes = other + MUSEUM_HASH_FALLBACK.slice(2);
    expect(tokenWithHash(hashes, MUSEUM_HASH_FALLBACK)).toBe(1);
    expect(tokenWithHash(hashes, `0x${"ba".repeat(32)}`)).toBeNull();
  });
});

describe("the script's controls", () => {
  it("changes speed as the script does", () => {
    expect(speedUp(1, false)).toBeCloseTo(1.1, 9);
    expect(speedUp(1, true)).toBe(2);
    expect(speedUp(20, true)).toBe(20);
    expect(speedDown(1, true)).toBe(0.1);
    expect(speedDown(3, true)).toBe(2);
    expect(speedDown(0.1, false)).toBe(0.1);
  });
});

describe("token numbers", () => {
  it("takes 0 to 9,999, with or without #", () => {
    expect(parseTokenNumber("6529")).toBe(6529);
    expect(parseTokenNumber(" #12 ")).toBe(12);
    expect(parseTokenNumber("0")).toBe(0);
    expect(parseTokenNumber("9999")).toBe(9999);
    expect(parseTokenNumber("10000")).toBeNull();
    expect(parseTokenNumber("-1")).toBeNull();
    expect(parseTokenNumber("1.5")).toBeNull();
    expect(parseTokenNumber("")).toBeNull();
    expect(parseTokenNumber("abc")).toBeNull();
  });
});

describe("the explorer's drawing", () => {
  const all = { discs: true, colour: true, ribs: true };

  it("makes the same canvas calls as the Museum's transcription", () => {
    for (const hash of [
      MUSEUM_HASH_FALLBACK,
      withBytes({ 23: 5 }),
      withBytes({ 31: 10 }),
      withBytes({ 31: 10, 22: 10 }),
      withBytes({ 22: 10 }),
      withBytes({ 24: 200, 28: 1, 30: 10 }),
    ]) {
      const params = squiggleParams(hash);
      const ours = recorder();
      const theirs = recorder();
      drawExplorer(ours.context, params, {
        width: 600,
        pixelDensity: 2,
        index: 17.5,
        backgroundIndex: 3,
        layers: all,
      });
      drawSquiggle(theirs.context, params, {
        width: 600,
        pixelDensity: 2,
        index: 17.5,
        backgroundIndex: 3,
      });
      expect(ours.calls).toEqual(theirs.calls);
    }
  });

  it("stops after the positions asked for", () => {
    const count = (limit: number | null) => {
      const { context, calls } = recorder();
      drawExplorer(context, museum, { width: 600, layers: all, limit });
      return calls.filter((call) => call.startsWith("beginPath")).length;
    };
    // Position 0 has a disc and a rib; positions 1 and 2 a disc each.
    expect(count(0)).toBe(0);
    expect(count(1)).toBe(2);
    expect(count(3)).toBe(4);
    expect(count(null)).toBe(3618 + 1224);
  });

  it("runs the curve from point 1 to the last point but one", () => {
    const width = 900;
    const points = controlPoints(museum, width);
    const samples = curveSamples(museum, width, 8);
    expect(samples).toHaveLength(museum.spans * 8 + 1);
    expect(samples[0]!.x).toBeCloseTo(points[1]!.x, 9);
    expect(samples[0]!.y).toBeCloseTo(points[1]!.y, 9);
    const end = samples[samples.length - 1]!;
    expect(end.x).toBeCloseTo(points[museum.spans + 1]!.x, 9);
    expect(end.y).toBeCloseTo(points[museum.spans + 1]!.y, 9);
  });

  it("places every label without overlap, or none", () => {
    const bounds = { left: -500, top: -500, right: 500, bottom: 500 };
    const options = { height: 10, radius: 3, gap: 3, padding: 1, bounds };
    const spaced = [
      { x: 0, y: 0 },
      { x: 30, y: 0 },
      { x: 60, y: 0 },
    ];
    expect(placeLabels(spaced, [18, 18, 18], options)).toHaveLength(3);
    const crowded = [
      { x: 0, y: 0 },
      { x: 4, y: 0 },
      { x: 8, y: 0 },
    ];
    expect(placeLabels(crowded, [18, 18, 18], options)).toBeNull();
  });
});
