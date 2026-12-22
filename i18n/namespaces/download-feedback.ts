import { registerSourceMessages } from "@/i18n/messageRegistry";

export const DOWNLOAD_FEEDBACK_MESSAGES = registerSourceMessages({
  "downloadFeedback.forbidden": "You are not authorized to download this file.",
  "downloadFeedback.unavailable": "This download is not available right now.",
  "downloadFeedback.limit":
    "Too many download attempts. Please wait a moment and try again.",
  "downloadFeedback.failed": "The download service is temporarily unavailable.",
  "downloadFeedback.status":
    "The download request failed with status {status}.",
  "downloadFeedback.timeout": "Download timed out",
  "downloadFeedback.unknown": "An unknown error occurred.",
});
