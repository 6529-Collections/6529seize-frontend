import type { ApiCreateMediaUrlResponse } from "@/generated/models/ApiCreateMediaUrlResponse";
import type { ApiMediaUploadMimeType } from "@/generated/models/ApiMediaUploadMimeType";
import type { DistributionPhotoCompleteRequest } from "@/generated/models/DistributionPhotoCompleteRequest";
import type { DistributionPhotoCompleteResponse } from "@/generated/models/DistributionPhotoCompleteResponse";
import type { DistributionPhoto } from "@/generated/models/DistributionPhoto";
import { fetchAllPages } from "@/services/6529api";
import { apiUrl } from "@/services/api/api-endpoints";
import { commonApiPost } from "@/services/api/common-api";
import {
  getApiMediaUploadMimeType,
  multipartUploadCore,
} from "@/services/uploads/multipartUploadCore";
import axios from "axios";

const SIMPLE_UPLOAD_THRESHOLD = 5 * 1024 * 1024;

interface DistributionPhotoSaveParams {
  contract: string;
  tokenId: string;
  photos: readonly (string | File)[];
  expectedLinks: readonly string[];
}

interface SingleFileUploadParams {
  contract: string;
  tokenId: string;
  file: File;
}

interface MediaUploadUrlRequest {
  content_type: ApiMediaUploadMimeType;
  file_name: string;
}

async function uploadSingleFile({
  contract,
  tokenId,
  file,
}: SingleFileUploadParams): Promise<string> {
  const endpoint = `distribution_photos/${contract}/${tokenId}/prep`;
  const contentType = getApiMediaUploadMimeType(file);

  const prepData = await commonApiPost<
    MediaUploadUrlRequest,
    ApiCreateMediaUrlResponse
  >({
    endpoint,
    body: {
      content_type: contentType,
      file_name: file.name,
    },
  });

  const { upload_url, media_url } = prepData;
  if (!upload_url || !media_url) {
    throw new Error("Server did not return required upload_url or media_url");
  }

  await axios.put(upload_url, file, {
    headers: {
      "Content-Type": contentType,
    },
  });

  return media_url;
}

async function uploadLargeFile({
  contract,
  tokenId,
  file,
}: SingleFileUploadParams): Promise<string> {
  const baseEndpoint = `distribution_photos/${contract}/${tokenId}`;

  const completion = await multipartUploadCore({
    file,
    endpoints: {
      start: `${baseEndpoint}/multipart-upload`,
      part: `${baseEndpoint}/multipart-upload/part`,
      complete: `${baseEndpoint}/multipart-upload/completion`,
    },
  });

  return completion.media_url;
}

export class DistributionPhotosChangedError extends Error {}

export function getDistributionPhotos(contract: string, tokenId: string) {
  return fetchAllPages<DistributionPhoto>(
    apiUrl(`/api/distribution_photos/${contract}/${tokenId}`),
    { cache: "no-store" }
  );
}

export async function saveDistributionPhotos({
  contract,
  tokenId,
  photos,
  expectedLinks,
}: DistributionPhotoSaveParams): Promise<string[]> {
  if (!photos.length) throw new Error("Cannot save an empty photo list");
  // Keep uploads sequential and stop before starting the next file after a failure.
  const mediaUrls = await photos.reduce<Promise<string[]>>(
    async (pending, photo) => {
      const urls = await pending;
      if (typeof photo === "string") {
        urls.push(photo);
      } else {
        const upload =
          photo.size >= SIMPLE_UPLOAD_THRESHOLD
            ? uploadLargeFile
            : uploadSingleFile;
        urls.push(await upload({ contract, tokenId, file: photo }));
      }
      return urls;
    },
    Promise.resolve([])
  );

  const currentPhotos = await getDistributionPhotos(contract, tokenId);
  if (
    currentPhotos.length !== expectedLinks.length ||
    currentPhotos.some(({ link }, index) => link !== expectedLinks[index])
  ) {
    throw new DistributionPhotosChangedError();
  }

  const result = await commonApiPost<
    DistributionPhotoCompleteRequest,
    DistributionPhotoCompleteResponse
  >({
    endpoint: `distribution_photos/${contract}/${tokenId}/complete`,
    body: {
      photos: mediaUrls.map((url) => ({ media_url: url })),
    },
  });

  if (!result.success) throw new Error("Could not save distribution photos");
  return mediaUrls;
}
