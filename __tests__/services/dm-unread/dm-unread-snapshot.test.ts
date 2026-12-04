import { commonApiFetch } from "@/services/api/common-api";
import { synchronizeDmUnreadSnapshot } from "@/services/dm-unread/dm-unread-snapshot";
import type { DmUnreadStore } from "@/services/dm-unread/dm-unread-store";

jest.mock("@/services/api/common-api", () => ({ commonApiFetch: jest.fn() }));

const fetchSnapshot = commonApiFetch as jest.Mock;
const applySnapshot = jest.fn();
const store = { applySnapshot } as unknown as DmUnreadStore;

const conversation = (
  waveId: string,
  overrides: Record<string, unknown> = {}
) => ({
  profile_id: "profile-1",
  wave_id: waveId,
  unread_count: 2,
  first_unread_drop_serial_no: 4,
  latest_drop_serial_no: 5,
  latest_read_serial_no: 3,
  version: 1,
  ...overrides,
});

const synchronize = () =>
  synchronizeDmUnreadSnapshot({
    expectedProfileId: "profile-1",
    isCurrentRequest: () => true,
    jwt: "jwt",
    startedAtSequence: 3,
    store,
  });

beforeEach(() => {
  fetchSnapshot.mockReset();
  applySnapshot.mockReset();
});

describe("synchronizeDmUnreadSnapshot", () => {
  it("skips a conversation it can't read and keeps the others", async () => {
    fetchSnapshot.mockResolvedValue({
      profile_id: "profile-1",
      count: 4,
      conversations: [
        conversation("wave-1"),
        conversation("wave-2", { unread_count: "2" }),
        null,
        conversation("wave-3"),
      ],
    });
    await expect(synchronize()).resolves.toBe("synchronized");
    expect(applySnapshot).toHaveBeenCalledWith(
      {
        profile_id: "profile-1",
        count: 4,
        conversations: [conversation("wave-1"), conversation("wave-3")],
      },
      3
    );
  });

  it.each([
    ["a missing profile", { count: 4, conversations: [] }],
    [
      "a count that isn't a number",
      { profile_id: "profile-1", count: "4", conversations: [] },
    ],
    [
      "conversations that aren't a list",
      { profile_id: "profile-1", count: 4, conversations: {} },
    ],
    ["no snapshot at all", null],
  ])("rejects the whole snapshot with %s", async (_case, response) => {
    fetchSnapshot.mockResolvedValue(response);
    await expect(synchronize()).resolves.toBe("retryable-failure");
    expect(applySnapshot).not.toHaveBeenCalled();
  });

  it("rejects another profile's snapshot", async () => {
    fetchSnapshot.mockResolvedValue({
      profile_id: "profile-2",
      count: 0,
      conversations: [],
    });
    await expect(synchronize()).resolves.toBe("retryable-failure");
    expect(applySnapshot).not.toHaveBeenCalled();
  });
});
