import { registerSourceMessages } from "@/i18n/messageRegistry";
import profileCmsStudioMessages from "@/i18n/messages/profileCmsStudio.en-US.json";
import profileCmsArtDisplayMessages from "@/i18n/messages/profileCmsArtDisplay.en-US.json";

export const PROFILE_CMS_STUDIO_MESSAGES = registerSourceMessages({
  ...profileCmsStudioMessages,
  ...profileCmsArtDisplayMessages,
});
