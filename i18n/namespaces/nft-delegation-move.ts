import { registerSourceMessages } from "@/i18n/messageRegistry";
import nftDelegationMoveMessages from "@/i18n/messages/nftDelegationMove.en-US.json";

/**
 * en-US copy that says 6529 moved off NFTDelegation, shown after the identity
 * move's switch-on: the NFTDelegation notice, Safe Collecting's header line
 * and the TAP guide's technical note. Kept out of the root dictionary so it
 * loads only with the delegation and consolidation pages. Import this module
 * from every module that uses these keys in a browser; see
 * `i18n/messages/en-US.complete.ts`.
 */
export const NFT_DELEGATION_MOVE_MESSAGES = registerSourceMessages(
  nftDelegationMoveMessages
);
