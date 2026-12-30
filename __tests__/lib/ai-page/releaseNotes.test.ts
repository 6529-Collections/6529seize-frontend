/** @jest-environment node */
import { createHash } from "node:crypto";

import type { AiReleaseFile } from "@/lib/ai-page/releaseFeed";
import { readAiReleaseNotes } from "@/lib/ai-page/releaseNotes";
import { presignAiReleaseObject } from "@/lib/ai-page/releasesBucket";

jest.mock("@/lib/ai-page/releasesBucket", () => ({
  getAiReleaseObjectKey: (version: string, name: string) =>
    `releases/${version}/${name}`,
  presignAiReleaseObject: jest.fn(),
}));

const version = "0.1.0-rc.11";
const example = new TextEncoder().encode("Hello\n");

function listed(bytes: Uint8Array = example): AiReleaseFile {
  return {
    name: "NOTES.md",
    size: bytes.byteLength,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    system: null,
    signed: null,
  };
}

describe("reading full AI release notes", () => {
  beforeEach(() => {
    jest
      .mocked(presignAiReleaseObject)
      .mockReset()
      .mockResolvedValue("https://bucket.example/notes");
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("accepts exactly 64 KiB, even across chunks", async () => {
    const bytes = new Uint8Array(65_536).fill(97);
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(bytes.slice(0, 3));
        controller.enqueue(bytes.slice(3));
        controller.close();
      },
    });
    jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(
        new Response(stream, { headers: { "Content-Length": "65536" } })
      );
    const result = await readAiReleaseNotes(version, listed(bytes));
    expect(result?.byteLength).toBe(65_536);
    expect(presignAiReleaseObject).toHaveBeenCalledWith(
      "releases/0.1.0-rc.11/NOTES.md",
      { expiresInSeconds: 60 }
    );
  });

  it.each([null, -1, 2.5, 65_537])(
    "refuses size %s before signing",
    async (size) => {
      const file = { ...listed(), size };
      expect(await readAiReleaseNotes(version, file)).toBeNull();
      expect(presignAiReleaseObject).not.toHaveBeenCalled();
    }
  );

  it.each<ResponseInit>([
    { status: 302 },
    { status: 403 },
    { status: 206 },
    { headers: { "Content-Length": "7" } },
    { headers: { "Content-Length": "6.0" } },
    { headers: { "Content-Range": "bytes 0-5/7" } },
    { headers: { "Content-Encoding": "gzip" } },
  ])("rejects an incomplete or unexpected response %j", async (init) => {
    const response = new Response(example, init);
    jest.spyOn(globalThis, "fetch").mockResolvedValue(response);
    expect(await readAiReleaseNotes(version, listed())).toBeNull();
    expect(response.bodyUsed).toBe(true);
  });

  it("cancels a stream as soon as it exceeds the signed size", async () => {
    const cancel = jest.fn();
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(example);
        controller.enqueue(example);
      },
      cancel,
    });
    jest.spyOn(globalThis, "fetch").mockResolvedValue(new Response(stream));
    expect(await readAiReleaseNotes(version, listed())).toBeNull();
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it("verifies the bytes without a Content-Length header", async () => {
    const response = new Response(example);
    expect(response.headers.has("Content-Length")).toBe(false);
    jest.spyOn(globalThis, "fetch").mockResolvedValue(response);
    expect(await readAiReleaseNotes(version, listed())).toEqual(example);
  });

  it("refuses a short body even if its digest matches", async () => {
    jest.spyOn(globalThis, "fetch").mockResolvedValue(new Response(example));
    expect(
      await readAiReleaseNotes(version, { ...listed(), size: 7 })
    ).toBeNull();
  });

  it.each(["\r", "\u0085", "\u2028", "\u202e", "\u2066", "\ufeff"])(
    "refuses signed text with a forbidden character %j",
    async (text) => {
      const bytes = new TextEncoder().encode(text);
      jest.spyOn(globalThis, "fetch").mockResolvedValue(new Response(bytes));
      expect(await readAiReleaseNotes(version, listed(bytes))).toBeNull();
    }
  );

  it("refuses signed bytes that are not UTF-8", async () => {
    const bytes = new Uint8Array([255]);
    jest.spyOn(globalThis, "fetch").mockResolvedValue(new Response(bytes));
    expect(await readAiReleaseNotes(version, listed(bytes))).toBeNull();
  });

  it("keeps the deadline through the last byte", async () => {
    jest.useFakeTimers();
    const cancel = jest.fn();
    const response = new Response(new ReadableStream({ cancel }));
    const fetchNotes = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(response);
    const pending = readAiReleaseNotes(version, listed());
    await jest.advanceTimersByTimeAsync(5_000);
    expect(await pending).toBeNull();
    expect(fetchNotes.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
    expect(cancel).toHaveBeenCalledTimes(1);
  });
});
