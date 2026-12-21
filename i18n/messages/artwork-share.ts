import enUS from "@/i18n/catalogs/artwork-share/en-US.json";

// The catalog includes save outcomes. Only the save-to-device namespace registers them.
const {
  "saveToDevice.savedToGallery": savedToGallery,
  "saveToDevice.savedToDownloads": savedToDownloads,
  "saveToDevice.failed": failed,
  "saveToDevice.denied": denied,
  ...EN_US_ARTWORK_SHARE_MESSAGES
} = enUS;

export { EN_US_ARTWORK_SHARE_MESSAGES };

export const EN_US_SAVE_OUTCOMES = {
  "saveToDevice.savedToGallery": savedToGallery,
  "saveToDevice.savedToDownloads": savedToDownloads,
  "saveToDevice.failed": failed,
  "saveToDevice.denied": denied,
};
