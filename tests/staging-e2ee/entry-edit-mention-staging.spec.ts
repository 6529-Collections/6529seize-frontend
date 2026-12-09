import type { ApiCompetition } from "@/generated/models/ApiCompetition";
import type { ApiCompetitionEntry } from "@/generated/models/ApiCompetitionEntry";

import { expect, test } from "../testHelpers";
import { createChatWave } from "../support/staging-e2ee/chat-wave";
import { newRunId } from "../support/staging-e2ee/fixtures";
import {
  createOpenDecision,
  editEntry,
  entryContent,
  readDecision,
  submitEntry,
} from "../support/staging-e2ee/native-competition";
import {
  attachSessionEvidence,
  closeSessions,
  configureStagingJourney,
  createThrowawayUser,
  prepareProfileSession,
  stagingApiError,
  stagingApiRequest,
  stagingJourneyOptInProblem,
  startStagingJourneySetup,
  type StagingE2eeSession,
  SYNC_TIMEOUT_MS,
} from "../support/staging-e2ee/session";

/**
 * The mention rule of an entry edit, between real users on staging.6529.io.
 *
 * Three throwaway wallets with test-only profiles sign in through the app's
 * own wallet modal (see the encrypted DM journey). A creates a public chat
 * wave with an open decision and submits an entry that mentions B. Inside
 * the entry's edit window, A edits it so it keeps B's mention and adds C.
 * Entry and edit are the signed requests the app sends. The run writes a
 * throwaway wave, decision and entry to staging, so it is part of the
 * opt-in `e2ee-staging` pack only.
 *
 * Covered: the new entry gives B one mention notice; the edit gives C one,
 * and B keeps the notice from the entry and gets no second one. The notices
 * are read from each person's own notifications.
 */

const SETUP_TIMEOUT_MS = 15 * 60_000;
const TEST_TIMEOUT_MS = 10 * 60_000;
const DESKTOP_PROJECT = "web-desktop-chromium";

const OPT_IN_PROBLEM = stagingJourneyOptInProblem(
  "The staging entry edit mention journey",
  process.env["PLAYWRIGHT_BASE_URL"]
);

/** The person as a mention: their handle and profile id. */
function person(session: StagingE2eeSession) {
  const id = session.user.profileId;
  if (!id) {
    throw new Error(`${session.label}: the profile id is unknown`);
  }
  return { handle: session.user.handle, id };
}

/** The ids of `session`'s mention notices for the entry's drop. */
async function mentionNoticeIds(
  session: StagingE2eeSession,
  dropId: string
): Promise<number[]> {
  const result = await stagingApiRequest(
    session,
    "GET",
    "notifications?cause=IDENTITY_MENTIONED&limit=100"
  );
  const notifications = (result.json as { notifications?: unknown } | null)
    ?.notifications;
  if (!result.ok || !Array.isArray(notifications)) {
    const error = stagingApiError(result.json);
    throw new Error(
      `${session.label}: staging did not serve the notifications (HTTP ${result.status}${error ? `: ${error.slice(0, 300)}` : ""})`
    );
  }
  return (
    notifications as {
      id?: unknown;
      cause?: unknown;
      related_drops?: ({ id?: unknown } | null)[] | null;
    }[]
  )
    .filter(
      (notice) =>
        notice.cause === "IDENTITY_MENTIONED" &&
        (notice.related_drops ?? []).some((drop) => drop?.id === dropId)
    )
    .map((notice) => Number(notice.id))
    .sort((x, y) => x - y);
}

interface World {
  readonly runId: string;
  readonly a: StagingE2eeSession;
  readonly b: StagingE2eeSession;
  readonly c: StagingE2eeSession;
  readonly decision: ApiCompetition;
}

let world: World | null = null;
/** The entry and B's notice from it, once the first step has made them. */
let submitted: {
  readonly entry: ApiCompetitionEntry;
  readonly bNoticeIds: number[];
} | null = null;

function requireWorld(): World {
  if (!world) {
    throw new Error("Staging entry edit users were not set up.");
  }
  return world;
}

