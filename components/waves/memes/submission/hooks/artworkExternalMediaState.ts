import type { MessageKey } from "@/i18n/messages/en-US.complete";
import "@/i18n/namespaces/artwork-feedback";
import { stripArweaveGatewayUrlPrefix } from "@/lib/media/arweave-gateways";
import {
  parseDecentralizedMediaRef,
  toNativeUri,
} from "@/lib/media/decentralized-media";
import type {
  InteractiveMediaMimeType,
  InteractiveMediaProvider,
} from "../constants/media";
import { DEFAULT_INTERACTIVE_MEDIA_MIME_TYPE } from "../constants/media";
import {
  INTERACTIVE_MEDIA_GATEWAY_BASE_URL,
  isInteractiveMediaContentIdentifier,
} from "../constants/security";

// A gateway can send its own diagnostic. Keep it separate from a local
// message key so the reader can change languages without another request.
export type LocalMediaError = {
  readonly key: Extract<MessageKey, `artworkFeedback.media.${string}`>;
};
export type MediaError = LocalMediaError | string | null;

export interface ExternalMediaState {
  input: string;
  sanitizedHash: string;
  provider: InteractiveMediaProvider;
  url: string;
  previewUrl: string;
  mimeType: InteractiveMediaMimeType;
  error: MediaError;
  status: "idle" | "pending" | "valid" | "invalid";
  isValid: boolean;
}

const sanitizeInteractiveHash = (
  input: string,
  provider: InteractiveMediaProvider
): string => {
  if (!input) {
    return "";
  }

  let value = input.trim();
  const parsed = parseDecentralizedMediaRef(value);
  if (
    parsed &&
    ((provider === "ipfs" && parsed.protocol === "ipfs") ||
      (provider === "arweave" && parsed.protocol === "arweave"))
  ) {
    if (provider === "ipfs") {
      return parsed.id;
    }

    return parsed.path ? `${parsed.id}/${parsed.path}` : parsed.id;
  }

  if (provider === "ipfs") {
    value = value.replace(/^ipfs:\/\//i, "");
    value = value.replace(/^https?:\/\/[^/]+\/ipfs\//i, "");
    value = value.replace(/^ipfs\//i, "");
  } else {
    value = stripArweaveGatewayUrlPrefix(value);
  }

  value = value.replace(/^\/+/, "");
  return value;
};

const isSafeRelativeGatewayPath = (path: string): boolean => {
  if (!path) {
    return false;
  }

  const trimmed = path.trim();
  if (trimmed !== path) {
    return false;
  }

  const lower = trimmed.toLowerCase();

  if (
    trimmed.startsWith("/") ||
    trimmed.startsWith("\\") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("\\\\") ||
    lower.startsWith("http:") ||
    lower.startsWith("https:") ||
    lower.includes("://") ||
    trimmed.includes("\n") ||
    trimmed.includes("\r")
  ) {
    return false;
  }

  return true;
};

interface ExternalMediaHashValidation {
  readonly sanitizedHash: string;
  readonly hasHash: boolean;
  readonly error: MediaError;
}

const getSubpathError = (
  provider: InteractiveMediaProvider
): LocalMediaError => {
  if (provider === "ipfs") {
    return { key: "artworkFeedback.media.ipfsRoot" };
  }

  return { key: "artworkFeedback.media.arweaveRoot" };
};

const getInvalidIdentifierError = (
  provider: InteractiveMediaProvider
): LocalMediaError => {
  if (provider === "ipfs") {
    return { key: "artworkFeedback.media.ipfsId" };
  }

  return { key: "artworkFeedback.media.arweaveId" };
};

const buildExternalMediaHashValidation = (
  input: string,
  provider: InteractiveMediaProvider
): ExternalMediaHashValidation => {
  const trimmedInput = input.trim();
  const sanitizedHash = sanitizeInteractiveHash(trimmedInput, provider);
  const hasHash = sanitizedHash.length > 0;

  if (!trimmedInput) {
    return { sanitizedHash, hasHash, error: null };
  }

  if (!hasHash) {
    return {
      sanitizedHash,
      hasHash,
      error: { key: "artworkFeedback.media.invalid" },
    };
  }

  if (/\s/.test(sanitizedHash)) {
    return {
      sanitizedHash,
      hasHash,
      error: { key: "artworkFeedback.media.space" },
    };
  }

  if (!isSafeRelativeGatewayPath(sanitizedHash)) {
    return {
      sanitizedHash,
      hasHash,
      error: { key: "artworkFeedback.media.origin" },
    };
  }

  const hashWithoutQuery = sanitizedHash.split(/[?#]/)[0] ?? sanitizedHash;
  if (hashWithoutQuery !== sanitizedHash) {
    return {
      sanitizedHash: hashWithoutQuery,
      hasHash,
      error: { key: "artworkFeedback.media.query" },
    };
  }

  if (sanitizedHash.includes("/")) {
    return {
      sanitizedHash,
      hasHash,
      error: getSubpathError(provider),
    };
  }

  if (sanitizedHash.includes("..")) {
    return {
      sanitizedHash,
      hasHash,
      error: { key: "artworkFeedback.media.path" },
    };
  }

  if (!isInteractiveMediaContentIdentifier(provider, sanitizedHash)) {
    return {
      sanitizedHash,
      hasHash,
      error: getInvalidIdentifierError(provider),
    };
  }

  return { sanitizedHash, hasHash, error: null };
};

const getExternalMediaStatus = (
  hasHash: boolean,
  error: MediaError
): ExternalMediaState["status"] => {
  if (!hasHash) {
    return "idle";
  }

  if (error) {
    return "invalid";
  }

  return "pending";
};

const buildExternalMediaUrls = (
  provider: InteractiveMediaProvider,
  sanitizedHash: string,
  status: ExternalMediaState["status"],
  error: MediaError
): Pick<ExternalMediaState, "previewUrl" | "url"> => {
  if (status === "idle" || error) {
    return { previewUrl: "", url: "" };
  }

  const previewUrl = `${INTERACTIVE_MEDIA_GATEWAY_BASE_URL[provider]}${sanitizedHash}`;
  const url = toNativeUri({
    protocol: provider === "arweave" ? "arweave" : "ipfs",
    id: sanitizedHash,
    path: "",
  });

  return { previewUrl, url };
};

export const buildExternalMediaState = (
  input: string,
  provider: InteractiveMediaProvider,
  mimeType: InteractiveMediaMimeType
): ExternalMediaState => {
  const { sanitizedHash, hasHash, error } = buildExternalMediaHashValidation(
    input,
    provider
  );
  const status = getExternalMediaStatus(hasHash, error);
  const { previewUrl, url } = buildExternalMediaUrls(
    provider,
    sanitizedHash,
    status,
    error
  );

  return {
    input,
    sanitizedHash,
    provider,
    url,
    previewUrl,
    mimeType,
    error,
    status,
    isValid: false,
  };
};

export const buildEmptyExternalMediaState = (): ExternalMediaState => ({
  input: "",
  sanitizedHash: "",
  provider: "ipfs",
  url: "",
  previewUrl: "",
  mimeType: DEFAULT_INTERACTIVE_MEDIA_MIME_TYPE,
  error: null,
  status: "idle",
  isValid: false,
});
