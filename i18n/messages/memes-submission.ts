import { objectMessages } from "@/i18n/messages/message-groups";

export const MEMES_SUBMISSION_MESSAGES = objectMessages("memes.submission", {
  "draft.discardMessage":
    "Your unfinished Meme Card submission will be deleted from this device.",
  "draft.storageFailed":
    "This device couldn’t save your draft. Keep this window open to continue editing.",
  "draft.removeFailed":
    "This device couldn’t remove the saved draft. Reopening the form will retry the cleanup.",
  "draft.readFailed":
    "This device couldn’t load your saved draft. Try again to continue without replacing it.",
  "agreement.changed":
    "The submission destination or terms changed. Review and agree again to continue. Your artwork draft has been kept.",
  "agreement.reviewRequired":
    "Review and agree to the current submission terms before submitting. Your artwork draft has been kept.",
  "signing.notice": "Wallet signature · No gas fee",
  "signing.explain": "What to expect",
  "signing.title": "What will my wallet show?",
  "signing.review":
    "Look for “Submit a Meme Card to The Memes” and check your artwork title and submission terms.",
  "signing.metamask": "MetaMask",
  "signing.metamaskDescription": "Shows the message as labeled fields.",
  "signing.rabby": "Rabby",
  "signing.rabbyDescription":
    "May show the message as raw data with “Unknown Signature Type”. Review the message details before signing.",
  "signing.mismatch": "Cancel if the details do not match your submission.",
  "signing.cancelled": "Signing was cancelled. Nothing was submitted.",
  "signing.failed":
    "We couldn’t sign your submission. Nothing was submitted and no fee was charged. Try again.",
  "traits.useNo": "Leave blank to use No",
  "traits.checking": "Checking traits…",
  "traits.checkFailed": "Couldn’t check artwork traits. Try again.",
  "traits.required": "This field is required.",
  "traits.duplicate": "Use a single value for this field.",
  "traits.invalidChoice": "Select one of the available choices.",
  "traits.invalidPoints": "Enter a nonzero number from {min} to {max}.",
  "traits.invalidBoolean": "Choose Yes or No.",
  "media.add": "Add",
  "media.addLimit": "Add (Max {max})",
  "media.addSection": "Add {section}",
  "media.previewTitle": "Preview *",
  "media.promoVideoTitle": "Promo Video",
  "media.supportingTitle": "Supporting Media",
  "media.preview": "Media preview",
  "media.remove": "Remove media",
  "media.previewItem": "{section} item {number} preview",
  "media.removeItem": "Remove {section} item {number}",
  "media.missingUpload": "Select artwork or choose Interactive HTML.",
  "media.missingInteractive": "Enter a valid hash or choose Upload File.",
  "media.uploadFailed": "Upload failed",
  "media.uploadFailedRetry": "{name} didn’t upload. Remove it and try again.",
  "media.uploadFailedWithReason": "{name} didn’t upload. {reason}",
  "media.gifPreview.guide":
    "GIFs get an animated preview in Waves and the leaderboard when each frame has at most {pixels} pixels (for example {exampleWidth} × {exampleHeight}), at most {frames} frames, and at most {totalPixels} pixels across all frames.",
  "media.gifPreview.framePixels":
    "This GIF is {width} × {height} ({pixels} pixels per frame). Animated previews need at most {limit} pixels per frame, so in Waves and the leaderboard it will show as a still image until someone opens it in HD. You can still submit it, or reduce its dimensions to keep the preview animated.",
  "media.gifPreview.frames":
    "This GIF has {frames} frames. Animated previews need at most {limit} frames, so in Waves and the leaderboard it will show as a still image until someone opens it in HD. You can still submit it, or reduce the number of frames to keep the preview animated.",
  "media.gifPreview.totalPixels":
    "This GIF has {frames} frames of {width} × {height}, {pixels} pixels in total. Animated previews need at most {limit} pixels across all frames, so in Waves and the leaderboard it will show as a still image until someone opens it in HD. You can still submit it, or reduce its dimensions or frames to keep the preview animated.",
  "identity.connectPrompt":
    "Connect a wallet to confirm the profile submitting this artwork.",
  "identity.unknownProfile": "Unknown profile",
  "identity.submittingAs": "Submitting as",
  "identity.wallet": "Wallet",
  "identity.walletConnected": "Wallet connected",
  "identity.walletNotConnected": "Connect a wallet to submit",
  "identity.eligible": "Eligible to submit",
  "identity.loadingProfile": "Loading the connected profile…",
  "identity.needsProfile":
    "This wallet does not have a profile that can submit artwork.",
  "identity.needsAuth": "Verify this profile before checking eligibility.",
  "identity.verifyingProfile": "Verifying the connected profile…",
  "identity.checking": "Checking this profile's eligibility…",
  "identity.checkError":
    "We couldn't verify this profile's eligibility. Try again before submitting.",
  "identity.ineligible":
    "This profile is not eligible to submit to this collection.",
  "identity.limitReached":
    "This profile has reached its submission limit for this collection.",
  "identity.notStarted": "Submissions are not open yet.",
  "identity.ended": "Submissions are closed.",
  "identity.changedBeforeSubmit":
    "The active wallet changed. Check that you're using the right identity, then try again.",
  "identity.connectErrorTitle": "Couldn't open wallet connection.",
  "identity.connectErrorDescription": "Please try again.",
  "action.connectWallet": "Connect Wallet",
  "action.submitArtwork": "Submit Artwork",
  "action.submitNewVersion": "Submit New Version",
  "action.back": "Back",
  "action.backToEdit": "Back to Edit",
  "action.preview": "Preview",
  "action.connecting": "Connecting…",
  "action.loadingProfile": "Loading Profile…",
  "action.verifyProfile": "Verify Profile",
  "action.verifyingProfile": "Verifying Profile…",
  "action.checkingEligibility": "Checking Eligibility…",
  "action.retryEligibility": "Retry Eligibility Check",
  "action.switchWallet": "Switch Wallet",
  "action.submissionsNotOpen": "Submissions Not Open",
  "action.submissionsClosed": "Submissions Closed",
  "action.uploading": "Uploading {progress}%",
  "action.signing": "Check Wallet to Sign…",
  "action.submitting": "Submitting…",
  "action.submitted": "Submitted",
  "shell.submitTitle": "Submit Work to The Memes",
  "shell.resubmitTitle": "Resubmit Work to The Memes",
  "shell.resubmissionDescription":
    "Resubmitting creates a new submission with this data, then asks you to confirm deleting the original.",
  "preview.title": "Submission Preview",
  "preview.description":
    "Read-only preview of how your submission may appear in different views.",
  "additionalInfo.description":
    "Complete the following details for distribution and storytelling purposes.",
  "additionalInfo.uploadsInProgress":
    "Wait for media uploads to finish before you preview or submit.",
  "documentation.notLinked":
    "Your notes aren't linked to this entry. Find them under My artwork documentation.",
} as const);
