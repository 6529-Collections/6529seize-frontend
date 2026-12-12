import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { E2eePqCard } from "@/components/e2ee/pq/E2eePqCard";
import { E2eePqNudgeBanner } from "@/components/e2ee/pq/E2eePqNudgeBanner";
import type { E2eeBackupManager, E2eeBackupSnapshot } from "@/lib/e2ee/backup";
import {
  contextFor,
  createFakeE2eeEngine,
  E2eeTestProvider,
  type FakeE2eeEngine,
  pqState,
  SELF_ID,
} from "./fakeE2eeEngine";

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 7, 12, 0);
const STORAGE_KEY = `6529:e2ee:pq-nudge:${SELF_ID}`;

// A stable snapshot, as the real manager's: useSyncExternalStore loops on a
// new object per read.
const BACKUP_ON = { phase: "on" } as E2eeBackupSnapshot;
const backup = {
  getSnapshot: () => BACKUP_ON,
  subscribe: () => () => undefined,
} as unknown as E2eeBackupManager;

function renderWith(engine: FakeE2eeEngine, ui: ReactElement) {
  return render(
    <E2eeTestProvider value={contextFor(engine, { backup })}>
      {ui}
    </E2eeTestProvider>
  );
}

const stored = () =>
  JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as {
    snoozedUntil: number;
    snoozes: number;
  } | null;

describe("the reminder to turn on post-quantum protection", () => {
  beforeEach(() => {
    localStorage.clear();
    jest.useFakeTimers({ now: NOW });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("asks while the profile has no protection, and opens the steps here", () => {
    renderWith(createFakeE2eeEngine({ pq: pqState() }), <E2eePqNudgeBanner />);
    expect(
      screen.getByRole("region", {
        name: "Protect your chats against future attacks on wallet keys",
      })
    ).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Turn on" }));
    expect(
      screen.getByRole("heading", { name: "Turn on post-quantum protection" })
    ).toBeVisible();
  });

  it.each([
    ["the server has no device approval", undefined],
    ["the profile has protection", pqState({ enrolled: true })],
  ])("stays away when %s", (_name, pq) => {
    const { container } = renderWith(
      createFakeE2eeEngine(pq ? { pq } : {}),
      <E2eePqNudgeBanner />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("snoozes for 7 days, then 30", () => {
    renderWith(createFakeE2eeEngine({ pq: pqState() }), <E2eePqNudgeBanner />);
    act(() => {
      fireEvent.click(
        screen.getByRole("button", { name: "Remind me in 7 days" })
      );
    });
    expect(stored()).toEqual({ snoozedUntil: NOW + 7 * DAY, snoozes: 1 });
    expect(screen.queryByRole("region")).toBeNull();
    act(() => {
      jest.setSystemTime(NOW + 8 * DAY);
      jest.advanceTimersByTime(60_000);
    });
    expect(
      screen.getByRole("button", { name: "Remind me in 30 days" })
    ).toBeVisible();
  });

  it("shows the cutoff and never hides past the day before it", () => {
    const cutoffAt = NOW + 3 * DAY;
    renderWith(
      createFakeE2eeEngine({ pq: pqState({ cutoffAt }) }),
      <E2eePqNudgeBanner />
    );
    expect(
      screen.getByText(
        /^From .+, until you turn this on, none of your devices can be added to an encrypted chat: the devices you have now stay out of chats created from then on, and new devices can’t join any chat\.$/u
      )
    ).toBeVisible();
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: /^Remind me on / }));
    });
    expect(stored()?.snoozedUntil).toBe(cutoffAt - DAY);
  });

  it("can't be snoozed within a day of the cutoff, nor after it", () => {
    renderWith(
      createFakeE2eeEngine({ pq: pqState({ cutoffAt: NOW + DAY / 2 }) }),
      <E2eePqNudgeBanner />
    );
    expect(screen.getByRole("button", { name: "Turn on" })).toBeVisible();
    expect(screen.queryByRole("button", { name: /^Remind me/u })).toBeNull();
  });

  it("comes back before the cutoff even when snoozed past it", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ snoozedUntil: NOW + 30 * DAY, snoozes: 2 })
    );
    renderWith(
      createFakeE2eeEngine({ pq: pqState({ cutoffAt: NOW + DAY / 2 }) }),
      <E2eePqNudgeBanner />
    );
    expect(screen.getByRole("button", { name: "Turn on" })).toBeVisible();
  });
});

describe("the post-quantum protection card", () => {
  it("is off with Turn on, and opens the steps", () => {
    renderWith(createFakeE2eeEngine({ pq: pqState() }), <E2eePqCard />);
    const card = screen.getByRole("region", {
      name: "Post-quantum protection",
    });
    expect(card).toHaveTextContent("Off");
    fireEvent.click(screen.getByRole("button", { name: "Turn on" }));
    expect(
      screen.getByRole("heading", { name: "Turn on post-quantum protection" })
    ).toBeVisible();
  });

  it("is on, with the devices still being re-authorized", () => {
    renderWith(
      createFakeE2eeEngine({
        pq: pqState({
          enrolled: true,
          thisDevice: { approved: true },
          reauthorization: { done: 1, total: 3 },
        }),
      }),
      <E2eePqCard />
    );
    const card = screen.getByRole("region", {
      name: "Post-quantum protection",
    });
    expect(card).toHaveTextContent("On");
    expect(
      screen.getByText("Re-authorizing your devices (1 of 3)")
    ).toBeVisible();
    expect(screen.queryByRole("button", { name: "Turn on" })).toBeNull();
  });

  it("shows this device's code while it waits for approval", () => {
    renderWith(
      createFakeE2eeEngine({
        pq: pqState({
          enrolled: true,
          thisDevice: { approved: false, approvalCode: "7K2M-QX9D-4HTR" },
        }),
      }),
      <E2eePqCard />
    );
    expect(screen.getByText("Waiting for approval")).toBeVisible();
    expect(
      screen.getByRole("status", { name: "Approval code" })
    ).toHaveTextContent("7K2M-QX9D-4HTR");
  });

  it("renders nothing on a server without device approval", () => {
    const { container } = renderWith(createFakeE2eeEngine(), <E2eePqCard />);
    expect(container).toBeEmptyDOMElement();
  });
});
