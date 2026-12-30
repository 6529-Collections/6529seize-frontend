import { createHash } from "node:crypto";

import {
  createFetchDeadline,
  discardResponse,
} from "@/lib/fetch/fetchDeadline";

import type { AiReleaseFile } from "./releaseFeed";
import {
  getAiReleaseObjectKey,
  presignAiReleaseObject,
} from "./releasesBucket";

const MAX_NOTES_BYTES = 65_536;
const NOTES_TIMEOUT_MS = 5_000;

// Match ai-releases::notes::check. Keep a leading BOM visible so we reject
// it too. Only LF and tab are allowed among the control characters.
function validNotes(bytes: Uint8Array): boolean {
  const text = new TextDecoder("utf-8", {
    fatal: true,
    ignoreBOM: true,
  }).decode(bytes);
  return !/[\p{Cc}\u2028-\u202e\u2066-\u2069\ufeff]/u.test(
    text.replaceAll("\n", "").replaceAll("\t", "")
  );
}

function isFullResponse(response: Response, size: number): boolean {
  const length = response.headers.get("content-length");
  const encoding = response.headers.get("content-encoding");
  return (
    response.status === 200 &&
    !response.redirected &&
    !response.headers.has("content-range") &&
    (encoding === null || encoding.toLowerCase() === "identity") &&
    (length === null || length === String(size))
  );
}

async function readExactBytes(
  response: Response,
  size: number,
  signal: AbortSignal
): Promise<Uint8Array<ArrayBuffer> | null> {
  if (!response.body || !isFullResponse(response, size)) {
    discardResponse(response);
    return null;
  }
  const reader = response.body.getReader();
  const cancel = () => {
    void reader.cancel().catch(() => undefined);
  };
  signal.addEventListener("abort", cancel, { once: true });
  const bytes = new Uint8Array(size);
  let offset = 0;
  try {
    let chunk = await reader.read();
    while (!chunk.done) {
      const { value } = chunk;
      if (value.byteLength > size - offset) {
        cancel();
        return null;
      }
      bytes.set(value, offset);
      offset += value.byteLength;
      chunk = await reader.read();
    }
    return offset === size ? bytes : null;
  } finally {
    signal.removeEventListener("abort", cancel);
    reader.releaseLock();
  }
}

/** The updater reads notes without following a redirect. Send only the
 * original bytes that match the newest release's signed size and SHA-256. */
export async function readAiReleaseNotes(
  version: string,
  file: AiReleaseFile
): Promise<Uint8Array<ArrayBuffer> | null> {
  const { size } = file;
  if (
    file.name !== "NOTES.md" ||
    size === null ||
    !Number.isSafeInteger(size) ||
    size < 0 ||
    size > MAX_NOTES_BYTES
  ) {
    return null;
  }

  const deadline = createFetchDeadline(
    undefined,
    NOTES_TIMEOUT_MS,
    () => new Error("Release notes timed out")
  );
  try {
    const url = await deadline.run(() =>
      presignAiReleaseObject(getAiReleaseObjectKey(version, file.name), {
        expiresInSeconds: 60,
      })
    );
    const response = await deadline.run(() =>
      fetch(url, {
        signal: deadline.signal,
        cache: "no-store",
        redirect: "error",
      })
    );
    const bytes = await deadline.run(() =>
      readExactBytes(response, size, deadline.signal)
    );
    if (
      !bytes ||
      createHash("sha256").update(bytes).digest("hex") !== file.sha256
    ) {
      return null;
    }
    return validNotes(bytes) ? bytes : null;
  } catch {
    // Storage errors can include the presigned URL.
    return null;
  } finally {
    deadline.dispose();
  }
}
