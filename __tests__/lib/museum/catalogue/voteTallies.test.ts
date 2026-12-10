/**
 * @jest-environment node
 */
// A vote tally (`<decision>.TALLY-NN`) read from its record: the payloads in
// `wave-vote-tallies.json` carry the results of the Wave read-back of
// 6 December 2026 as the Museum records them.
import examples from "@/__tests__/fixtures/museum-release3/field-map-examples.json";
import tallies from "@/__tests__/fixtures/museum-release3/wave-vote-tallies.json";
import {
  isVoteTally,
  observationOf,
  tallyOf,
} from "@/lib/museum/catalogue/observations";
import type { Rec } from "@/lib/museum/catalogue/recordFields";
import { readProfileCore } from "@/lib/museum/onchain/profile";

type Payload = Record<string, unknown>;

function payloadOf(localId: string, source: readonly unknown[]): Payload {
  const found = (source as Payload[]).find(
    (item) => (item["subject"] as Payload)["local_id"] === localId
  );
  if (found === undefined) throw new Error(localId);
  return structuredClone(found);
}

function recordOf(payload: Payload): Rec {
  const profile = readProfileCore(payload);
  if (profile === null) throw new Error("not a profile payload");
  return {
    subjectId: `0x${"1".repeat(64)}`,
    recordType: profile.recordType,
    state: "verified",
    content: { kind: "json", payload },
    profile,
  } as unknown as Rec;
}

function tally(localId: string): Payload {
  return payloadOf(localId, tallies);
}

function resultOf(payload: Payload): Payload {
  return (payload["body"] as Payload)["result"] as Payload;
}

function votersOf(payload: Payload): Payload[] {
  return resultOf(payload)["voters"] as Payload[];
}

const MAX_PAIN = "6529NM-GOV-1336667.TALLY-01";
const KEYS_AND_GATES = "6529NM-AP-01-OUT-001.TALLY-01";
const UNDECIDED = "6529NM-GOV-1052714.TALLY-01";