test.describe("Entry edit mention notices between real users on staging @large", () => {
  // The steps build on each other.
  configureStagingJourney(test, {
    mode: "serial",
    testTimeoutMs: TEST_TIMEOUT_MS,
    optInProblem: OPT_IN_PROBLEM,
  });

  test.beforeAll(async ({ browser }, testInfo) => {
    startStagingJourneySetup(testInfo, {
      setupTimeoutMs: SETUP_TIMEOUT_MS,
      project: DESKTOP_PROJECT,
      journey: "The staging entry edit mention journey",
      pack: "The staging entry edit mention journey",
    });
    const runId = newRunId();
    // Each signs in again once the profile exists, as returning users do.
    const again = { signInAgainWithProfile: true };
    const sessions: StagingE2eeSession[] = [];
    try {
      for (const label of ["A", "B", "C"]) {
        sessions.push(
          await prepareProfileSession(
            browser,
            testInfo,
            createThrowawayUser(label),
            label,
            again
          )
        );
      }
      const [a, b, c] = sessions as [
        StagingE2eeSession,
        StagingE2eeSession,
        StagingE2eeSession,
      ];
      const waveId = await createChatWave(a, `entryqa ${runId} wave`);
      const decision = await createOpenDecision(
        a,
        waveId,
        `entryqa ${runId} decision`
      );
      // Entries of a wave that moves to the 6529 chain cannot be edited
      // here (COMPETITION_ENTRY_EDIT_WAVE_MOVED).
      expect(
        decision.stays_on_site,
        "A: staging says the new wave moves to the 6529 chain, where its entries cannot be edited"
      ).toBe(true);
      world = { runId, a, b, c, decision };
    } catch (error) {
      await attachSessionEvidence(testInfo, sessions);
      await closeSessions(sessions);
      throw error;
    }
  });

  test.afterEach(async () => {
    const testInfo = test.info();
    if (world && testInfo.status !== testInfo.expectedStatus) {
      await attachSessionEvidence(testInfo, [world.a, world.b, world.c]);
    }
  });

  test.afterAll(async () => {
    if (world) {
      await closeSessions([world.a, world.b, world.c]);
      world = null;
    }
    submitted = null;
  });

  test("a new entry gives the person it mentions one mention notice", async () => {
    const { a, b, c, decision, runId } = requireWorld();
    const entry = await submitEntry(
      a,
      decision,
      entryContent(
        decision.wave_id,
        `entryqa ${runId} for @[${b.user.handle}]`,
        [person(b)]
      )
    );

    await expect
      .poll(async () => (await mentionNoticeIds(b, entry.drop_id)).length, {
        message: "B: the entry's mention did not reach B",
        timeout: SYNC_TIMEOUT_MS,
      })
      .toBe(1);
    const bNoticeIds = await mentionNoticeIds(b, entry.drop_id);
    expect(
      await mentionNoticeIds(c, entry.drop_id),
      "C: notified about an entry that does not mention C"
    ).toEqual([]);
    submitted = { entry, bNoticeIds };
  });

  test("an edit that keeps that mention and adds one notifies only the new person", async () => {
    const { a, b, c, decision, runId } = requireWorld();
    if (!submitted) {
      throw new Error("The entry was not submitted.");
    }
    const { entry, bNoticeIds } = submitted;
    const edited = await editEntry(
      a,
      // The edit is checked against the decision's current rules version.
      await readDecision(a, decision),
      entry,
      entryContent(
        decision.wave_id,
        `entryqa ${runId} edited for @[${b.user.handle}] and @[${c.user.handle}]`,
        [person(b), person(c)]
      )
    );
    expect(edited.id, "A: the edit answered with another entry").toBe(entry.id);
    expect(edited.drop_id, "A: the edit moved the entry to another drop").toBe(
      entry.drop_id
    );

    await expect
      .poll(async () => (await mentionNoticeIds(c, entry.drop_id)).length, {
        message: "C: the edit's new mention did not reach C",
        timeout: SYNC_TIMEOUT_MS,
      })
      .toBe(1);
    // Both people's notices come from the same write; give a late one its
    // moment before checking that B got none.
    await a.page.waitForTimeout(5_000);
    expect(
      await mentionNoticeIds(b, entry.drop_id),
      "B: the edit kept B's mention, yet B's notices changed (a second notice, or the first one replaced)"
    ).toEqual(bNoticeIds);
    expect(
      await mentionNoticeIds(c, entry.drop_id),
      "C: more than one notice for the one new mention"
    ).toHaveLength(1);
  });
});
