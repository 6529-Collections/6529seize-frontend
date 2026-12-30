/**
 * Body rules of a decision's pause, resume and archive, as a wave manager
 * signs them on 6529.io (`decisionOps.ts`, `decisionAdminWriters.ts`): the
 * shape the website writes and nothing else. Whether the signer manages
 * the decision's wave, and whether the decision, its pauses and its
 * settings version are as signed, the browser page checks from 6529
 * Network data (`decisionAdmin.ts`) before it offers to sign. 6529
 * Desktop, which reads no chain state, applies these rules.
 */

import {
  fail,
  isZeroWord,
  uint,
  word,
  type BodyResult,
  type Json,
  type NetworkHeader,
} from "./checkValues";

/** WAVE_PAUSE_SET's reason OTHER, the one the website writes. */
const PAUSE_REASON_OTHER = 6n;
/** DECISION_ARCHIVE's only disposition, ARCHIVE. */
const DISPOSITION_ARCHIVE = 1n;

/**
 * WAVE_PAUSE_SET (0x0601) as the website writes it: a new pause (pause id
 * and version 0) that lasts until it is resumed (end 0), reason OTHER, of
 * a non-zero decision at settings version 1 or later. The pause starts
 * exactly when the signature stops being valid, so no block can include
 * it after it starts, when the 6529 Network would refuse it and still
 * charge its fee.
 */
export function wavePauseSet(body: Json, header: NetworkHeader): BodyResult {
  const decisionId = word(body["decisionId"]);
  const expectedConfigVersion = uint(body["expectedConfigVersion"], 32);
  const start = uint(body["start"], 64);
  const ok =
    !isZeroWord(decisionId) &&
    expectedConfigVersion >= 1n &&
    uint(body["pauseId"], 32) === 0n &&
    uint(body["expectedPauseVersion"], 32) === 0n &&
    uint(body["end"], 64) === 0n &&
    uint(body["reason"], 16) === PAUSE_REASON_OTHER &&
    start === header.expiresAt;
  if (!ok) return fail();
  return {
    title: "WavePauseSet",
    summary: { decision: decisionId, start: start.toString() },
    decisionAdmin: {
      action: "pause",
      decisionId,
      expectedConfigVersion: Number(expectedConfigVersion),
      start,
    },
  };
}

/**
 * WAVE_PAUSE_REMOVE (0x0602): one pause of a non-zero decision, by its id
 * and version, both at least 1. Resume and the cancel of a pause that
 * hasn't started are this one operation.
 */
export function wavePauseRemove(body: Json): BodyResult {
  const decisionId = word(body["decisionId"]);
  const pauseId = uint(body["pauseId"], 32);
  const pauseVersion = uint(body["expectedPauseVersion"], 32);
  if (isZeroWord(decisionId) || pauseId < 1n || pauseVersion < 1n) {
    return fail();
  }
  return {
    title: "WavePauseRemove",
    summary: { decision: decisionId, pause: pauseId.toString() },
    decisionAdmin: {
      action: "resume",
      decisionId,
      pauseId: Number(pauseId),
      pauseVersion: Number(pauseVersion),
    },
  };
}

/**
 * DECISION_ARCHIVE (0x0611): a non-zero decision at settings version 1 or
 * later, disposition ARCHIVE.
 */
export function decisionArchive(body: Json): BodyResult {
  const decisionId = word(body["decisionId"]);
  const expectedConfigVersion = uint(body["expectedConfigVersion"], 32);
  if (
    isZeroWord(decisionId) ||
    expectedConfigVersion < 1n ||
    uint(body["disposition"], 8) !== DISPOSITION_ARCHIVE
  ) {
    return fail();
  }
  return {
    title: "DecisionArchive",
    summary: { decision: decisionId },
    decisionAdmin: {
      action: "archive",
      decisionId,
      expectedConfigVersion: Number(expectedConfigVersion),
    },
  };
}
