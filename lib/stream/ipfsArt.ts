import type { Hex } from "viem";

import { multiPartUpload } from "@/components/waves/create-wave/services/multiPartUpload";
import type { ApiDropMediaIpfsPinRequest } from "@/generated/models/ApiDropMediaIpfsPinRequest";
import type { ApiDropMediaIpfsPinResponse } from "@/generated/models/ApiDropMediaIpfsPinResponse";
import { ApiMediaUploadPurpose } from "@/generated/models/ApiMediaUploadPurpose";
import type { SupportedLocale } from "@/i18n/locales";
import { commonApiPost, getStructuredApiErrorStatus } from "@/services/api/common-api";
import { MediaUploadRefusedError } from "@/services/uploads/MediaUploadRefusedError";

import { MAX_IPFS_ART_BYTES } from "./artStorage";
import { fetchVerifiedIpfsFile, IPFS_BLOCK_BYTES, isStreamIpfsUri, singleBlockIpfsUri } from "./ipfs";

/**
 * Stores a work's art on IPFS before anything is signed.
 *
 * The file goes up through the site's media upload, the API pins what that
 * upload published, and the page then reads the pinned bytes back through a
 * gateway and hashes them itself. The upload removes identifying metadata from
 * images, so the pinned bytes can differ from the file the artist picked: the
 * work is made from the pinned bytes, and its recorded SHA-256 is theirs.
 */

/** The art as it is pinned: what the work records and what its address serves. */
export interface PinnedArt {
  /** `ipfs://` and the CID, in the one form the contracts take. */
  readonly uri: string;
  readonly bytes: Uint8Array;
  readonly mimeType: string;
  readonly sha256: Hex;
}

/** Each work's pinned art in package order; null for a work whose art goes on chain. */
export type ArtPins = readonly (PinnedArt | null)[];

export type IpfsArtStage = "uploading" | "processing" | "pinning" | "checking";

/**
 * Why the art could not be stored, by name; the page has a sentence for each.
 * `refused` carries the upload's own sentence (the daily limit, the file size).
 */
export type IpfsArtProblem =
  | "signIn"
  | "noProfile"
  | "tooLarge"
  | "notAvailable"
  | "notReady"
  | "node"
  | "wrongAnswer"
  | "hashMismatch"
  | "unreadable"
  | "refused"
  | "failed";

export class IpfsArtError extends Error {
  readonly problem: IpfsArtProblem;
  constructor(problem: IpfsArtProblem, message: string) {
    super(message);
    this.name = "IpfsArtError";
    this.problem = problem;
  }
}

/**
 * What a try got done, kept so the next try does not upload or pin again:
 * uploads count against the profile's daily limit.
 */
export interface IpfsArtProgress {
  mediaUrl?: string;
  pin?: ApiDropMediaIpfsPinResponse;
}

const PIN_PROBLEMS: Readonly<Record<number, IpfsArtProblem>> = {
  400: "notReady",
  401: "signIn",
  403: "noProfile",
  404: "notAvailable",
  408: "node",
  413: "tooLarge",
  429: "refused",
  502: "node",
  504: "node",
};

