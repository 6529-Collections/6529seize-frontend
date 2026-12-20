import featureLabels from "@/i18n/messages/profileSetupLabels.en-US.json";
import { registerSourceMessages } from "@/i18n/messageRegistry";

export const PROFILE_SETUP_MESSAGES = registerSourceMessages({
  ...featureLabels,
  "profileSetup.primaryWallet": "Primary wallet",
  "profileSetup.selectWallet": "Select wallet",
  "profileSetup.walletOption": "{wallet} - {tdh} TDH",
});
