import type { Page } from "@playwright/test";
import { expect } from "../testHelpers";

interface NavigationFrame {
  x: number;
  underlayX: number;
  headerOffset: number | null;
  inboxHeaderVisible: boolean;
  destinationVisible: boolean;
  dimOpacity: number;
  inboxStable: boolean;
  chatLoading: boolean;
  browserSlide: boolean;
}

export function sampleNativeNavigation(
  page: Page,
  destination: string,
  forward: boolean
) {
  return page.evaluate(
    ({ destinationScreen, entering }) =>
      new Promise<NavigationFrame[]>((resolve, reject) => {
        const frames: NavigationFrame[] = [];
        const listSelector = `[data-phone-navigation-screen="${destinationScreen}"]`;
        const measureInbox = (list: HTMLElement | null) => {
          const title = Array.from(list?.querySelectorAll("span") ?? []).find(
            (element) => element.textContent?.trim() === "Messages"
          );
          const dock = list?.querySelector("[data-mobile-bottom-nav-dock]");
          const plus = list?.querySelector('a[href="/messages/new"]');
          if (!list || !title || !dock || !plus?.getClientRects().length)
            return null;
          return {
            titleX:
              title.getBoundingClientRect().x - list.getBoundingClientRect().x,
            dockY: dock.getBoundingClientRect().y,
          };
        };
        const checkInbox = entering && destinationScreen === "messages";
        const initial = checkInbox
          ? measureInbox(document.querySelector<HTMLElement>(listSelector))
          : null;
        const deadline = performance.now() + 10000;
        const sample = () => {
          const top = document.querySelector<HTMLElement>(
            '[data-phone-navigation-screen="conversation"]'
          );
          const underlay = document.querySelector<HTMLElement>(listSelector);
          if (top && underlay) {
            const inbox = checkInbox ? measureInbox(underlay) : null;
            const x = top.getBoundingClientRect().x;
            const header = top.querySelector<HTMLElement>(
              'button[aria-label="Back"], a[aria-label="Back to messages"]'
            );
            const inboxTitle = Array.from(top.querySelectorAll("span")).find(
              (title) => title.textContent === "Messages"
            );
            frames.push({
              chatLoading: Boolean(
                top.querySelector('[data-messages-skeleton="chat"]')
              ),
              browserSlide: top
                .getAnimations()
                .some(
                  (animation) =>
                    animation.effect instanceof KeyframeEffect &&
                    animation.effect
                      .getKeyframes()
                      .some((frame) => frame["transform"])
                ),
              inboxStable: Boolean(
                initial &&
                inbox &&
                Math.abs(inbox.titleX - initial.titleX) < 1 &&
                Math.abs(inbox.dockY - initial.dockY) < 1
              ),
              x,
              underlayX: underlay.getBoundingClientRect().x,
              headerOffset: header
                ? header.getBoundingClientRect().x - x
                : null,
              inboxHeaderVisible:
                inboxTitle !== undefined &&
                inboxTitle.getClientRects().length > 0,
              destinationVisible:
                getComputedStyle(underlay).visibility === "visible" &&
                Number(getComputedStyle(underlay).opacity) > 0,
              dimOpacity: Number(
                getComputedStyle(
                  underlay.querySelector<HTMLElement>(
                    ":scope > [data-phone-navigation-dim]"
                  )!
                ).opacity
              ),
            });
            if (entering && frames.length > 5 && Math.abs(x) < 0.5)
              return resolve(frames);
          } else if (!entering && frames.length > 0) return resolve(frames);
          if (performance.now() > deadline)
            return reject(new Error("Native navigation did not settle"));
          requestAnimationFrame(sample);
        };
        requestAnimationFrame(sample);
      }),
    {
      destinationScreen: destination.slice(destination.lastIndexOf("/") + 1),
      entering: forward,
    }
  );
}

export function expectNativeNavigation(
  frames: Awaited<ReturnType<typeof sampleNativeNavigation>>,
  { encryptedEntry = false }: { readonly encryptedEntry?: boolean } = {}
) {
  if (encryptedEntry)
    expect(frames.some((frame) => frame.inboxHeaderVisible)).toBe(false);
  const moving = frames.filter((frame) => frame.x > 1 && frame.x < 411);
  expect(moving.length).toBeGreaterThan(0);
  if (encryptedEntry) {
    expect(frames.some((frame) => frame.chatLoading)).toBe(false);
    expect(moving.some((frame) => frame.browserSlide)).toBe(true);
    const positions = moving.map((frame) => Math.round(frame.x));
    expect(new Set(positions).size).toBeGreaterThanOrEqual(3);
    expect(positions).toEqual([...positions].sort((a, b) => b - a));
  }
  const headerOffset = moving.find(
    (frame) => frame.headerOffset !== null
  )?.headerOffset;
  expect(headerOffset).not.toBeNull();
  expect(headerOffset).not.toBeUndefined();
  for (const frame of moving) {
    expect(frame.destinationVisible).toBe(true);
    expect(frame.dimOpacity).toBeCloseTo((1 - frame.x / 412) * 0.12, 2);
    expect(frame.underlayX).toBeCloseTo((frame.x - 412) / 3, 0);
    expect(frame.headerOffset).toBeCloseTo(headerOffset!, 0);
  }
}