describe("vote tally", () => {
  it("reads the Wave's votes voter by voter, with the Wave's own figures", () => {
    const read = tallyOf(recordOf(tally(MAX_PAIN)));
    expect(read?.decisionLocalId).toBe("6529NM-GOV-1336667");
    expect(read?.vote).toMatchObject({
      proposedAt: "2026-08-24T10:51:34.091Z",
      decidedAt: "2026-08-27T18:30:18.491Z",
      votingOpen: false,
      readAt: "2026-12-06T20:55:52Z",
      voters: 25,
      tdhFor: 97_358_432,
      tdhAgainst: 0,
      storedTotal: 97_358_417,
      listMinusStored: 15,
      timeLockMs: 86_400_000,
      // The approval Wave's rule: 69,000,000 TDH, held for twenty-four hours.
      threshold: { tdh: 69_000_000, holdMs: 86_400_000 },
    });
    const votes = read?.vote.votes ?? [];
    expect(votes).toHaveLength(25);
    expect(votes[0]).toEqual({
      profileId: "980e1e95-64b0-4c40-b9d7-8b6324e038d7",
      handle: "Ruskin",
      wallet: "0x43b0bd27d5016e969193412933387b0dd4cf3e0a",
      direction: "for",
      counted: 26_040_927,
      cast: 26_040_927,
      lastVotedAt: "2026-08-26T08:11:13.000Z",
    });
    // A vote set late counts in part: SunRunner raised the vote less than
    // 3 hours before the decision.
    expect(votes.find((vote) => vote.handle === "SunRunner")).toMatchObject({
      counted: 526_707,
      cast: 4_195_555,
    });
  });

  it("keeps a vote the Wave counted as 0, and votes against", () => {
    const keys = tallyOf(recordOf(tally(KEYS_AND_GATES)))?.vote;
    expect(keys?.voters).toBe(62);
    expect(keys?.votes).toHaveLength(63);
    expect(keys?.votes.at(-1)).toMatchObject({
      handle: "GelatoGenesis",
      counted: 0,
      cast: 1,
    });
    expect(keys?.listMinusStored).toBe(-6);
    // A ranking Wave has no threshold.
    expect(keys?.threshold).toBeNull();

    const open = tallyOf(recordOf(tally(UNDECIDED)))?.vote;
    expect(open).toMatchObject({
      decidedAt: null,
      votingOpen: true,
      tdhFor: 11_837_051,
      tdhAgainst: 9_029_269,
      listMinusStored: 0,
    });
    expect(open?.votes[0]).toMatchObject({
      handle: "david",
      direction: "against",
      counted: 9_029_197,
    });
  });

  it("gives no threshold when the approval Wave's rule is incomplete", () => {
    const payload = tally(MAX_PAIN);
    const wave = resultOf(payload)["wave"] as Payload;
    delete wave["winning_threshold_min_duration_ms"];
    const read = tallyOf(recordOf(payload))?.vote;
    expect(read?.threshold).toBeNull();
    // The rest of the tally still reads.
    expect(read?.voters).toBe(25);
  });

  it("reads a vote set back to 0 before the time lock as withdrawn", () => {
    const payload = tally(KEYS_AND_GATES);
    const last = votersOf(payload).at(-1)!;
    Object.assign(last, { direction: "withdrawn", counted: 0, cast: 0 });
    const read = tallyOf(recordOf(payload))?.vote;
    expect(read?.votes.at(-1)).toMatchObject({
      direction: "withdrawn",
      counted: 0,
      cast: 0,
    });
    expect(read?.tdhFor).toBe(18_739_373);
  });

  it("sorts the votes by TDH counted, largest first", () => {
    const payload = tally(MAX_PAIN);
    votersOf(payload).reverse();
    const counted = tallyOf(recordOf(payload))?.vote.votes.map(
      (vote) => vote.counted
    );
    expect(counted).toEqual([...(counted ?? [])].sort((a, b) => b - a));
    expect(counted?.[0]).toBe(26_040_927);
  });

  it("is never a Wave status, so never a decision's outcome or a decision", () => {
    for (const localId of [MAX_PAIN, KEYS_AND_GATES, UNDECIDED]) {
      const record = recordOf(tally(localId));
      expect(isVoteTally(record)).toBe(true);
      expect(observationOf(record)).toBeNull();
    }
    const status = recordOf(
      payloadOf("6529NM-GOV-1336667.API-01", examples as unknown[])
    );
    expect(isVoteTally(status)).toBe(false);
    expect(observationOf(status)).toMatchObject({
      voters: 25,
      outcome: "adopted",
    });
  });

  it.each([
    [
      "a total that is not the sum of its votes",
      (payload: Payload) => {
        resultOf(payload)["for"] = 97_358_433;
      },
    ],
    [
      "a stored total the difference does not reach",
      (payload: Payload) => {
        resultOf(payload)["list_minus_vote_total"] = 0;
      },
    ],
    [
      "a figure given as text",
      (payload: Payload) => {
        votersOf(payload)[3]!["counted"] = "6529000";
      },
    ],
    [
      "a vote neither for nor against",
      (payload: Payload) => {
        votersOf(payload)[0]!["direction"] = "abstain";
      },
    ],
    [
      "a withdrawn vote that still counts",
      (payload: Payload) => {
        votersOf(payload)[0]!["direction"] = "withdrawn";
      },
    ],
    [
      "a vote that names no voter",
      (payload: Payload) => {
        delete votersOf(payload)[0]!["handle"];
        delete votersOf(payload)[0]!["primary_wallet"];
      },
    ],
    [
      "no list of votes",
      (payload: Payload) => {
        delete resultOf(payload)["voters"];
      },
    ],
    [
      "a list of votes it only inherits",
      (payload: Payload) => {
        const body = payload["body"] as Payload;
        const { voters, ...rest } = resultOf(payload);
        body["result"] = Object.assign(Object.create({ voters }), rest);
      },
    ],
    [
      "no time the Wave was read",
      (payload: Payload) => {
        const body = payload["body"] as Payload;
        delete body["observed_from"];
        delete body["observed_to"];
      },
    ],
  ])("ignores a malformed tally: %s", (_, change) => {
    const payload = tally(MAX_PAIN);
    change(payload);
    const record = recordOf(payload);
    expect(tallyOf(record)).toBeNull();
    // Still a tally, so it never stands for the Wave's status either.
    expect(observationOf(record)).toBeNull();
  });

  it("knows a tally by its local ID even when it names no method", () => {
    const payload = tally(MAX_PAIN);
    delete (payload["body"] as Payload)["method"];
    const record = recordOf(payload);
    expect(isVoteTally(record)).toBe(true);
    expect(tallyOf(record)).toBeNull();
    expect(observationOf(record)).toBeNull();
  });
});
