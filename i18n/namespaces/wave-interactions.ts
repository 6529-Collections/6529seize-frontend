import { registerSourceMessages } from "@/i18n/messageRegistry";

export const WAVE_INTERACTIONS_MESSAGES = registerSourceMessages({
  "waves.interactions.vote.invalid": "Enter a valid vote.",
  "waves.interactions.vote.negativeForbidden":
    "Negative votes are not allowed in this wave.",
  "waves.interactions.identity.searchOthers":
    "Search for someone else to nominate.",
  "waves.interactions.identity.searchAnyone":
    "Search for the identity you want to nominate.",
  "waves.interactions.identity.automatic":
    "Your identity will be used automatically.",
  "waves.interactions.identity.required": "Select an identity to nominate.",
  "waves.interactions.composer.post": "Create a Post",
  "waves.interactions.composer.quote": "Create a Quote",
});
