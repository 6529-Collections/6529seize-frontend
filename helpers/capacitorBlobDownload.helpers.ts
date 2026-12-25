import { requestAppToast } from "@/components/utils/toast/appToastRequest";
import { getBrowserLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { Capacitor, registerPlugin } from "@capacitor/core";
import type { FileInfo } from "@capacitor/filesystem";
import { Directory, Encoding, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import {
  saveCachedFileToDevice,
  type MediaSaveResult,
} from "@/helpers/native-media-save.helpers";

/**
 * Files handed to the native share sheet, or saved to the device, live only
 * in this folder of the app cache while that happens, so they can be found
 * and removed again without touching anything else the app keeps in its
 * cache. The app's MediaSave plugin copies files only from this folder, so
 * keep its name in step with the plugin's SHARE_FOLDER.
 */
const SHARE_CACHE_FOLDER = "share-temp";
/** Anything older than this was left behind by an interrupted share. */
const SHARE_CACHE_MAX_AGE_MS = 15 * 60 * 1000;
const TIMESTAMP_PREFIX = /^(\d{13})-/;
/**
 * On Android the share promise settles from the chooser's activity result,
 * which can arrive before the receiving app has read the file. Keep the file
 * this long there; the stale sweep covers an app killed in the meantime.
 */
const ANDROID_SHARED_FILE_RETENTION_MS = 2 * 60 * 1000;
/** Values below this cannot be epoch milliseconds, so they are seconds. */
const MIN_EPOCH_MS = 1e12;

let lastPathTimestamp = 0;
const activeFileShares = new Set<string>();

const MEDIA_SHARE_PLUGIN = "MediaShare";
type MediaSharePlugin = {
  shareFile(options: {
    readonly path: string;
    readonly title: string;
    readonly saveTitle: string;
    readonly accessDeniedMessage: string;
    readonly saveFailedMessage: string;
    readonly dismissTitle: string;
  }): Promise<{ readonly savedToPhotos: boolean }>;
};
let mediaShare: MediaSharePlugin | undefined;

async function blobToBase64(blob: Blob): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Unexpected file read result"));
      }
    };
    reader.onerror = () => {
      reject(reader.error ?? new Error("File read failed"));
    };
    reader.readAsDataURL(blob);
  });
  const commaIndex = dataUrl.indexOf(",");
  return commaIndex === -1 ? dataUrl : dataUrl.slice(commaIndex + 1);
}