async function pin(mediaUrl: string, signal: AbortSignal | undefined): Promise<ApiDropMediaIpfsPinResponse> {
  try {
    return await commonApiPost<ApiDropMediaIpfsPinRequest, ApiDropMediaIpfsPinResponse>({
      endpoint: "drop-media/ipfs-pin",
      body: { media_url: mediaUrl },
      errorMode: "structured",
      signal,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    const status = getStructuredApiErrorStatus(error);
    // A lost response can follow a successful pin. Keep the published upload for a retry.
    const problem = status === undefined || status === 0 ? "node" : (PIN_PROBLEMS[status] ?? "failed");
    const answered = status === undefined ? "no answer" : `status ${status}`;
    throw new IpfsArtError(problem, `the pin request failed (${answered})`);
  }
}

/**
 * The pin's answer, held to what the contracts take and to what the page can
 * check: the address must be the fixed-profile form, and for a file of one
 * block it must be the address its SHA-256 gives.
 */
function checkedPin(answer: ApiDropMediaIpfsPinResponse): { uri: string; sha256: Hex; size: number; mimeType: string } {
  const wrong = (what: string) => new IpfsArtError("wrongAnswer", `the pin answered ${what}`);
  const uri = answer.ipfs_url;
  if (typeof uri !== "string" || !isStreamIpfsUri(uri) || uri !== `ipfs://${answer.cid}`) throw wrong("an address the contracts do not take");
  if (typeof answer.sha256 !== "string" || !/^[0-9a-f]{64}$/.test(answer.sha256)) throw wrong("no SHA-256");
  const size = answer.size_bytes;
  if (!Number.isSafeInteger(size) || size <= 0) throw wrong("no size");
  if (size > MAX_IPFS_ART_BYTES) throw new IpfsArtError("tooLarge", `the pinned file is ${size} bytes`);
  if (typeof answer.mime_type !== "string" || !answer.mime_type.startsWith("image/")) throw wrong("a file that is not an image");
  const sha256: Hex = `0x${answer.sha256}`;
  const oneBlock = size <= IPFS_BLOCK_BYTES;
  if (oneBlock ? uri !== singleBlockIpfsUri(sha256) : !uri.startsWith("ipfs://bafybei")) throw wrong("an address that is not this file's");
  return { uri, sha256, size, mimeType: answer.mime_type };
}

interface StoreArtArgs {
  /** The file as the artist picked it. */
  readonly file: { readonly bytes: Uint8Array; readonly mimeType: string; readonly name: string };
  /** Filled as the try goes, and read on the next try. */
  readonly progress: IpfsArtProgress;
  readonly locale?: SupportedLocale | undefined;
  readonly onStage?: ((stage: IpfsArtStage, percent?: number) => void) | undefined;
  readonly signal?: AbortSignal | undefined;
  readonly fetch?: typeof fetch | undefined;
}

async function upload(args: StoreArtArgs): Promise<string> {
  const { file } = args;
  try {
    const media = await multiPartUpload({
      file: new File([file.bytes as BlobPart], file.name, { type: file.mimeType }),
      path: "drop",
      // The only purpose a file outside a decision entry may have; it removes identifying metadata from images.
      purpose: ApiMediaUploadPurpose.Chat,
      onProgress: (percent) => args.onStage?.("uploading", percent),
      onProcessing: () => args.onStage?.("processing"),
      waitForReady: true,
      signal: args.signal,
      locale: args.locale,
    });
    return media.url;
  } catch (error) {
    if (args.signal?.aborted) throw error;
    // The upload's own refusals (the daily limit, the size) are written for the person uploading.
    if (error instanceof MediaUploadRefusedError) throw new IpfsArtError("refused", error.message);
    const status = getStructuredApiErrorStatus(error);
    if (status === 401) throw new IpfsArtError("signIn", "the upload needs a signed-in profile");
    if (status === 403) throw new IpfsArtError("noProfile", "the upload needs a 6529 profile");
    throw new IpfsArtError("failed", error instanceof Error ? error.message : "the upload failed");
  }
}

/**
 * Uploads the file, pins it and reads it back. Returns the pinned art only
 * when the bytes a gateway serves at the pinned address hash to the SHA-256
 * the pin reported: nothing is signed for art the page could not read and
 * check itself. Throws an `IpfsArtError` otherwise.
 */
export async function storeArtOnIpfs(args: StoreArtArgs): Promise<PinnedArt> {
  const { progress } = args;
  if (!progress.pin) {
    progress.mediaUrl ??= await upload(args);
    args.onStage?.("pinning");
    progress.pin = await pin(progress.mediaUrl, args.signal);
  }
  let pinned: ReturnType<typeof checkedPin>;
  try {
    pinned = checkedPin(progress.pin);
  } catch (error) {
    // A wrong answer is not kept: the next try asks again.
    delete progress.pin;
    throw error;
  }
  args.onStage?.("checking");
  const read = await fetchVerifiedIpfsFile({ uri: pinned.uri, sha256: pinned.sha256, maxBytes: pinned.size, signal: args.signal, fetch: args.fetch });
  if (!read.ok) {
    throw new IpfsArtError(
      read.reason === "mismatch" ? "hashMismatch" : "unreadable",
      read.reason === "mismatch" ? "the pinned file does not hash to what the pin reported" : "no gateway served the pinned file"
    );
  }
  return { uri: pinned.uri, bytes: read.bytes, mimeType: pinned.mimeType, sha256: pinned.sha256 };
}
