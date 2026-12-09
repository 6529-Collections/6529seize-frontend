import { Capacitor, registerPlugin } from "@capacitor/core";

/**
 * The phone app's own plugin that saves a file to the device: images and
 * videos to the gallery, other files to Downloads. Android app versions from
 * the release that added it have it; older versions and iOS do not, and keep
 * handing files to the share panel.
 */
const MEDIA_SAVE_PLUGIN_NAME = "MediaSave";
const ARTWORK_PHOTOS_PLUGIN_NAME = "ArtworkPhotos";

type ArtworkPhotosPlugin = {
  saveImage(options: { readonly path: string }): Promise<void>;
};

let artworkPhotosPlugin: ArtworkPhotosPlugin | undefined;

export function canSaveArtworkToPhotos(): boolean {
  return (
    Capacitor.isNativePlatform() &&
    Capacitor.isPluginAvailable(ARTWORK_PHOTOS_PLUGIN_NAME)
  );
}

export function saveCachedArtworkToPhotos(uri: string): Promise<void> {
  artworkPhotosPlugin ??= registerPlugin<ArtworkPhotosPlugin>(
    ARTWORK_PHOTOS_PLUGIN_NAME
  );
  return artworkPhotosPlugin.saveImage({ path: uri });
}

/** Where the saved file landed. */
export type MediaSaveCollection = "images" | "videos" | "downloads";

export type MediaSaveResult = {
  readonly uri: string;
  readonly collection: MediaSaveCollection;
};

type MediaSavePlugin = {
  saveToDevice(options: {
    /** The `file:` URI of a file in the Filesystem plugin's Cache directory. */
    readonly path: string;
    readonly fileName: string;
    readonly mimeType?: string | undefined;
  }): Promise<MediaSaveResult>;
};

/** Error code the plugin uses when storage access was refused. */
const DENIED_ERROR_CODE = "DENIED";

let mediaSavePlugin: MediaSavePlugin | null = null;

// Registered on first use, so importing this module needs no bridge.
function getMediaSavePlugin(): MediaSavePlugin {
  mediaSavePlugin ??= registerPlugin<MediaSavePlugin>(MEDIA_SAVE_PLUGIN_NAME);
  return mediaSavePlugin;
}

/** Whether this phone app can save files to the device itself. */
export function canSaveToDeviceInNativeApp(): boolean {
  return (
    Capacitor.isNativePlatform() &&
    Capacitor.isPluginAvailable(MEDIA_SAVE_PLUGIN_NAME)
  );
}

/** Copies a file the app wrote to its cache into the device's storage. */
export function saveCachedFileToDevice(options: {
  readonly uri: string;
  readonly fileName: string;
  readonly mimeType?: string | undefined;
}): Promise<MediaSaveResult> {
  return getMediaSavePlugin().saveToDevice({
    path: options.uri,
    fileName: options.fileName,
    mimeType: options.mimeType,
  });
}

/** Whether a save failed because the user refused storage access. */
export function isSaveToDeviceDenied(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === DENIED_ERROR_CODE
  );
}
