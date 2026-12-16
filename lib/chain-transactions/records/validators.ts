import "@/i18n/namespaces/transactions";

import type { OpWords } from "./types";

/**
 * Validators and 6529 AI: an identity's validator seat, awards, the model
 * list, AI providers and their serving keys, the two Ethereum records
 * validators' software usually sends, and the network's own messages. Words in
 * i18n/messages/transactions.records.validators.en-US.json.
 */
export const VALIDATORS_RECORDS: Readonly<Record<string, OpWords>> = {
  VALIDATOR_SEAT_SET: { group: "validators" },
  AWARD_DELIVERY_SET: { group: "validators" },
  AWARD_CLAIM: { group: "validators" },
  MODEL_REGISTER: {
    group: "validators",
    refused: ["ALREADY_EXISTS", "NOT_FOUND", "TARGET_INACTIVE"],
  },
  MODEL_WITHDRAW: {
    group: "validators",
    refused: ["NOT_FOUND", "NOT_AUTHORIZED_FOR_OBJECT", "TARGET_INACTIVE"],
  },
  PROVIDER_REGISTER: { group: "validators", refused: ["ALREADY_EXISTS"] },
  PROVIDER_UPDATE: {
    group: "validators",
    refused: ["NOT_FOUND", "STALE_VERSION", "STATUS", "NO_CHANGE"],
  },
  SERVING_GRANT: { group: "validators", refused: ["SERVING_KEY", "LIMIT"] },
  // Any wallet may send these two; validators' software usually does.
  EXTERNAL_CHECKPOINT_SUBMIT: {
    group: "validators",
    usuallyValidators: true,
    fields: { via: { show: "hidden" }, anchor: { show: "hidden" } },
  },
  EXTERNAL_INPUT_SUBMIT: {
    group: "validators",
    usuallyValidators: true,
    fields: {
      number: { show: "hidden" },
      account: { show: "hidden" },
      key: { show: "hidden" },
    },
  },
  // Not on the Transactions page's list; a block can still hold them.
  MISBEHAVIOR_SUBMIT: { group: "validators", byValidators: true },
  VALIDATOR_ENROLL: { group: "validators", byValidators: true },
  VALIDATOR_CONFIGURE: { group: "validators", byValidators: true },
  VALIDATOR_EXIT: { group: "validators", byValidators: true },
  PROTOCOL_UPGRADE_SCHEDULE: { group: "validators", byValidators: true },
  PROTOCOL_UPGRADE_CANCEL: { group: "validators", byValidators: true },
  CHAMPION_CREATE: { group: "validators" },
  CHAMPION_UPDATE: { group: "validators" },
  STORE_ROOT_SET: { group: "validators" },
};
