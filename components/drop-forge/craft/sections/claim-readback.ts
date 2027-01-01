import type { MintingClaim } from "@/generated/models/MintingClaim";
import { bytesToHex } from "viem";

type Check = {
  readonly id: string;
  readonly kind: "image" | "animation" | "metadata";
  readonly hash?: string | undefined;
  readonly bytes?: number | undefined;
};

export function claimFiles(claim: MintingClaim) {
  const animation = claim.animation_details;
  const files: Check[] = [
    { kind: "metadata", id: claim.metadata_location ?? "" },
    {
      kind: "image",
      id: claim.image_location ?? "",
      hash: claim.image_details?.sha256,
      bytes: claim.image_details?.bytes,
    },
  ];
  if (claim.animation_location || animation) {
    files.push({
      kind: "animation",
      id: claim.animation_location ?? "",
      hash: animation && "sha256" in animation ? animation.sha256 : undefined,
      bytes: animation && "bytes" in animation ? animation.bytes : undefined,
    });
  }
  return files;
}

class AwaitingBlock extends Error {}

async function read(url: string, limit: number, signal: AbortSignal) {
  const response = await fetch(url, {
    signal,
    cache: "no-store",
    credentials: "omit",
    referrerPolicy: "no-referrer",
  });
  if (
    response.status !== 200 ||
    !response.body ||
    Number(response.headers.get("content-length")) > limit
  ) {
    await response.body?.cancel();
    if (response.status === 202) throw new AwaitingBlock();
    throw new Error("Unavailable");
  }
  const reader = response.body.getReader();
  let buffer = new Uint8Array(0);
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) throw new Error("File exceeds limit");
      if (size > buffer.length) {
        const next = new Uint8Array(
          Math.min(limit, Math.max(size, buffer.length * 2, 65536))
        );
        next.set(buffer);
        buffer = next;
      }
      buffer.set(value, size - value.byteLength);
    }
  } finally {
    await reader.cancel();
  }
  if (!size) throw new Error("Empty response");
  return buffer.subarray(0, size);
}

async function blockNumber(
  id: string,
  signal: AbortSignal
): Promise<number | "pending" | null> {
  try {
    const bytes = await read(
      "https://arweave.net/tx/" + id + "/status",
      8192,
      signal
    );
    const status: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (
      status !== null &&
      typeof status === "object" &&
      "number_of_confirmations" in status &&
      typeof status.number_of_confirmations === "number" &&
      Number.isSafeInteger(status.number_of_confirmations) &&
      status.number_of_confirmations > 0 &&
      "block_indep_hash" in status &&
      typeof status.block_indep_hash === "string" &&
      status.block_indep_hash &&
      "block_height" in status &&
      typeof status.block_height === "number" &&
      Number.isSafeInteger(status.block_height) &&
      status.block_height > 0
    )
      return status.block_height;
  } catch (error) {
    return error instanceof AwaitingBlock ? "pending" : null;
  }
  return null;
}

function locationUrl(id: string) {
  return /^[\w-]{43}$/.test(id) ? "https://arweave.net/" + id : id;
}

function matchesClaim(bytes: Uint8Array, claim: MintingClaim) {
  const data: unknown = JSON.parse(new TextDecoder().decode(bytes));
  if (
    data === null ||
    typeof data !== "object" ||
    !claim.image_location ||
    !claim.name
  )
    return false;
  const image = locationUrl(claim.image_location);
  const animation = claim.animation_location
    ? locationUrl(claim.animation_location)
    : undefined;
  if (
    ("animation_url" in data ? data.animation_url : undefined) !== animation ||
    ("animation" in data && data.animation !== animation)
  )
    return false;
  return (
    "name" in data &&
    data.name === claim.name.trim() &&
    "image" in data &&
    data.image === image &&
    "image_url" in data &&
    data.image_url === image &&
    "attributes" in data &&
    Array.isArray(data.attributes) &&
    data.attributes.some(
      (item: unknown) =>
        item !== null &&
        typeof item === "object" &&
        "trait_type" in item &&
        item.trait_type === "Type - Card" &&
        "value" in item &&
        String(item.value) === String(claim.claim_id)
    )
  );
}

async function checkBytes(
  file: Check,
  claim: MintingClaim,
  signal: AbortSignal
) {
  let downloaded = false;
  const limit = file.kind === "metadata" ? 750000 : file.bytes;
  if (
    limit === undefined ||
    !Number.isSafeInteger(limit) ||
    limit <= 0 ||
    limit > 250000000
  )
    return { downloaded: null, verified: null };
  try {
    const bytes = await read("https://arweave.net/" + file.id, limit, signal);
    downloaded = true;
    if (file.kind === "metadata")
      return { downloaded, verified: matchesClaim(bytes, claim) };
    if (!file.hash || typeof crypto.subtle === "undefined")
      return { downloaded, verified: null };
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    const hash = bytesToHex(new Uint8Array(digest)).slice(2);
    return {
      downloaded,
      verified: bytes.length === file.bytes && hash === file.hash.toLowerCase(),
    };
  } catch {
    if (signal.aborted)
      return { downloaded: downloaded || null, verified: null };
    return { downloaded, verified: false };
  }
}

export async function checkPublication(
  file: Check,
  claim: MintingClaim,
  signal: AbortSignal
) {
  if (!/^[\w-]{43}$/.test(file.id))
    return { block: null, downloaded: null, verified: null };
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal.aborted) abort();
  signal.addEventListener("abort", abort, { once: true });
  const duration = (file.bytes ?? 0) > 5000000 ? 300000 : 30000;
  const timer = setTimeout(abort, duration);
  try {
    const [block, result] = await Promise.all([
      blockNumber(file.id, controller.signal),
      checkBytes(file, claim, controller.signal),
    ]);
    return { block, ...result };
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", abort);
  }
}
