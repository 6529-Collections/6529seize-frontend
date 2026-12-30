import "@/i18n/namespaces/competitions";
import "@/i18n/namespaces/wave-stream-controls";

// Supported MIME types when creators embed hosted interactive experiences.
export const ALLOWED_INTERACTIVE_MEDIA_MIME_TYPES = [
  {
    value: "text/html",
    labelKey: "waveStreamControls.remaining.interactiveHtml",
    format: null,
  },
  { value: "image/png", labelKey: "competitions.media.IMAGE", format: "PNG" },
  { value: "image/jpeg", labelKey: "competitions.media.IMAGE", format: "JPG" },
  { value: "video/mp4", labelKey: "competitions.media.VIDEO", format: "MP4" },
  { value: "video/webm", labelKey: "competitions.media.VIDEO", format: "WebM" },
] as const;

export const DEFAULT_INTERACTIVE_MEDIA_MIME_TYPE =
  ALLOWED_INTERACTIVE_MEDIA_MIME_TYPES[0].value;

export type InteractiveMediaMimeType =
  (typeof ALLOWED_INTERACTIVE_MEDIA_MIME_TYPES)[number]["value"];

export const INTERACTIVE_MEDIA_PROVIDERS = [
  { key: "ipfs", label: "IPFS" },
  { key: "arweave", label: "Arweave" },
] as const;

export type InteractiveMediaProvider =
  (typeof INTERACTIVE_MEDIA_PROVIDERS)[number]["key"];
