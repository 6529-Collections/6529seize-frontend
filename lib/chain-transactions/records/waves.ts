import "@/i18n/namespaces/transactions";

import type { OpWords } from "./types";

/**
 * Waves, decisions and groups: waves and their rules, moderation, pauses,
 * decisions, submissions, votes, polls, settlements, groups and roles.
 * Words in i18n/messages/transactions.records.waves.en-US.json.
 */
export const WAVES_RECORDS: Readonly<Record<string, OpWords>> = {
  WAVE_CREATE: { group: "waves" },
  WAVE_POLICY_REPLACE: { group: "waves" },
  WAVE_CLOSE: { group: "waves" },
  MODERATION_DECIDE: { group: "waves" },
  WAVE_PAUSE_SET: { group: "waves" },
  WAVE_PAUSE_REMOVE: { group: "waves" },
  DECISION_OPEN: { group: "waves" },
  DECISION_CREATE: { group: "waves" },
  DECISION_ARCHIVE: { group: "waves" },
  SUBMISSION_CREATE: { group: "waves" },
  SUBMISSION_WITHDRAW: { group: "waves" },
  VOTE_SET: { group: "waves", fields: { amount: { show: "signed" } } },
  VOTE_RELEASE: { group: "waves" },
  POLL_CREATE: { group: "waves" },
  POLL_BALLOT_SET: { group: "waves" },
  SETTLEMENT_REQUEST: {
    group: "waves",
    refused: ["RESULT_NOT_DUE", "DECISION_NOT_OPEN"],
  },
  GROUP_CREATE: { group: "waves" },
  GROUP_REPLACE: { group: "waves" },
  ROLE_GRANT: { group: "waves" },
  ROLE_REVOKE: { group: "waves" },
};
