/**
 * Body rules of the operations on waves and decisions: votes, poll
 * answers, entries, settling a decision's due result, a moved wave's
 * settings, disqualifying an entry and making a wave.
 */

import { networkSettleLane as settleLane } from "./rules";
import {
  address,
  cid,
  fail,
  int64,
  isZeroWord,
  list,
  struct,
  uint,
  word,
  type BodyResult,
  type Json,
  type NetworkGroupRef,
  type NetworkHeader,
  type NetworkWavePolicy,
} from "./checkValues";

export function voteSet(body: Json): BodyResult {
  const decision = word(body["decisionId"]);
  const entry = word(body["entryId"]);
  const amount = int64(body["amount"]);
  uint(body["priorVoteVersion"], 64);
  const scope = uint(body["budgetScope"], 8);
  if (
    uint(body["expectedConfigVersion"], 32) < 1n ||
    (scope !== 1n && scope !== 2n)
  ) {
    return fail();
  }
  return {
    title: "VoteSet",
    summary: { amount: amount.toString(), entry, decision },
  };
}

const MAX_POLL_OPTIONS = 32;

export function pollBallotSet(body: Json): BodyResult {
  const poll = word(body["pollId"]);
  const selection = uint(body["selection"], 32);
  uint(body["priorVersion"], 32);
  const wallet = address(body["wallet"]);
  if (selection === 0n) return fail();
  const options: number[] = [];
  for (let option = 0; option < MAX_POLL_OPTIONS; option += 1) {
    if ((selection >> BigInt(option)) & 1n) options.push(option + 1);
  }
  return {
    title: "PollBallotSet",
    summary: { poll, options: options.join(", "), wallet },
  };
}

export function submissionCreate(body: Json): BodyResult {
  const decision = word(body["decisionId"]);
  const manifest = word(body["manifestHash"]);
  cid(body["contentCid"]);
  if (uint(body["expectedConfigVersion"], 32) < 1n || isZeroWord(manifest)) {
    return fail();
  }
  return { title: "SubmissionCreate", summary: { decision } };
}

export function submissionWithdraw(body: Json): BodyResult {
  const entry = word(body["entryId"]);
  if (uint(body["expectedVersion"], 32) < 1n) return fail();
  return { title: "SubmissionWithdraw", summary: { entry } };
}

/**
 * SUBMISSION_EDIT (0x060C, rule version 17): the entry's author replaces
 * its content. Fields 1 and 2 are SUBMISSION_WITHDRAW's, 3 and 4
 * SUBMISSION_CREATE's, and the same rules hold: the entry is named, the
 * version is 1 or more, the manifest is a non-zero commitment and the
 * content is a CID. The chain checks the author, the entry's status and the
 * 15 minutes at its handler, with the fee charged, which is why the
 * website caps the header's expiresAt at the window's end.
 */
export function submissionEdit(body: Json): BodyResult {
  const entry = word(body["entryId"]);
  const manifest = word(body["manifestHash"]);
  cid(body["contentCid"]);
  if (
    isZeroWord(entry) ||
    uint(body["expectedVersion"], 32) < 1n ||
    isZeroWord(manifest)
  ) {
    return fail();
  }
  return { title: "SubmissionEdit", summary: { entry } };
}

/**
 * SETTLEMENT_REQUEST (0x0609): counts at most `maxEntries` entries of a
 * decision's due result `occurrence` (counted from 0). The decision is not
 * zero and at least one entry is counted (the chain's step 6), and the
 * request signs on the decision's settle lane, so two settles of one
 * decision never take each other's nonce and none takes the money lane or
 * a safety lane.
 */
export function settlementRequest(
  body: Json,
  header: NetworkHeader
): BodyResult {
  const decision = word(body["decisionId"]);
  const occurrence = uint(body["occurrence"], 32);
  const entries = uint(body["maxEntries"], 16);
  if (
    isZeroWord(decision) ||
    entries < 1n ||
    header.nonceLane !== BigInt(settleLane(decision))
  ) {
    return fail();
  }
  // `result` numbers the decision's results from 1 for the sentence; the
  // signed `occurrence` (from 0) is listed with every signed field.
  return {
    title: entries === 1n ? "SettlementRequest.one" : "SettlementRequest",
    summary: {
      decision,
      result: (occurrence + 1n).toString(),
      entries: entries.toString(),
    },
  };
}

function groupRef(value: unknown): NetworkGroupRef {
  const ref = struct(value, ["groupId", "version"]);
  return {
    groupId: word(ref["groupId"]),
    version: Number(uint(ref["version"], 32)),
  };
}

const isZeroGroupRef = (ref: NetworkGroupRef): boolean =>
  isZeroWord(ref.groupId) && ref.version === 0;

/** DecisionConfig's fields (rule version 7's 25), each zero when absent. */
const DECISION_CONFIG_FIELDS = [
  "kind",
  "creditSource",
  "creditParam",
  "creditor",
  "creditScope",
  "creditMode",
  "minVote",
  "maxVote",
  "perEntryCap",
  "participationStart",
  "participationEnd",
  "votingStart",
  "votingEnd",
  "firstResult",
  "gaps",
  "rolling",
  "scheduleEnd",
  "timeLock",
  "winnersPerResult",
  "maxEntriesPerAuthor",
  "outcomeTemplateHash",
  "ballots",
  "threshold",
  "holdMs",
  "maxWinners",
] as const;

