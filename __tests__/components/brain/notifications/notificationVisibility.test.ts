import {
  getVisibleNotificationCauses,
  getExcludedNotificationCauses,
  isNotificationVisible,
} from "@/components/brain/notifications/utils/notificationVisibility";
import { ApiNotificationCause } from "@/generated/models/ApiNotificationCause";
import type { NotificationDisplayItem } from "@/types/feed.types";

it("excludes coverage from the default query and a stale coverage-only selection", () => {
  for (const causes of [
    undefined,
    [ApiNotificationCause.SubscriptionCoverage],
  ]) {
    const visible = getVisibleNotificationCauses(causes, true);
    expect(visible).toBeNull();
  }
  expect(getExcludedNotificationCauses(true)).toEqual([
    ApiNotificationCause.SubscriptionCoverage,
  ]);
  expect(getExcludedNotificationCauses(false)).toBeNull();
});

it("preserves ordinary selected notification causes", () => {
  const causes = [
    ApiNotificationCause.SubscriptionCoverage,
    ApiNotificationCause.IdentityMentioned,
  ];
  expect(getVisibleNotificationCauses(causes, true)).toEqual([
    ApiNotificationCause.IdentityMentioned,
  ]);
  expect(getVisibleNotificationCauses(causes, false)).toEqual(causes);
  expect(getVisibleNotificationCauses(undefined, false)).toBeNull();
});

it("suppresses a cached coverage item without suppressing social follows", () => {
  const coverage = {
    cause: ApiNotificationCause.SubscriptionCoverage,
  } as NotificationDisplayItem;
  const follow = {
    cause: ApiNotificationCause.IdentitySubscribed,
  } as NotificationDisplayItem;
  expect(isNotificationVisible(coverage, true)).toBe(false);
  expect(isNotificationVisible(coverage, false)).toBe(true);
  expect(isNotificationVisible(follow, true)).toBe(true);
});

it("preserves grouped reactions when purchasing notifications are hidden", () => {
  const group = { type: "grouped_reactions" } as NotificationDisplayItem;
  expect(isNotificationVisible(group, true)).toBe(true);
  expect(isNotificationVisible(group, false)).toBe(true);
});

describe("once unencrypted DMs are closed", () => {
  const dmWave = { id: "dm", is_direct_message: true };
  const wave = { id: "wave", is_direct_message: false };
  const created = (related_wave: object) =>
    ({
      cause: ApiNotificationCause.WaveCreated,
      related_drops: [],
      related_wave,
    }) as unknown as NotificationDisplayItem;
  const replied = (dropWave: object) =>
    ({
      cause: ApiNotificationCause.DropReplied,
      related_drops: [{ id: "a", wave: dropWave }],
    }) as unknown as NotificationDisplayItem;
  const reactions = (dropWave: object) =>
    ({
      type: "grouped_reactions",
      drop: { id: "a", wave: dropWave },
      notifications: [],
    }) as unknown as NotificationDisplayItem;

  it("lists nothing about a DM: who started it, its messages or reactions", () => {
    for (const item of [
      created(dmWave),
      created({ id: "old", is_dm_wave: true }),
      replied(dmWave),
      reactions(dmWave),
    ]) {
      expect(isNotificationVisible(item, false, true)).toBe(false);
      expect(isNotificationVisible(item, false, false)).toBe(true);
    }
  });

  it("keeps notifications about ordinary waves", () => {
    for (const item of [created(wave), replied(wave), reactions(wave)]) {
      expect(isNotificationVisible(item, false, true)).toBe(true);
      expect(isNotificationVisible(item, true, true)).toBe(true);
    }
  });
});
