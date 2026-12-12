import {
  createE2eeSignatureRejectedError,
  getE2eeErrorCode,
  isE2eeSignatureRejection,
} from "@/components/e2ee/e2eeErrors";
import {
  cleanNoticeDeviceLabel,
  formatSafetyCode,
  getConversationTitle,
  getE2eeIsoDateTime,
  getMessagePreview,
  getNoticeText,
  isDeviceNotice,
  isSecurityNotice,
  isUnpairedDm,
} from "@/components/e2ee/e2eeFormat";
import { getE2eeGrantOrigin } from "@/components/e2ee/e2eePlatform";
import {
  collectMentionIds,
  getActiveMentionQuery,
  splitMentions,
} from "@/components/e2ee/conversation/e2eeMentions";
import {
  E2EE_WAKE_MESSAGE_TYPES,
  signE2eeTypedData,
  subscribeE2eeWakes,
  verifyE2eeContractSignature,
} from "@/components/e2ee/useE2eeEngineDeps";
import { WsMessageType } from "@/helpers/Types";
import type { E2eeMessage } from "@/lib/e2ee/types";
import {
  ALICE_ID,
  BOB_ID,
  conversation,
  member,
  message,
  SELF_ID,
} from "./fakeE2eeEngine";

jest.mock("wagmi", () => ({
  usePublicClient: jest.fn(),
  useSignTypedData: jest.fn(),
}));
jest.mock("@/services/websocket/useWebSocket", () => ({
  useWebSocket: jest.fn(),
}));

const members = [
  member(SELF_ID, "me"),
  member(ALICE_ID, "alice"),
  member(BOB_ID, "bob"),
];
const typedData = {
  domain: { name: "6529 Encrypted Messages" },
  types: {},
  primaryType: "MlsDeviceGrant",
  message: {},
};

describe("engine deps", () => {
  it("passes the grant typed data to the wallet unchanged", async () => {
    const sign = jest.fn().mockResolvedValue("0xsig");
    await expect(signE2eeTypedData(sign as never, typedData)).resolves.toBe(
      "0xsig"
    );
    expect(sign).toHaveBeenCalledWith(typedData);
  });

  it("normalizes a wallet rejection", async () => {
    const sign = jest.fn().mockRejectedValue({
      name: "ContractFunctionExecutionError",
      cause: { name: "UserRejectedRequestError", code: 4001 },
    });
    const error: unknown = await signE2eeTypedData(
      sign as never,
      typedData
    ).catch((caught: unknown) => caught);
    expect(isE2eeSignatureRejection(error)).toBe(true);
    expect(getE2eeErrorCode(error)).toBe("E2EE_SIGNATURE_REJECTED");
  });

  it("subscribes to every E2EE wake type and forwards hints", () => {
    const unsubscribers = E2EE_WAKE_MESSAGE_TYPES.map(() => jest.fn());
    const handlers = new Map<string, (data: unknown) => void>();
    let index = 0;
    const subscribe = jest.fn(
      (type: string, handler: (data: unknown) => void) => {
        handlers.set(type, handler);
        const unsubscribe = unsubscribers[index]!;
        index += 1;
        return unsubscribe;
      }
    );
    const listener = jest.fn();
    const stop = subscribeE2eeWakes(subscribe as never, listener);
    expect([...handlers.keys()]).toEqual([
      WsMessageType.E2EE_GROUP_EVENT,
      WsMessageType.E2EE_WELCOME,
      WsMessageType.E2EE_DEVICE_ADDED,
      WsMessageType.E2EE_DEVICE_REVOKED,
      WsMessageType.E2EE_ROSTER_CHANGED,
      WsMessageType.E2EE_PQ_CHANGED,
    ]);
    handlers.get(WsMessageType.E2EE_GROUP_EVENT)?.({ group: "0x1", seq: 4 });
    expect(listener).toHaveBeenCalledWith({
      type: "E2EE_GROUP_EVENT",
      data: { group: "0x1", seq: 4 },
    });
    stop();
    for (const unsubscribe of unsubscribers) {
      expect(unsubscribe).toHaveBeenCalled();
    }
  });

  it("resumes identity reads on reconnect and removes lifecycle listeners on stop", () => {
    const listener = jest.fn();
    const stop = subscribeE2eeWakes(() => () => undefined, listener);
    window.dispatchEvent(new Event("online"));
    expect(listener).toHaveBeenCalledWith({
      type: "E2EE_LOOKUP_RESUME",
      data: null,
    });
    listener.mockClear();
    stop();
    window.dispatchEvent(new Event("online"));
    expect(listener).not.toHaveBeenCalled();
  });

  it("checks contract wallets on mainnet, or defers to the server without RPC", async () => {
    const client = { verifyHash: jest.fn().mockResolvedValue(true) };
    await expect(
      verifyE2eeContractSignature(client as never, "0xsafe", "0xhash", "0x")
    ).resolves.toBe(true);
    expect(client.verifyHash).toHaveBeenCalledWith({
      address: "0xsafe",
      hash: "0xhash",
      signature: "0x",
    });
    await expect(
      verifyE2eeContractSignature(undefined, "0xsafe", "0xhash", "0x")
    ).rejects.toThrow("E2EE_NO_RPC");
  });

  it("uses the desktop origin label in the desktop app", () => {
    expect(getE2eeGrantOrigin("desktop")).toBe("6529 Desktop");
    expect(getE2eeGrantOrigin("web")).toBe(globalThis.location.host);
  });

  it("builds a normalized rejection error", () => {
    const error = createE2eeSignatureRejectedError(new Error("denied"));
    expect(error.name).toBe("UserRejectedRequestError");
    expect(isE2eeSignatureRejection(error)).toBe(true);
  });
});

