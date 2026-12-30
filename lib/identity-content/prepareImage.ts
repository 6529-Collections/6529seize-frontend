import { IMAGE_MAX_BYTES, imageTypeOf } from "./imageBytes";

/** Local still-frame preview. Only this new WebP is ever submitted. */
export async function prepareImage(file: File): Promise<Blob> {
  if (
    file.size === 0 ||
    file.size > IMAGE_MAX_BYTES ||
    !imageTypeOf(new Uint8Array(await file.slice(0, 16).arrayBuffer()))
  )
    throw new Error("format");
  const frame = await createImageBitmap(file);
  try {
    if (frame.width * frame.height > 16_777_216) throw new Error("size");
    const canvas = document.createElement("canvas");
    const ratio = Math.min(1, 2048 / Math.max(frame.width, frame.height));
    canvas.width = Math.max(1, Math.round(frame.width * ratio));
    canvas.height = Math.max(1, Math.round(frame.height * ratio));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas");
    ctx.drawImage(frame, 0, 0, canvas.width, canvas.height);
    const preview = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/webp", 0.88)
    );
    if (preview?.type !== "image/webp" || preview.size > IMAGE_MAX_BYTES)
      throw new Error("size");
    return preview;
  } finally {
    frame.close();
  }
}
