import { SCALABLE_IMAGE_PREFIXES } from "@/helpers/image-resize-cdn";

const KEY = "6529:discover:main-stage:v1";
export const MAIN_STAGE_PREVIEW_MAX_AGE_MS = 15 * 60 * 1000;
const MAX_LENGTH = 4096;

export type MainStagePreview = {
  readonly wave: string;
  readonly expiresAt: number;
  readonly src: string;
  readonly title: string | null;
  readonly artist: string | null;
};

function isPublicImage(src: string): boolean {
  return (
    !/[?#]/.test(src) &&
    SCALABLE_IMAGE_PREFIXES.some((prefix) => src.startsWith(prefix))
  );
}

// Keep a single public preview in this tab. A reload must never extend its life.
export function readMainStagePreview(waveId: string): MainStagePreview | null {
  try {
    const raw = globalThis.sessionStorage.getItem(KEY);
    if (!raw || raw.length > MAX_LENGTH) return null;
    const entry: unknown = JSON.parse(raw);
    if (entry === null || typeof entry !== "object") return null;
    const { wave, expiresAt, src, title, artist } = entry as Record<
      string,
      unknown
    >;
    const now = Date.now();
    if (
      wave !== waveId ||
      typeof expiresAt !== "number" ||
      expiresAt <= now ||
      expiresAt > now + MAIN_STAGE_PREVIEW_MAX_AGE_MS ||
      typeof src !== "string" ||
      !isPublicImage(src) ||
      !(title === null || typeof title === "string") ||
      !(artist === null || typeof artist === "string")
    )
      return null;
    return { wave, expiresAt, src, title, artist };
  } catch {
    return null;
  }
}

export function saveMainStagePreview(entry: MainStagePreview | null): void {
  try {
    if (entry && entry.expiresAt > Date.now() && isPublicImage(entry.src)) {
      const raw = JSON.stringify(entry);
      if (raw.length <= MAX_LENGTH) {
        globalThis.sessionStorage.setItem(KEY, raw);
        return;
      }
    }
    globalThis.sessionStorage.removeItem(KEY);
  } catch {
    // Private browsing and storage limits can prevent saving the preview.
  }
}
