import { createHash } from "node:crypto";
import runs from "@/__tests__/fixtures/museum-squiggle/script-runs.json";
import {
  discCount,
  discHue,
  drawSquiggle,
  hashBytes,
  squiggleParams,
} from "@/lib/museum/squiggle/script";
import {
  officialTraitRows,
  officialTraits,
} from "@/lib/museum/squiggle/traits";
import { CanvasRecorder } from "./canvasRecorder";

const sha256 = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");

describe("the Museum's transcription of the Chromie Squiggle script", () => {
  it.each(runs.runs.map((run) => [run.token, run] as const))(
    "paints #%i exactly as the on-chain script with p5.js 1.0.0 does",
    (_token, run) => {
      const recorder = new CanvasRecorder();
      drawSquiggle(recorder, squiggleParams(run.hash), { width: 600 });
      expect(recorder.ops).toHaveLength(run.opsCount);
      expect(sha256(recorder.ops)).toBe(run.opsSha256);
    }
  );

  it.each(runs.runs.map((run) => [run.token, run] as const))(
    "gives #%i the nine features Art Blocks' metadata gives it",
    (_token, run) => {
      const rows = Object.fromEntries(
        officialTraitRows(officialTraits(squiggleParams(run.hash)))
      );
      for (const [name, value] of Object.entries(run.features)) {
        expect(rows[name]).toBe(String(value));
      }
    }
  );

  it("reads #6529's hash as the script does", () => {
    const params = squiggleParams(
      "0xa26445775f4debf15cab60ab2ef32ddb926e21464e72e8360555e801a24bcaf3"
    );
    expect(params.type).toBe("Ribbed");
    expect(params.startColor).toBe(75);
    expect(params.reverse).toBe(false);
    expect(params.ribGrey).toBe(85);
    expect(params.spans).toBe(18);
    expect(params.steps).toBe(200);
    expect(discCount(params)).toBe(3618);
    expect(discHue(params, 0)).toBe(75);
    expect(params.segments).toBeCloseTo(19.2784, 3);
  });

  it("refuses a value that is not a 32-byte hash", () => {
    expect(() => hashBytes("0x1234")).toThrow("not a 32-byte hash");
    expect(hashBytes(`0x${"ff".repeat(32)}`)).toHaveLength(32);
  });
});
