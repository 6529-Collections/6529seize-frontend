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
  if (animation && "sha256" in animation) {
    files.push({
      kind: "animation",
      id: claim.animation_location ?? "",
      hash: animation.sha256,
      bytes: animation.bytes,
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
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) throw new Error("File exceeds limit");
      chunks.push(value);
    }
  } finally {
    await reader.cancel();
  }
  if (!size) throw new Error("Empty response");
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return bytes;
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

function matchesClaim(bytes: Uint8Array, claim: MintingClaim) {
  const data: unknown = JSON.parse(new TextDecoder().decode(bytes));
  if (data === null || typeof data !== "object" || !claim.image_location)
    return false;
  const image = "https://arweave.net/" + claim.image_location;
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
  try {
    const limit =
      file.kind === "metadata" ? 750000 : Math.min(file.bytes ?? 0, 250000000);
    if (!Number.isSafeInteger(limit) || limit <= 0)
      throw new Error("Missing size");
    const bytes = await read("https://arweave.net/" + file.id, limit, signal);
    downloaded = true;
    if (file.kind === "metadata")
      return { downloaded, verified: matchesClaim(bytes, claim) };
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    const hash = bytesToHex(new Uint8Array(digest)).slice(2);
    return {
      downloaded,
      verified:
        bytes.length === file.bytes && hash === file.hash?.toLowerCase(),
    };
  } catch {
    return { downloaded, verified: false };
  }
}

export async function checkPublication(
  file: Check,
  claim: MintingClaim,
  signal: AbortSignal
) {
  if (!/^[\w-]{43}$/.test(file.id))
    return { block: null, downloaded: false, verified: false };
  const timeout = AbortSignal.any([signal, AbortSignal.timeout(90000)]);
  const [block, result] = await Promise.all([
    blockNumber(file.id, timeout),
    checkBytes(file, claim, timeout),
  ]);
  return { block, ...result };
}