describe("format helpers", () => {
  it("titles groups by name and DMs by the other person", () => {
    expect(getConversationTitle("en-US", conversation(), SELF_ID)).toBe(
      "Collectors"
    );
    expect(
      getConversationTitle(
        "en-US",
        conversation({ kind: "dm", name: null, members: members.slice(0, 2) }),
        SELF_ID
      )
    ).toBe("alice");
    expect(
      getConversationTitle("en-US", conversation({ name: null }), SELF_ID)
    ).toBe("alice and bob");
  });

  it("titles a DM holding someone else by its members, not one person", () => {
    const crowded = conversation({
      kind: "dm",
      name: null,
      admins: [SELF_ID, ALICE_ID],
    });
    expect(isUnpairedDm(crowded, SELF_ID)).toBe(true);
    expect(getConversationTitle("en-US", crowded, SELF_ID)).toBe(
      "alice and bob"
    );
    const alone = conversation({
      kind: "dm",
      name: null,
      members: members.slice(0, 1),
    });
    expect(isUnpairedDm(alone, SELF_ID)).toBe(false);
    expect(isUnpairedDm(conversation(), SELF_ID)).toBe(false);
    expect(getConversationTitle("en-US", alone, SELF_ID)).toBe(
      "Unknown member"
    );
  });

  it("describes notices with names", () => {
    const notice = (
      type: "removed" | "renamed" | "safety_code_changed",
      detail?: string
    ) =>
      message({
        id: type,
        kind: "notice",
        notice: {
          type,
          actorProfileId: ALICE_ID,
          targetProfileIds: type === "removed" ? [BOB_ID] : [],
          ...(detail === undefined ? {} : { detail }),
        },
      });
    expect(getNoticeText("en-US", notice("removed"), members, SELF_ID)).toBe(
      "alice removed bob"
    );
    expect(
      getNoticeText("en-US", notice("renamed", "Owls"), members, SELF_ID)
    ).toBe("alice renamed the chat to “Owls”");
    expect(
      getNoticeText("en-US", notice("safety_code_changed"), members, SELF_ID)
    ).toBe("The safety code changed");
  });

  it("names who added a device not yet verified for its owner", () => {
    const wallet = "0x1111111111111111111111111111111111111111";
    const added = (actor: string | null, owner: string, detail?: string) =>
      message({
        id: `added-${actor}-${owner}`,
        kind: "notice",
        notice: {
          type: "device_added",
          actorProfileId: actor,
          targetProfileIds: [owner],
          unverified: true,
          ...(detail === undefined ? {} : { detail }),
        },
      });
    // alice (the committer) added a device of bob's.
    expect(
      getNoticeText("en-US", added(ALICE_ID, BOB_ID, wallet), members, SELF_ID)
    ).toMatch(
      /^alice added a device signed by wallet 0x1111…1111, which isn’t verified for bob on this device$/u
    );
    expect(
      getNoticeText("en-US", added(ALICE_ID, SELF_ID), members, SELF_ID)
    ).toBe("alice added a device that isn’t verified for you on this device");
    // A verified add keeps naming the device's owner.
    expect(
      getNoticeText(
        "en-US",
        message({
          id: "verified-add",
          kind: "notice",
          notice: {
            type: "device_added",
            actorProfileId: ALICE_ID,
            targetProfileIds: [BOB_ID],
          },
        }),
        members,
        SELF_ID
      )
    ).toBe("bob added a device");
  });

  describe("device notices that name their devices (D258)", () => {
    const wallet = "0x1111111111111111111111111111111111111111";
    const deviceNotice = (
      notice: Partial<NonNullable<E2eeMessage["notice"]>> &
        Pick<NonNullable<E2eeMessage["notice"]>, "type">
    ) =>
      message({
        id: `device-${notice.type}`,
        kind: "notice",
        notice: {
          actorProfileId: ALICE_ID,
          targetProfileIds: [ALICE_ID],
          ...notice,
        },
      });
    const text = (notice: E2eeMessage) =>
      getNoticeText("en-US", notice, members, SELF_ID);
    // Each device name is quoted and sits between isolates, so its
    // direction stays its own.
    const FSI = String.fromCodePoint(0x2068);
    const PDI = String.fromCodePoint(0x2069);
    const iso = (label: string) => `“${FSI}${label}${PDI}”`;

    it("names one added device, and you for your own", () => {
      expect(
        text(
          deviceNotice({
            type: "device_added",
            devices: [{ label: "Chrome on Windows", platform: "web" }],
          })
        )
      ).toBe(`alice added a new device: ${iso("Chrome on Windows")}`);
      expect(
        text(
          deviceNotice({
            type: "device_added",
            actorProfileId: SELF_ID,
            targetProfileIds: [SELF_ID],
            devices: [{ label: "6529 app on iPhone", platform: "phone" }],
          })
        )
      ).toBe(`You added a new device: ${iso("6529 app on iPhone")}`);
    });

    it("counts and lists several devices, with the signing wallet", () => {
      expect(
        text(
          deviceNotice({
            type: "device_added",
            detail: wallet,
            devices: [
              { label: "Chrome on Windows", platform: "web" },
              { label: "Safari on Mac", platform: "web" },
            ],
          })
        )
      ).toBe(
        `alice added 2 new devices: ${iso("Chrome on Windows")} and ${iso("Safari on Mac")}. Wallet 0x1111…1111 signed them`
      );
      expect(
        text(
          deviceNotice({
            type: "device_added",
            detail: wallet,
            devices: [{ label: "Chrome on Windows", platform: "web" }],
          })
        )
      ).toBe(
        `alice added a new device: ${iso("Chrome on Windows")}. Wallet 0x1111…1111 signed it`
      );
    });

    it("says when the new device isn't verified for its owner here", () => {
      expect(
        text(
          deviceNotice({
            type: "device_added",
            targetProfileIds: [BOB_ID],
            unverified: true,
            detail: wallet,
            devices: [{ label: "Firefox on Linux", platform: "web" }],
          })
        )
      ).toBe(
        `alice added a new device for bob: ${iso("Firefox on Linux")}. Wallet 0x1111…1111 signed it, and that wallet isn’t verified for bob on this device`
      );
      expect(
        text(
          deviceNotice({
            type: "device_added",
            targetProfileIds: [SELF_ID],
            unverified: true,
            devices: [{ label: "Firefox on Linux", platform: "web" }],
          })
        )
      ).toBe(
        `alice added a new device for you: ${iso("Firefox on Linux")}. It isn’t verified for you on this device`
      );
      // Added by its owner: the sentence needs no "for".
      expect(
        text(
          deviceNotice({
            type: "device_added",
            unverified: true,
            detail: wallet,
            devices: [{ label: "Firefox on Linux", platform: "web" }],
          })
        )
      ).toBe(
        `alice added a new device: ${iso("Firefox on Linux")}. Wallet 0x1111…1111 signed it, and that wallet isn’t verified for alice on this device`
      );
      expect(
        text(
          deviceNotice({
            type: "device_added",
            targetProfileIds: [BOB_ID],
            unverified: true,
            devices: [
              { label: "A", platform: "web" },
              { label: "B", platform: "web" },
            ],
          })
        )
      ).toBe(
        `alice added 2 new devices for bob: ${iso("A")} and ${iso("B")}. They aren’t verified for bob on this device`
      );
      // The owner's own add without a wallet puts the devices first too.
      expect(
        text(
          deviceNotice({
            type: "device_added",
            unverified: true,
            devices: [{ label: "A", platform: "web" }],
          })
        )
      ).toBe(
        `alice added a new device: ${iso("A")}. It isn’t verified for alice on this device`
      );
      expect(
        text(
          deviceNotice({
            type: "device_added",
            targetProfileIds: [BOB_ID],
            unverified: true,
            detail: wallet,
            devices: [
              { label: "A", platform: "web" },
              { label: "B", platform: "web" },
            ],
          })
        )
      ).toBe(
        `alice added 2 new devices for bob: ${iso("A")} and ${iso("B")}. Wallet 0x1111…1111 signed them, and that wallet isn’t verified for bob on this device`
      );
      // No known actor: "Someone".
      expect(
        text(
          deviceNotice({
            type: "device_added",
            actorProfileId: null,
            targetProfileIds: [BOB_ID],
            unverified: true,
            devices: [{ label: "A", platform: "web" }],
          })
        )
      ).toBe(
        `Someone added a new device for bob: ${iso("A")}. It isn’t verified for bob on this device`
      );
    });

    it("names removed devices", () => {
      expect(
        text(
          deviceNotice({
            type: "device_removed",
            devices: [{ label: "Chrome on Windows", platform: "web" }],
          })
        )
      ).toBe(`alice removed a device: ${iso("Chrome on Windows")}`);
      expect(
        text(
          deviceNotice({
            type: "device_removed",
            actorProfileId: SELF_ID,
            targetProfileIds: [SELF_ID],
            devices: [
              { label: "Chrome on Windows", platform: "web" },
              { label: "", platform: "desktop" },
            ],
          })
        )
      ).toBe(
        `You removed 2 devices: ${iso("Chrome on Windows")} and 6529 Desktop`
      );
    });

    it("falls back to the platform, then to an unnamed device", () => {
      expect(
        text(
          deviceNotice({
            type: "device_added",
            devices: [
              { label: "  ", platform: "phone" },
              { label: "", platform: "" },
            ],
          })
        )
      ).toBe("alice added 2 new devices: 6529 app and unnamed device");
    });

    it("keeps a device name from reordering or breaking the sentence", () => {
      const rlo = String.fromCodePoint(0x202e);
      const lineSeparator = String.fromCodePoint(0x2028);
      const newline = String.fromCodePoint(0x0a);
      const tab = String.fromCodePoint(0x09);
      expect(
        cleanNoticeDeviceLabel(
          `Chrome${rlo} on${newline}${lineSeparator}Windows${tab}`
        )
      ).toBe("Chrome on Windows");
      expect(cleanNoticeDeviceLabel("x".repeat(80))).toHaveLength(48);
      expect(
        text(
          deviceNotice({
            type: "device_added",
            devices: [{ label: `Evil${rlo}swodniW`, platform: "web" }],
          })
        )
      ).toBe(`alice added a new device: ${iso("Evil swodniW")}`);
    });

    it("cuts long names by visible character and isolates right-to-left names", () => {
      const smile = String.fromCodePoint(0x1f600);
      // 47 letters and an emoji fill the 48 characters; nothing is split.
      expect(cleanNoticeDeviceLabel(`${"a".repeat(47)}${smile}xyz`)).toBe(
        `${"a".repeat(47)}${smile}`
      );
      // A flag is two code points but one visible character.
      const flag = String.fromCodePoint(0x1f1ef, 0x1f1f5);
      expect(cleanNoticeDeviceLabel(`${"a".repeat(47)}${flag}xyz`)).toBe(
        `${"a".repeat(47)}${flag}`
      );
      const hebrew = String.fromCodePoint(0x5d3, 0x5e4, 0x5d3, 0x5e4, 0x5df);
      expect(
        text(
          deviceNotice({
            type: "device_added",
            detail: wallet,
            devices: [{ label: hebrew, platform: "web" }],
          })
        )
      ).toBe(
        `alice added a new device: ${iso(hebrew)}. Wallet 0x1111…1111 signed it`
      );
    });

    it("words post-quantum key changes, yours and others'", () => {
      const keys = (owner: string, detail: string) =>
        text(
          deviceNotice({
            type: "security_keys_changed",
            actorProfileId: owner,
            targetProfileIds: [owner],
            detail,
          })
        );
      expect(keys(ALICE_ID, "enrolled")).toBe(
        "alice turned on post-quantum protection"
      );
      expect(keys(SELF_ID, "enrolled")).toBe(
        "You turned on post-quantum protection"
      );
      expect(keys(ALICE_ID, "replaced")).toBe(
        "alice’s post-quantum protection changed. Ask alice in person or in another app if they set it up again. Accept only if they did."
      );
      expect(keys(SELF_ID, "replaced")).toBe(
        "Your post-quantum protection changed. Accept only if you set it up again on another device."
      );
      expect(
        isSecurityNotice(deviceNotice({ type: "security_keys_changed" }))
      ).toBe(true);
      expect(
        isDeviceNotice(deviceNotice({ type: "security_keys_changed" }))
      ).toBe(false);
      expect(isSecurityNotice(deviceNotice({ type: "device_removed" }))).toBe(
        true
      );
      expect(isSecurityNotice(deviceNotice({ type: "renamed" }))).toBe(false);
    });

    it("never crashes on a platform that names a built-in property", () => {
      for (const platform of ["constructor", "toString", "__proto__"]) {
        expect(
          text(
            deviceNotice({
              type: "device_added",
              devices: [{ label: "", platform }],
            })
          )
        ).toBe("alice added a new device: unnamed device");
      }
    });

    it("drops characters that render as nothing, keeping emoji joiners", () => {
      const zeroWidthSpace = String.fromCodePoint(0x200b);
      const wordJoiner = String.fromCodePoint(0x2060);
      const byteOrderMark = String.fromCodePoint(0xfeff);
      const softHyphen = String.fromCodePoint(0xad);
      const tag = String.fromCodePoint(0xe0041);
      expect(
        cleanNoticeDeviceLabel(
          `Chr${zeroWidthSpace}ome${wordJoiner} on${softHyphen} Win${byteOrderMark}dows${tag}`
        )
      ).toBe("Chrome on Windows");
      const family = String.fromCodePoint(
        0x1f468,
        0x200d,
        0x1f469,
        0x200d,
        0x1f467
      );
      expect(cleanNoticeDeviceLabel(`${family} laptop`)).toBe(
        `${family} laptop`
      );
      // Nothing visible left: the platform names the device.
      expect(
        text(
          deviceNotice({
            type: "device_removed",
            devices: [{ label: `${zeroWidthSpace}${tag}`, platform: "phone" }],
          })
        )
      ).toBe("alice removed a device: 6529 app");
    });

    it("keeps stacked combining marks and long names within bounds", () => {
      const strike = String.fromCodePoint(0x336);
      const heavy = `a${strike.repeat(300)}`.repeat(48);
      const cleaned = cleanNoticeDeviceLabel(heavy);
      // At most three marks on a letter, and never more than 160 units.
      expect(cleaned.startsWith(`a${strike.repeat(3)}a`)).toBe(true);
      expect(cleaned.length).toBeLessThanOrEqual(160);
      // Accents and keycaps keep their marks.
      const keycap = `1${String.fromCodePoint(0xfe0f, 0x20e3)}`;
      expect(
        cleanNoticeDeviceLabel(`Cafe${String.fromCodePoint(0x301)} ${keycap}`)
      ).toBe(`Cafe${String.fromCodePoint(0x301)} ${keycap}`);
    });

    it("treats a blank-looking name as no name, and quotes a fake time", () => {
      const brailleBlank = String.fromCodePoint(0x2800);
      expect(
        text(
          deviceNotice({
            type: "device_added",
            devices: [{ label: brailleBlank.repeat(10), platform: "web" }],
          })
        )
      ).toBe("alice added a new device: Browser");
      expect(
        text(
          deviceNotice({
            type: "device_added",
            devices: [
              { label: "Chrome on Windows · 2 Jan, 09:14", platform: "web" },
            ],
          })
        )
      ).toBe(
        `alice added a new device: ${iso("Chrome on Windows · 2 Jan, 09:14")}`
      );
    });

    it("keeps a name inside its quotes", () => {
      expect(
        text(
          deviceNotice({
            type: "device_added",
            devices: [{ label: "Phone” and “Safari on Mac", platform: "web" }],
          })
        )
      ).toBe(`alice added a new device: ${iso("Phone and Safari on Mac")}`);
      expect(cleanNoticeDeviceLabel("«Mac». Wallet „x“ 「y」")).toBe(
        "Mac. Wallet x y"
      );
      expect(cleanNoticeDeviceLabel("Bob’s iPhone")).toBe("Bob's iPhone");
    });

    it("lists five names and counts the rest", () => {
      const devices = Array.from({ length: 7 }, (_, index) => ({
        label: `D${index + 1}`,
        platform: "web",
      }));
      expect(text(deviceNotice({ type: "device_added", devices }))).toBe(
        `alice added 7 new devices: ${["D1", "D2", "D3", "D4", "D5"]
          .map(iso)
          .join(", ")}, and 2 more devices`
      );
    });

    it("gives a machine-readable time only when it is in range", () => {
      expect(getE2eeIsoDateTime(Date.UTC(2026, 11, 6, 19, 52))).toBe(
        "2026-12-06T19:52:00.000Z"
      );
      expect(getE2eeIsoDateTime(1e20)).toBeUndefined();
      expect(getE2eeIsoDateTime(Number.NaN)).toBeUndefined();
    });

    it("removes marks that only look like quotes", () => {
      expect(
        text(
          deviceNotice({
            type: "device_added",
            devices: [{ label: "Phone❞ and ❝Safari on Mac", platform: "web" }],
          })
        )
      ).toBe(`alice added a new device: ${iso("Phone and Safari on Mac")}`);
      expect(cleanNoticeDeviceLabel("a″b ʺc ｢d｣ ⹂e〃 ❛f❜")).toBe("ab c d e f");
      const ornament = String.fromCodePoint(0x1f677);
      expect(cleanNoticeDeviceLabel(`${ornament}Mac${ornament}`)).toBe("Mac");
      expect(cleanNoticeDeviceLabel("❠Mac❞ ❟x❟")).toBe("Mac x");
      expect(cleanNoticeDeviceLabel("Phoneˮ and ˮSafari ˝a˝ ״b״")).toBe(
        "Phone and Safari a b"
      );
    });

    it("treats marks or joiners with nothing to sit on as no name", () => {
      const joiner = String.fromCodePoint(0x200d);
      const acute = String.fromCodePoint(0x301);
      const enclosingCircle = String.fromCodePoint(0x20dd);
      for (const label of [joiner.repeat(3), acute.repeat(10)]) {
        expect(
          text(
            deviceNotice({
              type: "device_added",
              devices: [{ label, platform: "desktop" }],
            })
          )
        ).toBe("alice added a new device: 6529 Desktop");
      }
      // A leading mark would draw over the opening quote.
      expect(cleanNoticeDeviceLabel(`${enclosingCircle}Mac`)).toBe("Mac");
    });

    it("looks at no more than the start of a huge name", () => {
      // Past the cap only "Mac" is visible: the line names the platform.
      const zeroWidthSpace = String.fromCodePoint(0x200b);
      expect(
        text(
          deviceNotice({
            type: "device_added",
            devices: [
              { label: `${zeroWidthSpace.repeat(2048)}Mac`, platform: "web" },
            ],
          })
        )
      ).toBe("alice added a new device: Browser");
    });

    it("keeps names that start with emoji, digits, signs or other scripts", () => {
      const names = [
        String.fromCodePoint(0x2764, 0xfe0f) + " phone",
        String.fromCodePoint(0x31, 0xfe0f, 0x20e3) + " laptop",
        "2nd laptop",
        "(work) Mac",
        "#1 Mac",
        String.fromCodePoint(0x92e, 0x947, 0x930, 0x93e) + " Mac",
        String.fromCodePoint(0xe42, 0xe17, 0xe23) + " phone",
        String.fromCodePoint(0xd55c, 0xae00) + " PC",
        String.fromCodePoint(0x645, 0x627, 0x643) + " PC",
      ];
      for (const name of names) {
        expect(cleanNoticeDeviceLabel(name)).toBe(name);
      }
    });

    it("tells device notices apart from other notices and messages", () => {
      expect(isDeviceNotice(deviceNotice({ type: "device_added" }))).toBe(true);
      expect(isDeviceNotice(deviceNotice({ type: "device_removed" }))).toBe(
        true
      );
      expect(isDeviceNotice(deviceNotice({ type: "joined" }))).toBe(false);
      expect(isDeviceNotice(message({ id: "m" }))).toBe(false);
    });
  });

  it("previews undecryptable, deleted and attachment-only messages", () => {
    expect(
      getMessagePreview(
        "en-US",
        message({ id: "a", undecryptable: true }),
        members,
        SELF_ID
      )
    ).toBe("Couldn’t decrypt");
    expect(
      getMessagePreview(
        "en-US",
        message({ id: "b", deleted: true }),
        members,
        SELF_ID
      )
    ).toBe("Message deleted");
    expect(
      getMessagePreview(
        "en-US",
        message({
          id: "c",
          attachments: [
            { blob: "0x1", mime: "image/png", size: 1, name: "a.png" },
          ],
        }),
        members,
        SELF_ID
      )
    ).toBe("Attachment");
  });

  it("shows the safety code as four groups of four", () => {
    expect(formatSafetyCode("ABCD ef01 2345 6789")).toEqual([
      "abcd",
      "ef01",
      "2345",
      "6789",
    ]);
  });
});

describe("mentions", () => {
  it("highlights only mentioned members", () => {
    const segments = splitMentions("hi @alice and @carol", members, [ALICE_ID]);
    expect(segments).toEqual([
      { kind: "text", start: 0, value: "hi " },
      { kind: "mention", start: 3, value: "@alice", profileId: ALICE_ID },
      { kind: "text", start: 9, value: " and @carol" },
    ]);
  });

  it("collects mentioned profile ids from text", () => {
    expect(collectMentionIds("@alice @bob @alice @nobody", members)).toEqual([
      ALICE_ID,
      BOB_ID,
    ]);
  });

  it("finds the query being typed at the caret", () => {
    expect(getActiveMentionQuery("hey @al", 7)).toEqual({
      start: 4,
      query: "al",
    });
    expect(getActiveMentionQuery("mail@al", 7)).toBeNull();
    expect(getActiveMentionQuery("@alice done", 11)).toBeNull();
  });
});
