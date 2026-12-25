import { registerSourceMessages } from "@/i18n/messageRegistry";

export const ENS_ADDRESS_INPUT_MESSAGES = registerSourceMessages({
  "ensAddressInput.addressUsed": "Address used: {address}",
  "ensAddressInput.noAddressUsed":
    "No address is used yet. Enter a full 0x wallet address or an ENS name that resolves.",
  "ensAddressInput.resolvesTo": "Resolves to {address}",
});
