import { registerSourceMessages } from "@/i18n/messageRegistry";

export const CONTROLS_FEEDBACK_MESSAGES = registerSourceMessages({
  "controlsFeedback.wallet.disconnected":
    "Wallet not connected. Please connect your wallet and try again.",
  "controlsFeedback.wallet.noAddress":
    "No wallet address detected. Please reconnect your wallet.",
  "controlsFeedback.wallet.connection":
    "Connection issue with your wallet. Please check your connection and try again.",
  "controlsFeedback.wallet.network":
    "Network issue detected. Please check your wallet network settings.",
  "controlsFeedback.wallet.timeout":
    "Request timed out. Please try again with a stable connection.",
  "controlsFeedback.wallet.unsupported":
    "This operation is not supported by your current wallet app.",
  "controlsFeedback.wallet.failed":
    "Signing failed. Please try again or switch to a different wallet app if the issue persists.",
  "controlsFeedback.group.busy": "Another group action is already running.",
  "controlsFeedback.group.cancelled": "Authentication was cancelled.",
  "controlsFeedback.group.name": "Please name your group.",
  "controlsFeedback.group.configuration": "Group configuration is invalid.",
  "controlsFeedback.group.testing": "Another group test is already running.",
  "controlsFeedback.profile.addresses": "All Addresses",
  "controlsFeedback.subscription.success": "Top Up Successful!",
  "controlsFeedback.subscription.transactionError": "Error - {message}",
  "controlsFeedback.attachment.uploading": "Uploading...",
  "controlsFeedback.attachment.verifying": "Scanning...",
  "controlsFeedback.attachment.processing": "Finalizing...",
  "controlsFeedback.attachment.failed": "Attachment failed validation.",
  "controlsFeedback.wave.pinError":
    "Couldn't update the pinned drop. Please try again.",
  "controlsFeedback.wave.pinProfile":
    "Sign in as your own profile to pin drops.",
  "controlsFeedback.wave.curation": "Failed to update curation order.",
  "controlsFeedback.wave.picture": "Failed to update wave picture",
  "controlsFeedback.wave.link": "Failed to toggle link preview",
  "controlsFeedback.collection.updated": "Collection updated",
  "controlsFeedback.collection.script": "Script at index {index} Updated",
  "controlsFeedback.rating.nic.connect": "Please connect to NIC rate {profile}",
  "controlsFeedback.rating.nic.create":
    "Please make profile to NIC rate {profile}",
  "controlsFeedback.rating.nic.allowance":
    "You are acting as proxy and don't have allowance to NIC rate {profile}",
  "controlsFeedback.rating.nic.grantor":
    "You are acting as proxy and can't NIC rate proxy grantor profile",
  "controlsFeedback.rating.nic.self": "You can't NIC rate your own profile",
  "controlsFeedback.rating.rep.connect":
    "Please connect to give Rep for {profile}",
  "controlsFeedback.rating.rep.create":
    "Please make profile to give Rep for {profile}",
  "controlsFeedback.rating.rep.allowance":
    "You are acting as proxy and don't have allowance to give Rep for {profile}",
  "controlsFeedback.rating.rep.grantor":
    "You are acting as proxy and can't give Rep for proxy grantor profile",
  "controlsFeedback.rating.rep.self": "You can't give Rep for your own profile",
  "controlsFeedback.rating.drop.connect":
    "Please connect to give Drop Rep for {profile}",
  "controlsFeedback.rating.drop.create":
    "Please make profile to give Drop Rep for {profile}",
  "controlsFeedback.rating.drop.allowance":
    "You are acting as proxy and don't have allowance to give Drop Rep for {profile}",
  "controlsFeedback.rating.drop.grantor":
    "You are acting as proxy and can't give Drop Rep for proxy grantor profile",
  "controlsFeedback.rating.drop.self":
    "You can't give Drop Rep for your own profile",
  "controlsFeedback.rating.wave.connect":
    "Please connect to give Wave REP for {profile}",
  "controlsFeedback.rating.wave.create":
    "Please make profile to give Wave REP for {profile}",
  "controlsFeedback.rating.wave.allowance":
    "You are acting as proxy and don't have allowance to give Wave REP for {profile}",
  "controlsFeedback.rating.wave.grantor":
    "You are acting as proxy and can't give Wave REP for proxy grantor profile",
  "controlsFeedback.rating.wave.self":
    "You can't give Wave REP for your own profile",
});
