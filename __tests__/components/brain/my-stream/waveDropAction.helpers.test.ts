import {
  formatSubmissionWindowTime,
  getMemesSubmissionDeadlineMessage,
  getMemesSubmissionUrgency,
  getMemesHeaderDropActionState,
} from "@/components/brain/my-stream/waveDropAction.helpers";
import { SubmissionStatus } from "@/hooks/useWave";
import { t } from "@/i18n/messages";
import { LOCAL_DISPLAY_TIME_ZONE } from "@/lib/display-time-zone/displayTimeZone";
import { mockDefaultTimeZone } from "../../../utils/timeZoneHydration";

// Friday 00:30 UTC is Thursday 16:30 in Los Angeles.
const BOUNDARY = Date.UTC(2026, 0, 2, 0, 30, 15);
const UTC_ZONE = { timeZone: "UTC", isLocal: false } as const;

const DATE_TIME_FIELDS = {
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  minute: "numeric",
  second: "numeric",
} as const;

const participation = (
  status: SubmissionStatus
): Parameters<
  typeof getMemesHeaderDropActionState
>[0]["participationState"] => ({
  canSubmitNow: false,
  endTime: BOUNDARY,
  hasReachedLimit: false,
  isEligible: true,
  maxSubmissions: null,
  startTime: BOUNDARY,
  status,
});

it("uses the supplied clock at the exact submission urgency boundaries", () => {
  const hour = 3_600_000;
  expect(getMemesSubmissionUrgency(null, BOUNDARY)).toBeNull();
  expect(getMemesSubmissionUrgency(BOUNDARY, BOUNDARY - 24 * hour)).toBeNull();
  expect(getMemesSubmissionUrgency(BOUNDARY, BOUNDARY - 6 * hour)).toBe(
    "under-day"
  );
  expect(getMemesSubmissionUrgency(BOUNDARY, BOUNDARY - hour)).toBe(
    "under-six-hours"
  );
  expect(getMemesSubmissionUrgency(BOUNDARY, BOUNDARY - hour + 1)).toBe(
    "under-hour"
  );
  expect(getMemesSubmissionUrgency(BOUNDARY, BOUNDARY)).toBeNull();
});

describe("formatSubmissionWindowTime", () => {
  let restoreZone: (() => void) | null = null;

  afterEach(() => {
    restoreZone?.();
    restoreZone = null;
  });

  it("matches Date#toLocaleString() in the device zone", () => {
    restoreZone = mockDefaultTimeZone("America/Los_Angeles");
    for (const value of [BOUNDARY, Date.UTC(2026, 6, 4, 12), 0]) {
      expect(formatSubmissionWindowTime(value)).toBe(
        new Date(value).toLocaleString()
      );
      expect(formatSubmissionWindowTime(value, LOCAL_DISPLAY_TIME_ZONE)).toBe(
        new Date(value).toLocaleString()
      );
    }
  });

  it("applies the selected language without changing the display zone", () => {
    restoreZone = mockDefaultTimeZone("America/Los_Angeles");
    const date = new Date(BOUNDARY).toLocaleString("de-DE", {
      ...DATE_TIME_FIELDS,
      timeZone: "UTC",
      timeZoneName: "short",
    });
    expect(formatSubmissionWindowTime(BOUNDARY, UTC_ZONE, "de-DE")).toBe(date);
    expect(
      getMemesSubmissionDeadlineMessage(
        "under-hour",
        BOUNDARY,
        UTC_ZONE,
        "de-DE"
      )
    ).toBe(t("de-DE", "waveStreamControls.deadlineUnderHour", { date }));
    expect(
      getMemesHeaderDropActionState({
        participationState: participation(SubmissionStatus.ENDED),
        isApprovalVotingControlsLocked: false,
        zone: UTC_ZONE,
        locale: "de-DE",
      })
    ).toMatchObject({
      canOpen: false,
      label: t("de-DE", "waves.dropEligibility.closed"),
      restrictionMessage: t("de-DE", "waves.dropEligibility.closedAt", {
        date,
      }),
    });
  });

  it("writes the time in the display zone and names it", () => {
    restoreZone = mockDefaultTimeZone("America/Los_Angeles");
    const formatted = formatSubmissionWindowTime(BOUNDARY, UTC_ZONE);
    expect(formatted).toBe(
      new Date(BOUNDARY).toLocaleString(undefined, {
        ...DATE_TIME_FIELDS,
        timeZone: "UTC",
        timeZoneName: "short",
      })
    );
    expect(formatted).toMatch(/UTC$/);
    // The day is the UTC one, not the device's earlier day.
    expect(formatted).toContain(
      new Date(BOUNDARY).toLocaleDateString(undefined, { timeZone: "UTC" })
    );
    expect(formatted).not.toContain(
      new Date(BOUNDARY).toLocaleDateString(undefined, {
        timeZone: "America/Los_Angeles",
      })
    );
  });
});

describe("getMemesHeaderDropActionState submission window times", () => {
  it.each([
    [SubmissionStatus.ENDED, "Submissions closed on "],
    [SubmissionStatus.NOT_STARTED, "Submissions open on "],
  ])("keeps the device-zone message for %s", (status, prefix) => {
    const state = getMemesHeaderDropActionState({
      participationState: participation(status),
      isApprovalVotingControlsLocked: false,
    });
    expect(state.restrictionMessage).toBe(
      `${prefix}${new Date(BOUNDARY).toLocaleString()}`
    );
  });

  it.each([
    [SubmissionStatus.ENDED, "Submissions closed on "],
    [SubmissionStatus.NOT_STARTED, "Submissions open on "],
  ])("uses the display zone for %s", (status, prefix) => {
    const state = getMemesHeaderDropActionState({
      participationState: participation(status),
      isApprovalVotingControlsLocked: false,
      zone: { timeZone: "Asia/Dubai", isLocal: false },
    });
    expect(state.restrictionMessage).toBe(
      `${prefix}${formatSubmissionWindowTime(BOUNDARY, {
        timeZone: "Asia/Dubai",
        isLocal: false,
      })}`
    );
    expect(state.restrictionMessage).toMatch(/GMT\+4$/);
  });
});

describe("getMemesHeaderDropActionState during the move to the 6529 Network", () => {
  it.each([true, false])(
    "says submissions are paused before other reasons (approval locked: %s)",
    (isApprovalVotingControlsLocked) => {
      expect(
        getMemesHeaderDropActionState({
          participationState: {
            ...participation(SubmissionStatus.ACTIVE),
            isPausedForMove: true,
          },
          isApprovalVotingControlsLocked,
        })
      ).toEqual({
        canOpen: false,
        label: "Submit Work to The Memes",
        compactLabel: "Submit",
        restrictionMessage: "Paused for the move to the 6529 Network.",
      });
    }
  );
});

describe("getMemesHeaderDropActionState: a closed window during the move", () => {
  it("still says submissions closed", () => {
    expect(
      getMemesHeaderDropActionState({
        participationState: {
          ...participation(SubmissionStatus.ENDED),
          isPausedForMove: true,
        },
        isApprovalVotingControlsLocked: true,
      })
    ).toMatchObject({
      canOpen: false,
      label: "Submissions Closed",
    });
  });
});
