import { bytesToHex, keccak256, toBytes, type Hex } from "viem";

/** ContentStore stores files in chunks of at most this many bytes. */
const CHUNK_SIZE = 24_575;
/** Identity encoding: the stored bytes are the media itself. */
export const ENCODING_IDENTITY = 0;
/**
 * The largest primary file the create page stores: eight content-store chunks
 * (about 192 KB). Storing costs about 1,600 gas per byte on Sepolia, so the
 * page shows the estimated fee before anything is sent.
 */
export const MAX_MEDIA_BYTES = CHUNK_SIZE * 8;

export interface StoredFile {
  readonly bytes: Uint8Array;
  readonly mimeType: string;
  /** SHA-256 of the bytes, as the manifest and the work's media list declare it. */
  readonly sha256: Hex;
  /** keccak256 of each chunk, in order. */
  readonly chunkHashes: readonly Hex[];
  readonly chunks: readonly Uint8Array[];
}

function splitChunks(bytes: Uint8Array): Uint8Array[] {
  const chunks: Uint8Array[] = [];
  for (let offset = 0; offset < bytes.length; offset += CHUNK_SIZE) {
    chunks.push(bytes.slice(offset, offset + CHUNK_SIZE));
  }
  return chunks;
}

async function sha256Of(bytes: Uint8Array): Promise<Hex> {
  const digest = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  return bytesToHex(new Uint8Array(digest));
}

export async function toStoredFile(
  bytes: Uint8Array,
  mimeType: string
): Promise<StoredFile> {
  const chunks = splitChunks(bytes);
  return {
    bytes,
    mimeType,
    sha256: await sha256Of(bytes),
    chunks,
    chunkHashes: chunks.map((chunk) => keccak256(chunk)),
  };
}

interface WorkRecord {
  readonly name: string;
  readonly description: string;
  readonly artist: string;
  /** Credited collaborators' addresses, after the lead. */
  readonly collaborators?: readonly string[] | undefined;
  readonly year: number;
}

/** The work's descriptive record, stored beside the media as JSON. */
export function recordBytes(record: WorkRecord): Uint8Array {
  return toBytes(
    JSON.stringify({
      name: record.name,
      description: record.description,
      // The lead first, then each credited collaborator by address.
      artists: [record.artist, ...(record.collaborators ?? [])],
      year: record.year,
    })
  );
}

const IMAGE_ATTEMPTS: readonly { size: number; quality: number }[] = [
  { size: 2048, quality: 0.86 },
  { size: 1600, quality: 0.84 },
  { size: 1280, quality: 0.82 },
  { size: 1024, quality: 0.8 },
  { size: 768, quality: 0.76 },
  { size: 640, quality: 0.7 },
  { size: 512, quality: 0.66 },
];

/** Approximate Sepolia gas for one stored byte, measured on the r8 uploads. */
const GAS_PER_STORED_BYTE = 1_650n;
/** Each stored file adds a manifest registration. */
const GAS_PER_FILE = 600_000n;

/**
 * Approximate Sepolia gas of the steps after the files, per run. Independent:
 * approval, start, record publish (measured on r8). Curated: package
 * registration 284k, first acceptance 842k, SaleStarter.start 2.76M (r9
 * receipts, in `script/sepolia/open-gate.md` of the public 6529-stream
 * contracts repository), a new collection 482k.
 */
const STEP_GAS = {
  independent: 4_500_000n,
  curated: 284_000n + 842_000n + 2_762_000n + 300_000n,
  newCollection: 482_000n,
  editionSale: 1_500_000n,
} as const;
/** The Independent run also stores a small start file (about 1.5 KB) so anyone can start the sale. */
const START_FILE_BYTES = 1_500;

/** A rough total of the gas a create run uses, for the fee shown before it starts. */
export function estimateCreateGas(args: {
  readonly mediaBytes: number;
  readonly recordBytes: number;
  readonly curated: boolean;
  readonly newCollection: boolean;
  readonly editions: boolean;
}): bigint {
  const startFile = args.curated ? 0 : START_FILE_BYTES;
  const stored = BigInt(args.mediaBytes + args.recordBytes + startFile);
  const files = BigInt(Math.ceil(args.mediaBytes / CHUNK_SIZE) + (args.curated ? 1 : 2));
  let steps = args.curated ? STEP_GAS.curated : STEP_GAS.independent;
  if (args.curated && args.newCollection) steps += STEP_GAS.newCollection;
  if (args.editions) steps += STEP_GAS.editionSale;
  return stored * GAS_PER_STORED_BYTE + files * GAS_PER_FILE + steps;
}