function safeCacheFileName(fileName: string): string {
  const safe = fileName
    .replaceAll(/[/\\?%*:|"<>]/g, "_")
    .replaceAll(/\s+/g, "_")
    .slice(0, 180);
  return safe || "download";
}

function cachePathForSharedFile(fileName: string): string {
  // Strictly increasing, so two shares of the same name never share a path.
  const timestamp = Math.max(Date.now(), lastPathTimestamp + 1);
  lastPathTimestamp = timestamp;
  return `${SHARE_CACHE_FOLDER}/${timestamp}-${safeCacheFileName(fileName)}`;
}

async function deleteCacheFileQuietly(path: string): Promise<void> {
  try {
    await Filesystem.deleteFile({ directory: Directory.Cache, path });
  } catch {
    // Already gone, or the platform refused; nothing else to do.
  }
}

/** Removes a shared file once the receiving app can no longer need it. */
async function releaseSharedFile(path: string): Promise<void> {
  if (Capacitor.getPlatform() === "android") {
    setTimeout(() => {
      void deleteCacheFileQuietly(path);
    }, ANDROID_SHARED_FILE_RETENTION_MS);
    return;
  }
  // iOS resolves only after the share sheet has finished with the file.
  await deleteCacheFileQuietly(path);
}

function sharedFileAgeMs(file: FileInfo, now: number): number | null {
  if (typeof file.mtime === "number" && Number.isFinite(file.mtime)) {
    const mtimeMs = file.mtime < MIN_EPOCH_MS ? file.mtime * 1000 : file.mtime;
    return now - mtimeMs;
  }
  const prefix = TIMESTAMP_PREFIX.exec(file.name)?.[1];
  return prefix ? now - Number(prefix) : null;
}

/** Removes files an interrupted share left in the share folder. */
export async function removeStaleSharedFiles(): Promise<void> {
  let files: FileInfo[];
  try {
    ({ files } = await Filesystem.readdir({
      directory: Directory.Cache,
      path: SHARE_CACHE_FOLDER,
    }));
  } catch {
    // The folder does not exist yet, or listing is unavailable.
    return;
  }
  const now = Date.now();
  await Promise.all(
    files
      .filter((file) => {
        if (
          file.type !== "file" ||
          !file.name ||
          activeFileShares.has(`${SHARE_CACHE_FOLDER}/${file.name}`)
        ) {
          return false;
        }
        const age = sharedFileAgeMs(file, now);
        return age !== null && age > SHARE_CACHE_MAX_AGE_MS;
      })
      .map((file) =>
        deleteCacheFileQuietly(`${SHARE_CACHE_FOLDER}/${file.name}`)
      )
  );
}

async function prepareShareCacheFolder(): Promise<void> {
  try {
    await Filesystem.mkdir({
      directory: Directory.Cache,
      path: SHARE_CACHE_FOLDER,
      recursive: true,
    });
  } catch {
    // Usually "already exists". Writes below also create missing parents.
  }
  await removeStaleSharedFiles();
}

async function shareCachedMedia(
  path: string,
  uri: string,
  fileName: string,
  dialogTitle: string
): Promise<void> {
  if (
    Capacitor.getPlatform() !== "ios" ||
    !Capacitor.isPluginAvailable(MEDIA_SHARE_PLUGIN)
  ) {
    await Share.share({ title: fileName, url: uri, dialogTitle });
    return;
  }

  mediaShare ??= registerPlugin<MediaSharePlugin>(MEDIA_SHARE_PLUGIN);
  const locale = getBrowserLocale();
  activeFileShares.add(path);
  try {
    const { savedToPhotos } = await mediaShare.shareFile({
      path: uri,
      title: fileName,
      saveTitle: t(locale, "media.saveToPhotos"),
      accessDeniedMessage: t(locale, "media.photosAccessDenied"),
      saveFailedMessage: t(locale, "media.photosSaveFailed"),
      dismissTitle: t(locale, "media.photosDismiss"),
    });
    if (savedToPhotos) {
      requestAppToast({
        type: "success",
        title: t(locale, "media.savedToPhotos"),
      });
    }
  } finally {
    activeFileShares.delete(path);
  }
}

export async function shareFetchedBlobInNativeApp(
  blob: Blob,
  fileName: string,
  options?: { readonly dialogTitle?: string | undefined }
): Promise<void> {
  const base64 = await blobToBase64(blob);
  await prepareShareCacheFolder();
  const path = cachePathForSharedFile(fileName);
  try {
    await Filesystem.writeFile({
      path,
      data: base64,
      directory: Directory.Cache,
      recursive: true,
    });
    const { uri } = await Filesystem.getUri({
      directory: Directory.Cache,
      path,
    });
    await shareCachedMedia(
      path,
      uri,
      fileName,
      options?.dialogTitle ?? "Save file"
    );
  } finally {
    await releaseSharedFile(path);
  }
}

/**
 * Writes text to a temporary file, opens the share sheet for it and removes
 * the file afterwards, whether the share completed, was cancelled or failed.
 */
export async function shareTextFileInNativeApp(
  content: string,
  fileName: string,
  options: Readonly<{ title: string; text: string; dialogTitle: string }>
): Promise<void> {
  await prepareShareCacheFolder();
  const path = cachePathForSharedFile(fileName);
  try {
    const { uri } = await Filesystem.writeFile({
      path,
      data: content,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
      recursive: true,
    });
    await Share.share({
      title: options.title,
      text: options.text,
      url: uri,
      dialogTitle: options.dialogTitle,
    });
  } finally {
    await releaseSharedFile(path);
  }
}

/** Streams `url` to `path` in the app cache and returns its file URI. */
async function downloadToCache(url: string, path: string): Promise<string> {
  // Shipped shells include Filesystem but not the replacement FileTransfer
  // plugin. Keep disk streaming compatible without requiring an app update.
  // eslint-disable-next-line @typescript-eslint/no-deprecated
  await Filesystem.downloadFile({
    url,
    path,
    directory: Directory.Cache,
    recursive: true,
    connectTimeout: 120_000,
    readTimeout: 120_000,
  });
  const { uri } = await Filesystem.getUri({
    directory: Directory.Cache,
    path,
  });
  return uri;
}

/** Keep original media bytes in native file storage, outside the WebView heap. */
export async function downloadAndShareInNativeApp(
  url: string,
  fileName: string,
  dialogTitle: string
): Promise<void> {
  await prepareShareCacheFolder();
  const path = cachePathForSharedFile(fileName);
  try {
    const uri = await downloadToCache(url, path);
    await shareCachedMedia(path, uri, fileName, dialogTitle);
  } finally {
    // Cancellation and failures must not leave large originals accumulating
    // in the app's cache.
    await releaseSharedFile(path);
  }
}

/**
 * Saves a fetched file to the device through the app's MediaSave plugin
 * (see canSaveToDeviceInNativeApp). The plugin has finished copying when it
 * resolves, so the temporary cache file is removed straight away.
 */
export async function saveFetchedBlobToDeviceInNativeApp(
  blob: Blob,
  fileName: string
): Promise<MediaSaveResult> {
  const base64 = await blobToBase64(blob);
  await prepareShareCacheFolder();
  const path = cachePathForSharedFile(fileName);
  try {
    const { uri } = await Filesystem.writeFile({
      path,
      data: base64,
      directory: Directory.Cache,
      recursive: true,
    });
    return await saveCachedFileToDevice({
      uri,
      fileName,
      mimeType: blob.type || undefined,
    });
  } finally {
    await deleteCacheFileQuietly(path);
  }
}

/**
 * Downloads `url` straight to the app cache, outside the WebView heap, and
 * saves it to the device. Without a type, or with an opaque one, the plugin
 * goes by the file name's extension.
 */
export async function downloadAndSaveToDeviceInNativeApp(
  url: string,
  fileName: string,
  mimeType?: string
): Promise<MediaSaveResult> {
  await prepareShareCacheFolder();
  const path = cachePathForSharedFile(fileName);
  try {
    const uri = await downloadToCache(url, path);
    return await saveCachedFileToDevice({ uri, fileName, mimeType });
  } finally {
    await deleteCacheFileQuietly(path);
  }
}