const WORD_FIELDS: ReadonlySet<string> = new Set([
  "creditParam",
  "creditor",
  "outcomeTemplateHash",
]);
const SIGNED_FIELDS: ReadonlySet<string> = new Set([
  "minVote",
  "maxVote",
  "threshold",
]);

/** A DecisionConfig that is absent: every field zero, no gaps, not rolling. */
function isAbsentDecision(value: unknown): boolean {
  const config = struct(value, DECISION_CONFIG_FIELDS);
  return DECISION_CONFIG_FIELDS.every((name) => {
    const field = config[name];
    if (name === "gaps") return list(field).length === 0;
    if (name === "rolling") return field === false;
    if (WORD_FIELDS.has(name)) return isZeroWord(word(field));
    if (SIGNED_FIELDS.has(name)) return int64(field) === 0n;
    return uint(field, 64) === 0n;
  });
}

/** The CIDs the website writes wave documents under: CIDv1, raw, sha2-256. */
const RAW_SHA256_CID = /^0x01551220[0-9a-f]{64}$/;

/**
 * WAVE_POLICY_REPLACE (0x0502) as the website writes it for a moved wave's
 * settings (`settingsOps.ts`): the wave's own scope, so every field of a
 * decision's scope is zero or absent, the controller stays, and a new wave
 * document under a raw sha2-256 CID. The wave's three groups are signed as
 * they are; the browser page checks, from 6529 Network data, that they and
 * the wave's version are the wave's own and shows what the new document
 * changes before it offers to sign. 6529 Desktop, which reads no chain
 * state, applies the rest.
 */
export function wavePolicyReplace(body: Json): BodyResult {
  const waveId = word(body["waveId"]);
  const expectedVersion = uint(body["expectedVersion"], 32);
  const metadataCid = cid(body["metadataCid"]);
  const wave: NetworkWavePolicy = {
    waveId,
    expectedVersion: Number(expectedVersion),
    readGroup: groupRef(body["readGroup"]),
    postGroup: groupRef(body["postGroup"]),
    adminGroup: groupRef(body["adminGroup"]),
    metadataCid,
  };
  const ok =
    !isZeroWord(waveId) &&
    expectedVersion >= 1n &&
    isZeroWord(word(body["decisionId"])) &&
    uint(body["expectedConfigVersion"], 32) === 0n &&
    isZeroWord(word(body["newController"])) &&
    isZeroGroupRef(groupRef(body["submitGroup"])) &&
    isZeroGroupRef(groupRef(body["voteGroup"])) &&
    RAW_SHA256_CID.test(metadataCid) &&
    isAbsentDecision(body["decision"]);
  if (!ok) return fail();
  return {
    title: "WavePolicyReplace",
    summary: { wave: waveId, document: metadataCid },
    wave,
  };
}

/** MODERATION_DECIDE's action 1, DISQUALIFY; 2 to 4 are reserved. */
const DISQUALIFY = 1n;

/**
 * MODERATION_DECIDE (0x0504) as an entry's Disqualify writes it
 * (`moderationDisqualify`, `disqualifyChainEntry`): action 1 on one entry,
 * named with its version, in a named wave at the wave's policy version
 * (each version 1 or more), with a non-zero commitment to the reason
 * document and no end (`until` 0). The 6529 Network checks that the
 * signer's identity manages or moderates the wave, that the entry is in
 * the running and that its decision isn't counting a result.
 */
export function moderationDecide(body: Json): BodyResult {
  const wave = word(body["waveId"]);
  const policyVersion = uint(body["policyVersion"], 32);
  const action = uint(body["action"], 8);
  const subjects = list(body["subjects"]);
  const reasonHash = word(body["reasonHash"]);
  const until = uint(body["until"], 64);
  if (subjects.length !== 1) return fail();
  const subject = struct(subjects[0], ["subjectId", "version"]);
  const entry = word(subject["subjectId"]);
  const ok =
    !isZeroWord(wave) &&
    policyVersion >= 1n &&
    action === DISQUALIFY &&
    !isZeroWord(entry) &&
    uint(subject["version"], 32) >= 1n &&
    !isZeroWord(reasonHash) &&
    until === 0n;
  if (!ok) return fail();
  return { title: "ModerationDecide", summary: { entry, wave } };
}

/** WAVE_CREATE's waveType 1, CHAT: the only type the chain takes. */
const WAVE_TYPE_CHAT = 1n;

/**
 * WAVE_CREATE (0x0501) as Create Wave and New subwave write it
 * (`waveCreate`): a chat wave with no controller named, which the chain
 * reads as the signer's identity; three groups, each a group following
 * its latest version or none (version 0 either way); and the new wave's
 * document under a raw sha2-256 CIDv1. A subwave's parent is named in its
 * document, not in the signed fields.
 */
export function waveCreate(body: Json): BodyResult {
  const waveType = uint(body["waveType"], 8);
  const controller = word(body["controller"]);
  const groups = [
    groupRef(body["readGroup"]),
    groupRef(body["postGroup"]),
    groupRef(body["adminGroup"]),
  ];
  const metadataCid = cid(body["metadataCid"]);
  const ok =
    waveType === WAVE_TYPE_CHAT &&
    isZeroWord(controller) &&
    groups.every((group) => group.version === 0) &&
    RAW_SHA256_CID.test(metadataCid);
  if (!ok) return fail();
  return { title: "WaveCreate", summary: {} };
}