/**
 * Shrinks a picked image to a WebP small enough to store on Sepolia. SVG and
 * files already under the limit are kept as they are.
 */
export async function prepareMedia(
  file: File
): Promise<{ bytes: Uint8Array; mimeType: string } | null> {
  const original = new Uint8Array(await file.arrayBuffer());
  const mimeType = file.type.toLowerCase();
  if (original.length <= MAX_MEDIA_BYTES && mimeType.startsWith("image/")) {
    return { bytes: original, mimeType };
  }
  if (!/^image\/(png|jpeg|webp|gif)$/.test(mimeType)) {
    return null;
  }
  const bitmap = await createImageBitmap(file);
  try {
    return await shrinkToWebp(bitmap, IMAGE_ATTEMPTS, MAX_MEDIA_BYTES);
  } finally {
    bitmap.close();
  }
}

const WEBP = "image/webp";

/** The first of the attempts (size, quality) whose WebP fits in maxBytes, or null. */
async function shrinkToWebp(
  bitmap: ImageBitmap,
  attempts: readonly { size: number; quality: number }[],
  maxBytes: number
): Promise<{ bytes: Uint8Array; mimeType: string } | null> {
  for (const attempt of attempts) {
    const scale = Math.min(1, attempt.size / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, WEBP, attempt.quality));
    if (blob?.type === WEBP && blob.size <= maxBytes) {
      return { bytes: new Uint8Array(await blob.arrayBuffer()), mimeType: WEBP };
    }
  }
  return null;
}

/**
 * The renderer inlines a preview only up to 16,384 weighted bytes, and a file
 * stored as is counts four times (Renderer.sol MAX_PREVIEW_BYTES); no contract
 * enforces it, so the page does.
 */
export const MAX_PREVIEW_BYTES = 4_096;

const PREVIEW_ATTEMPTS: readonly { size: number; quality: number }[] = [
  { size: 256, quality: 0.7 },
  { size: 200, quality: 0.62 },
  { size: 160, quality: 0.55 },
  { size: 128, quality: 0.5 },
  { size: 96, quality: 0.45 },
];

/**
 * Decodes image bytes for drawing. Browsers decode SVG only through an image
 * element (createImageBitmap refuses an SVG blob), so SVG goes that way.
 */
async function decodeImage(media: { bytes: Uint8Array; mimeType: string }): Promise<ImageBitmap> {
  const blob = new Blob([media.bytes as BlobPart], { type: media.mimeType });
  if (media.mimeType !== "image/svg+xml") return createImageBitmap(blob);
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.decoding = "async";
    image.src = url;
    await image.decode();
    // Rasterized at 512 px on the long side, keeping the aspect ratio (square if it has no size).
    const width = image.naturalWidth || 512;
    const height = image.naturalHeight || 512;
    const scale = 512 / Math.max(width, height);
    return await createImageBitmap(image, {
      resizeWidth: Math.max(1, Math.round(width * scale)),
      resizeHeight: Math.max(1, Math.round(height * scale)),
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * A small WebP preview made from the art, small enough for the renderer to
 * inline, or null when the art cannot be drawn or no size fits.
 */
export async function makePreview(media: { bytes: Uint8Array; mimeType: string }): Promise<{ bytes: Uint8Array; mimeType: string } | null> {
  const bitmap = await decodeImage(media).catch(() => null);
  if (!bitmap) return null;
  try {
    return await shrinkToWebp(bitmap, PREVIEW_ATTEMPTS, MAX_PREVIEW_BYTES);
  } finally {
    bitmap.close();
  }
}

/** A data URL for stored media bytes, for showing a work's art. */
export function mediaDataUrl(bytes: Uint8Array, mimeType: string): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCodePoint(byte);
  return `data:${mimeType};base64,${btoa(binary)}`;
}
