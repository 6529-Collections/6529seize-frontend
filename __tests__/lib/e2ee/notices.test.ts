import type { StoredMessage } from "@/lib/e2ee/records";
import {
  collapsibleSafetyNotice,
  deriveCommitNotices,
  noticeMessage,
  type CommitChange,
} from "@/lib/e2ee/engine/notices";
import { toE2eeMessage } from "@/lib/e2ee/engine/store";
import type { GroupMetadata } from "@/lib/e2ee/wasm-types";

const meta = (overrides: Partial<GroupMetadata> = {}): GroupMetadata => ({
  v: 1,
  g: `0x${"aa".repeat(32)}`,
  kind: "group",
  name: "Team",
  admins: ["alice"],
  created_by: "alice",
  history: "from_join",
  ...overrides,
});

const change = (overrides: Partial<CommitChange> = {}): CommitChange => ({
  committerProfileId: "alice",
  membersBefore: [
    { deviceKey: "a1", profileId: "alice" },
    { deviceKey: "b1", profileId: "bob" },
  ],
  added: [],
  removed: [],
  metadataBefore: meta(),
  metadataAfter: meta(),
  leaving: new Set(),
  creation: false,
  ...overrides,
});

describe("notices (contract 8.6)", () => {
  it("creation commit -> created", () => {
    expect(
      deriveCommitNotices(
        change({
          creation: true,
          membersBefore: [{ deviceKey: "a1", profileId: "alice" }],
          added: [
            { deviceKey: "b1", profileId: "bob" },
            { deviceKey: "a2", profileId: "alice" },
          ],
        })
      )
    ).toEqual([
      // The creator's other devices join with the chat: no device notice.
      { type: "created", actorProfileId: "alice", targetProfileIds: ["bob"] },
    ]);
  });

  it("new principals -> joined", () => {
    expect(
      deriveCommitNotices(
        change({ added: [{ deviceKey: "c1", profileId: "carol" }] })
      )
    ).toEqual([
      { type: "joined", actorProfileId: "alice", targetProfileIds: ["carol"] },
    ]);
  });

  it("removal by an admin -> removed, voluntary -> left", () => {
    expect(
      deriveCommitNotices(
        change({ removed: [{ deviceKey: "b1", profileId: "bob" }] })
      )
    ).toEqual([
      { type: "removed", actorProfileId: "alice", targetProfileIds: ["bob"] },
    ]);
    expect(
      deriveCommitNotices(
        change({
          removed: [{ deviceKey: "b1", profileId: "bob" }],
          leaving: new Set(["b1"]),
        })
      )
    ).toEqual([
      { type: "left", actorProfileId: "bob", targetProfileIds: ["bob"] },
    ]);
  });

  it("device changes of remaining principals", () => {
    expect(
      deriveCommitNotices(
        change({
          membersBefore: [
            { deviceKey: "a1", profileId: "alice" },
            { deviceKey: "b1", profileId: "bob" },
            { deviceKey: "b2", profileId: "bob" },
          ],
          added: [{ deviceKey: "b3", profileId: "bob" }],
          removed: [{ deviceKey: "b2", profileId: "bob" }],
        })
      )
    ).toEqual([
      {
        type: "device_added",
        actorProfileId: "alice",
        targetProfileIds: ["bob"],
      },
      {
        type: "device_removed",
        actorProfileId: "alice",
        targetProfileIds: ["bob"],
      },
    ]);
  });

  it("marks an added device not yet verified for its owner in its own notice", () => {
    const wallets = new Map([
      ["a2", "0xaaa"],
      ["b3", "0xbbb"],
    ]);
    expect(
      deriveCommitNotices(
        change({
          added: [
            { deviceKey: "a2", profileId: "alice" },
            { deviceKey: "b3", profileId: "bob" },
          ],
          addedWallets: wallets,
          unverifiedAdds: new Set(["b3"]),
        })
      )
    ).toEqual([
      {
        type: "device_added",
        actorProfileId: "alice",
        targetProfileIds: ["alice"],
        detail: "0xaaa",
      },
      {
        type: "device_added",
        actorProfileId: "alice",
        targetProfileIds: ["bob"],
        detail: "0xbbb",
        unverified: true,
      },
    ]);
    // Verified for its owner: one plain notice, as before.
    expect(
      deriveCommitNotices(
        change({
          added: [{ deviceKey: "b3", profileId: "bob" }],
          addedWallets: wallets,
          unverifiedAdds: new Set(),
        })
      )
    ).toEqual([
      {
        type: "device_added",
        actorProfileId: "alice",
        targetProfileIds: ["bob"],
        detail: "0xbbb",
      },
    ]);
  });

  describe("names each added or removed device (D258)", () => {
    const deviceInfo = new Map([
      ["a2", { label: "Chrome on Windows", platform: "web" }],
      ["a3", { label: "6529 app on iPhone", platform: "phone" }],
      ["b2", { label: "Safari on Mac", platform: "web" }],
      ["b3", { label: "6529 Desktop on Mac", platform: "desktop" }],
    ]);
    const members = [
      { deviceKey: "a1", profileId: "alice" },
      { deviceKey: "b1", profileId: "bob" },
      { deviceKey: "b2", profileId: "bob" },
    ];

    it("one notice per owner, each naming its devices in commit order", () => {
      expect(
        deriveCommitNotices(
          change({
            membersBefore: members,
            added: [
              { deviceKey: "a2", profileId: "alice" },
              { deviceKey: "b3", profileId: "bob" },
              { deviceKey: "a3", profileId: "alice" },
            ],
            deviceInfo,
          })
        )
      ).toEqual([
        {
          type: "device_added",
          actorProfileId: "alice",
          targetProfileIds: ["alice"],
          devices: [
            { label: "Chrome on Windows", platform: "web" },
            { label: "6529 app on iPhone", platform: "phone" },
          ],
        },
        {
          type: "device_added",
          actorProfileId: "alice",
          targetProfileIds: ["bob"],
          devices: [{ label: "6529 Desktop on Mac", platform: "desktop" }],
        },
      ]);
    });

    it("splits an owner's verified and unverified devices, with wallets", () => {
      expect(
        deriveCommitNotices(
          change({
            membersBefore: members,
            added: [
              { deviceKey: "a2", profileId: "alice" },
              { deviceKey: "a3", profileId: "alice" },
            ],
            addedWallets: new Map([
              ["a2", "0xaaa"],
              ["a3", "0xccc"],
            ]),
            unverifiedAdds: new Set(["a3"]),
            deviceInfo,
          })
        )
      ).toEqual([
        {
          type: "device_added",
          actorProfileId: "alice",
          targetProfileIds: ["alice"],
          detail: "0xaaa",
          devices: [{ label: "Chrome on Windows", platform: "web" }],
        },
        {
          type: "device_added",
          actorProfileId: "alice",
          targetProfileIds: ["alice"],
          detail: "0xccc",
          unverified: true,
          devices: [{ label: "6529 app on iPhone", platform: "phone" }],
        },
      ]);
    });

    it("names removed devices and marks unknown ones with empty strings", () => {
      expect(
        deriveCommitNotices(
          change({
            committerProfileId: "bob",
            membersBefore: [...members, { deviceKey: "b9", profileId: "bob" }],
            removed: [
              { deviceKey: "b2", profileId: "bob" },
              { deviceKey: "b9", profileId: "bob" },
            ],
            deviceInfo,
          })
        )
      ).toEqual([
        {
          type: "device_removed",
          actorProfileId: "bob",
          targetProfileIds: ["bob"],
          devices: [
            { label: "Safari on Mac", platform: "web" },
            { label: "", platform: "" },
          ],
        },
      ]);
    });

    it("gives no device notice for a member who joins or leaves", () => {
      expect(
        deriveCommitNotices(
          change({
            membersBefore: members,
            added: [
              { deviceKey: "c1", profileId: "carol" },
              { deviceKey: "c2", profileId: "carol" },
            ],
            removed: [
              { deviceKey: "b1", profileId: "bob" },
              { deviceKey: "b2", profileId: "bob" },
            ],
            deviceInfo,
          })
        ).map((notice) => notice.type)
      ).toEqual(["joined", "removed"]);
    });
  });

  it("rename and admin changes", () => {
    expect(
      deriveCommitNotices(
        change({
          metadataAfter: meta({ name: "New", admins: ["alice", "bob"] }),
        })
      )
    ).toEqual([
      {
        type: "renamed",
        actorProfileId: "alice",
        targetProfileIds: [],
        detail: "New",
      },
      {
        type: "admins_changed",
        actorProfileId: "alice",
        targetProfileIds: ["bob"],
        detail: "added",
      },
    ]);
    expect(
      deriveCommitNotices(
        change({ metadataBefore: meta({ admins: ["alice", "bob"] }) })
      )
    ).toEqual([
      {
        type: "admins_changed",
        actorProfileId: "alice",
        targetProfileIds: ["bob"],
        detail: "removed",
      },
    ]);
  });

  it("key-only commit -> safety code changed", () => {
    expect(deriveCommitNotices(change())).toEqual([
      {
        type: "safety_code_changed",
        actorProfileId: "alice",
        targetProfileIds: [],
      },
    ]);
  });

  it("builds notice messages and finds a collapsible safety notice", () => {
    const notice = noticeMessage({
      g: "g",
      seq: 7,
      index: 0,
      serverTs: 100,
      notice: {
        type: "safety_code_changed",
        actorProfileId: "alice",
        targetProfileIds: [],
      },
    });
    expect(notice).toMatchObject({
      id: "notice-7-0",
      kind: "notice",
      seq: 7,
      text: "",
    });
    expect(collapsibleSafetyNotice([notice])).toBe("notice-7-0");
    const other = { ...notice, kind: "message" } as StoredMessage;
    expect(collapsibleSafetyNotice([notice, other])).toBeNull();
    expect(collapsibleSafetyNotice([])).toBeNull();
  });

  it("restores a saved device notice keeping only string device fields", () => {
    const saved = noticeMessage({
      g: "g",
      seq: 3,
      index: 0,
      serverTs: 100,
      notice: {
        type: "device_added",
        actorProfileId: "alice",
        targetProfileIds: ["alice"],
        // As a restored backup could carry it.
        devices: [
          { label: "Chrome on Windows", platform: "web" },
          { label: 7, platform: null },
          "not a device",
          null,
        ] as unknown as { label: string; platform: string }[],
      },
    });
    expect(toE2eeMessage(saved).notice?.devices).toEqual([
      { label: "Chrome on Windows", platform: "web" },
      { label: "", platform: "" },
      { label: "", platform: "" },
      { label: "", platform: "" },
    ]);
    const notArray = {
      ...saved,
      notice: { ...saved.notice!, devices: "x" },
    } as unknown as StoredMessage;
    expect(toE2eeMessage(notArray).notice).not.toHaveProperty("devices");
  });
});
