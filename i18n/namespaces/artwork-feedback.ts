import { registerSourceMessages } from "@/i18n/messageRegistry";

export const ARTWORK_FEEDBACK_MESSAGES = registerSourceMessages({
  "artworkFeedback.tokens.format": "Invalid range format. Use: 1-5",
  "artworkFeedback.tokens.numbers": "Invalid range. Use numbers only: 1-5",
  "artworkFeedback.tokens.nonNegativeRange":
    "Invalid range. Token IDs must be non-negative.",
  "artworkFeedback.tokens.order": "Invalid range. Start must be less than end.",
  "artworkFeedback.tokens.single":
    "Invalid range. Use a single token ID instead of a range.",
  "artworkFeedback.tokens.ids": "Invalid token ID. Use: 1,2,5-10",
  "artworkFeedback.tokens.nonNegativeId":
    "Invalid token ID. Must be non-negative.",
  "artworkFeedback.media.ipfsRoot":
    "IPFS embeds must reference the root CID without subpaths.",
  "artworkFeedback.media.arweaveRoot":
    "Arweave embeds must reference the transaction ID without subpaths.",
  "artworkFeedback.media.ipfsId": "Enter a valid IPFS CID (CIDv0 or CIDv1).",
  "artworkFeedback.media.arweaveId": "Enter a valid Arweave transaction ID.",
  "artworkFeedback.media.invalid": "Enter a valid hash or CID.",
  "artworkFeedback.media.space": "Hashes cannot contain whitespace.",
  "artworkFeedback.media.origin":
    "Only relative paths under the gateway origin are allowed.",
  "artworkFeedback.media.query":
    "Remove query strings or fragments from the hash.",
  "artworkFeedback.media.path": "Remove path traversal segments from the hash.",
  "artworkFeedback.media.file":
    "Unable to read the selected file. Please try again.",
  "artworkFeedback.media.aborted":
    "File reading was cancelled. Select the artwork again.",
  "artworkFeedback.media.html":
    "Interactive media must respond with an HTML document.",
  "artworkFeedback.media.unavailable":
    "Unable to verify media URL. Try again later.",
  "artworkFeedback.contract": "Invalid contract address",
  "artworkFeedback.uploading": "Uploading...",
  "artworkFeedback.processing": "Processing...",
  "artworkFeedback.success": "✓ Submission Complete",
  "artworkFeedback.continue": "Continue",
  "artworkFeedback.waveSize": "Use a file smaller than 10 MB.",
  "artworkFeedback.waveType": "This file type is not supported.",
});
