import { renderHook } from "@testing-library/react";
import React from "react";
import {
  DmUnreadContext,
  type DmUnreadContextValue,
} from "@/services/dm-unread/dm-unread-context";
import { useDmUnreadSummary } from "@/services/dm-unread/dm-unread-hooks";

let mockLegacyDmClosed = false;
jest.mock("@/components/e2ee/legacy/useLegacyDmClosed", () => ({
  useLegacyDmClosed: () => mockLegacyDmClosed,
}));

const snapshot = {
  profiles: {
    "profile-1": {
      conversations: {
        "wave-1": {
          server: {
            profile_id: "profile-1",
            wave_id: "wave-1",
            unread_count: 3,
            first_unread_drop_serial_no: 10,
            latest_drop_serial_no: 12,
            latest_read_serial_no: 9,
            version: 1,
          },
        },
      },
    },
  },
  snapshotReadyProfiles: { "profile-1": true },
};

const contextValue = {
  activeProfileId: "profile-1",
  activationId: 1,
  store: {
    subscribe: () => () => undefined,
    getSnapshot: () => snapshot,
  },
} as unknown as DmUnreadContextValue;

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <DmUnreadContext.Provider value={contextValue}>
    {children}
  </DmUnreadContext.Provider>
);

describe("useDmUnreadSummary with closed unencrypted DMs", () => {
  beforeEach(() => {
    mockLegacyDmClosed = false;
  });

  it("counts unread unencrypted DMs while they are open", () => {
    const { result } = renderHook(() => useDmUnreadSummary(), { wrapper });
    expect(result.current.totalUnreadMessages).toBe(3);
    expect(result.current.hasUnread).toBe(true);
  });

  it("reports nothing unread once unencrypted DMs are closed", () => {
    mockLegacyDmClosed = true;
    const { result } = renderHook(() => useDmUnreadSummary(), { wrapper });
    expect(result.current).toEqual({
      totalUnreadMessages: 0,
      unreadConversationCount: 0,
      hasUnread: false,
    });
  });
});
