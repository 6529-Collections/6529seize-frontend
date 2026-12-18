import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  classifyDevices,
  type EncryptedDeviceInput,
} from "@/components/preferences/devices-security/classifyDevices";
import DevicesSecuritySettings from "@/components/preferences/devices-security/DevicesSecuritySettings";
import type { useSecurityDevices } from "@/components/preferences/devices-security/useSecurityDevices";
import type { ApiDeviceGrant } from "@/generated/models/ApiDeviceGrant";

const NOW = Date.UTC(2026, 10, 9, 15, 0);
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const WALLET = "0xabcdefabcdefabcdefabcdefabcdefabcdefabcd";

type SecurityDevicesState = ReturnType<typeof useSecurityDevices>;

let mockState: SecurityDevicesState;
jest.mock(
  "@/components/preferences/devices-security/useSecurityDevices",
  () => ({
    ...jest.requireActual(
      "@/components/preferences/devices-security/useSecurityDevices"
    ),
    useSecurityDevices: () => mockState,
  })
);
jest.mock("@/components/preferences/devices-security/BackupCard", () => ({
  BackupCard: () => null,
}));
let mockAnnounced = new Set<string>();
let mockBackupSnapshot: { phase: string } | null = null;
jest.mock("@/hooks/e2ee/useE2eeBackup", () => ({
  useE2eeBackup: () => ({ manager: null, snapshot: mockBackupSnapshot }),
}));
jest.mock("@/components/e2ee/devices/E2eeNewDeviceNotice", () => ({
  E2eeNewDeviceNotice: () => null,
}));
jest.mock(
  "@/components/preferences/devices-security/SigningDeviceNotices",
  () => ({ SigningDeviceNotices: () => null })
);
// The devices the new-device alert announces, by encrypted-DMs device key.
jest.mock(
  "@/components/preferences/devices-security/useAnnouncedDevices",
  () => ({
    useAnnouncedDevices:
      () =>
      (device: { readonly encryptedDevice: { deviceKey: string } | null }) =>
        device.encryptedDevice !== null &&
        mockAnnounced.has(device.encryptedDevice.deviceKey),
  })
);
let mockDeviceSecurity = { proof: "on", canEnableEncryption: false };
jest.mock("@/components/device-signing/DeviceSecurityStatus", () => ({
  useDeviceSecurityState: () => mockDeviceSecurity,
}));

const grant = (id: string, patch: Partial<ApiDeviceGrant> = {}) =>
  ({
    id,
    wallet: WALLET,
    key_type: "ed25519",
    device_key: `0x${id.padStart(64, "0")}`,
    scopes: ["post"],
    device_label: "Brave on Windows",
    domain: "6529.io",
    issued_at: NOW - 10 * DAY,
    created_at: NOW - 10 * DAY,
    expires_at: NOW + 170 * DAY,
    revoked_at: null,
    last_used_at: null,
    ...patch,
  }) as ApiDeviceGrant;

const encrypted = (
  deviceKey: string,
  patch: Partial<EncryptedDeviceInput> = {}
): EncryptedDeviceInput => ({
  deviceKey,
  label: "Brave on Windows",
  platform: "web",
  createdAt: NOW - 10 * DAY,
  lastSeenAt: null,
  expiresAt: NOW + 170 * DAY,
  revokedAt: null,
  isThisDevice: false,
  verified: true,
  grantId: null,
  ...patch,
});

/** The owner's Nov 9 state: this browser set up again after a wipe. */
const ownerDevices = () =>
  classifyDevices({
    grants: [
      grant("this", { created_at: NOW - 2 * HOUR }),
      grant("earlier", { created_at: NOW - DAY, last_used_at: NOW - 3 * HOUR }),
      grant("revoked", {
        device_label: "Chrome on Windows",
        revoked_at: NOW - HOUR,
      }),
    ],
    encryptedDevices: [
      encrypted("e-this", {
        grantId: "this",
        isThisDevice: true,
        createdAt: NOW - 2 * HOUR,
      }),
      encrypted("e-earlier", { grantId: "earlier", createdAt: NOW - DAY }),
      encrypted("phone", {
        label: "6529 app on iPhone",
        platform: "phone",
        lastSeenAt: NOW - HOUR,
      }),
    ],
    ownSigningKeys: [],
    now: NOW,
  });

const state = (
  patch: Partial<SecurityDevicesState> = {}
): SecurityDevicesState => ({
  ...ownerDevices(),
  proxy: false,
  loading: false,
  failed: false,
  retry: jest.fn(),
  localKeysUnreadable: false,
  ownDeviceKnown: true,
  ownDeviceUnreadable: false,
  canRevoke: () => true,
  revokeBlocker: () => null,
  revoke: jest.fn(async () => undefined),
  leftoverLocalData: null,
  removeLeftoverLocalData: jest.fn(async () => true),
  canRename: () => true,
  rename: jest.fn(async () => undefined),
  signsRevocations: true,
  approvalFor: () => null,
  engine: null,
  ...patch,
});

async function chooseDeviceAction(
  device: string,
  name: string,
  scope?: HTMLElement
) {
  const user = userEvent.setup();
  const row = scope ? within(scope) : screen;
  await user.click(
    row.getByRole("button", { name: `More actions for ${device}` })
  );
  await user.click(await screen.findByRole("menuitem", { name }));
}

describe("DevicesSecuritySettings", () => {
  beforeEach(() => {
    mockState = state();
    mockDeviceSecurity = { proof: "on", canEnableEncryption: false };
    mockAnnounced = new Set();
  });

  it("marks a device the new-device alert announces as New", () => {
    mockAnnounced = new Set(["phone"]);
    render(<DevicesSecuritySettings />);
    const others = screen.getByRole("list", { name: "Other devices · 1" });
    expect(within(others).getByText("New")).toBeVisible();
    const earlier = screen.getByRole("list", {
      name: "Earlier setups of this browser · 1",
    });
    expect(within(earlier).queryByText("New")).not.toBeInTheDocument();
  });

  it.each([
    ["this browser", "Rename this device", "Revoke this browser"],
    [
      "6529 app on iPhone",
      "Rename 6529 app on iPhone",
      "Revoke 6529 app on iPhone",
    ],
    ["Brave on Windows", "Rename Brave on Windows", "Revoke Brave on Windows"],
  ])(
    "offers Rename then Revoke in the menu for %s",
    async (device, rename, revoke) => {
      const user = userEvent.setup();
      render(<DevicesSecuritySettings />);
      expect(
        screen.queryByRole("button", { name: /^(Rename|Revoke) / })
      ).toBeNull();
      const trigger = screen.getByRole("button", {
        name: `More actions for ${device}`,
      });
      await user.click(trigger);
      const items = await screen.findAllByRole("menuitem");
      expect(items.map((item) => item.textContent)).toEqual([
        "Rename",
        "Revoke",
      ]);
      expect(items[0]).toHaveAccessibleName(rename);
      expect(items[1]).toHaveAccessibleName(revoke);
      await user.keyboard("{Escape}");
      await waitFor(() => expect(trigger).toHaveFocus());
      expect(screen.queryByRole("menu")).toBeNull();
      expect(mockState.revoke).not.toHaveBeenCalled();
      expect(mockState.rename).not.toHaveBeenCalled();
    }
  );

  it("offers only Revoke without rename permission and hides an empty menu", async () => {
    mockState = state({ canRename: () => false });
    const view = render(<DevicesSecuritySettings />);
    const user = userEvent.setup();
    await user.click(
      screen.getByRole("button", { name: "More actions for this browser" })
    );
    expect(await screen.findByRole("menuitem")).toHaveTextContent(/^Revoke$/);
    await user.keyboard("{Escape}");
    mockState = state({ canRename: () => false, canRevoke: () => false });
    view.rerender(<DevicesSecuritySettings />);
    expect(screen.queryByRole("button", { name: /^More actions/ })).toBeNull();
  });

  it("pins this browser and groups the rest", () => {
    render(<DevicesSecuritySettings />);
    const thisDevice = screen.getByRole("region", { name: "Brave on Windows" });
    expect(within(thisDevice).getByText("This device")).toBeVisible();
    expect(within(thisDevice).getByText("Signed posts")).toBeVisible();
    expect(within(thisDevice).getByText("Encrypted DMs")).toBeVisible();
    expect(within(thisDevice).getByText("Active now")).toBeVisible();
    expect(
      within(thisDevice).getByText(/^Expires \w{3} \d{1,2}, 2027$/)
    ).toBeVisible();
    expect(
      within(thisDevice).getByText(/^Wallet 0x[0-9a-fA-F]{4}…/)
    ).toBeVisible();

    const others = screen.getByRole("list", { name: "Other devices · 1" });
    expect(within(others).getByText("6529 app on iPhone")).toBeVisible();
    expect(within(others).getByText("Signed posts off")).toBeVisible();

    const earlier = screen.getByRole("list", {
      name: "Earlier setups of this browser · 1",
    });
    expect(
      within(earlier).getAllByRole("button", {
        name: "More actions for Brave on Windows",
      })
    ).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Clean up…" })).toBeVisible();
  });

  it("keeps ended permissions collapsed in one line", () => {
    render(<DevicesSecuritySettings />);
    const history = screen.getByRole("button", {
      name: "Revoked or expired in the last 30 days · 1",
    });
    expect(history).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText(/^Chrome on Windows/)).toBeNull();
    fireEvent.click(history);
    expect(history).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText(/^Chrome on Windows/)).toBeVisible();
    expect(screen.getByText(/Revoked \w{3} \d{1,2}, 2026$/)).toBeVisible();
  });

  it("revokes another device after a confirmation that says what stops", async () => {
    render(<DevicesSecuritySettings />);
    await chooseDeviceAction("6529 app on iPhone", "Revoke 6529 app on iPhone");
    const dialog = await screen.findByRole("dialog", {
      name: "Revoke 6529 app on iPhone?",
    });
    expect(dialog).toHaveTextContent("It will stop receiving encrypted DMs.");
    expect(dialog).toHaveTextContent(
      "Posts it already signed stay verifiable."
    );
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Revoke device" })
    );
    await waitFor(() =>
      expect(mockState.revoke).toHaveBeenCalledWith(
        expect.objectContaining({ id: "phone" })
      )
    );
    expect(
      await screen.findByText("6529 app on iPhone revoked.")
    ).toBeInTheDocument();
  });

  describe("revoking this browser without its engine", () => {
    const openThisBrowserRevoke = async () => {
      const view = render(<DevicesSecuritySettings />);
      const thisDevice = screen.getByRole("region", { name: "Laptop" });
      await chooseDeviceAction(
        "this browser",
        "Revoke this browser",
        thisDevice
      );
      return {
        dialog: await screen.findByRole("dialog", {
          name: "Revoke this browser?",
        }),
        rerender: () => view.rerender(<DevicesSecuritySettings />),
      };
    };

    it("warns that its chats are deleted when the encrypted device is the one stored here", async () => {
      // No engine and no readable signing key: the stored device key alone
      // makes this row this browser.
      mockState = state(
        classifyDevices({
          grants: [grant("laptop", { device_label: "Laptop" })],
          encryptedDevices: [
            encrypted("e-laptop", { grantId: "laptop", label: "Laptop" }),
          ],
          ownSigningKeys: [],
          ownEncryptedDeviceKey: "e-laptop",
          now: NOW,
        })
      );
      const { dialog } = await openThisBrowserRevoke();
      expect(dialog).toHaveTextContent(
        "the encrypted chats saved here are deleted"
      );
    });

    it("says another device keeps its chats when only the signing key is this browser's", async () => {
      mockState = state(
        classifyDevices({
          grants: [grant("laptop", { device_label: "Laptop" })],
          encryptedDevices: [
            encrypted("e-other", { grantId: "laptop", label: "Laptop" }),
          ],
          ownSigningKeys: [`0x${"laptop".padStart(64, "0")}`],
          ownEncryptedDeviceKey: "e-mine",
          now: NOW,
        })
      );
      const { dialog } = await openThisBrowserRevoke();
      expect(dialog).not.toHaveTextContent(
        "the encrypted chats saved here are deleted"
      );
      expect(dialog).toHaveTextContent(
        "Its encrypted DMs are on another device, not this browser"
      );
    });

    it("asks again when the stored key shows the encrypted device is this browser's after all", async () => {
      // The signing key pins the row before the stored key loads, so the
      // dialog first says the chats are on another device.
      const listed = (ownEncryptedDeviceKey: string | null) =>
        classifyDevices({
          grants: [grant("laptop", { device_label: "Laptop" })],
          encryptedDevices: [
            encrypted("e-laptop", { grantId: "laptop", label: "Laptop" }),
          ],
          ownSigningKeys: [`0x${"laptop".padStart(64, "0")}`],
          ownEncryptedDeviceKey,
          now: NOW,
        });
      const revoke = jest.fn(async () => undefined);
      mockState = state({ ...listed(null), revoke, signsRevocations: false });
      const { dialog, rerender } = await openThisBrowserRevoke();
      expect(dialog).toHaveTextContent(
        "Its encrypted DMs are on another device, not this browser"
      );
      mockState = state({
        ...listed("e-laptop"),
        revoke,
        signsRevocations: false,
      });
      rerender();
      await act(async () => {
        fireEvent.click(
          within(dialog).getByRole("button", { name: "Revoke this browser" })
        );
      });
      expect(revoke).not.toHaveBeenCalled();
      expect(within(dialog).getByRole("alert")).toHaveTextContent(
        "This device changed while this was open."
      );
      expect(dialog).toHaveTextContent(
        "The encrypted chats saved in this browser stay."
      );
    });
  });

  it("offers to remove this browser's encrypted data after its device was revoked, after a confirmation", async () => {
    const removeLeftoverLocalData = jest.fn(async () => true);
    mockState = state({
      leftoverLocalData: { deviceKey: "e-this", label: "Brave on Windows" },
      removeLeftoverLocalData,
    });
    render(<DevicesSecuritySettings />);
    expect(
      screen.getByText(
        "Brave on Windows was revoked, but its encrypted chats are still saved in this browser."
      )
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", {
        name: "Remove this browser’s encrypted data",
      })
    );
    const dialog = await screen.findByRole("dialog", {
      name: "Remove encrypted messages from this browser?",
    });
    expect(removeLeftoverLocalData).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(within(dialog).getByRole("button", { name: "Remove" }));
    });
    expect(removeLeftoverLocalData).toHaveBeenCalledWith("e-this");
  });

  it("says an unsigned revoke of this browser keeps its chats here", async () => {
    mockState = state({ signsRevocations: false });
    render(<DevicesSecuritySettings />);
    const thisDevice = screen.getByRole("region", { name: "Brave on Windows" });
    await chooseDeviceAction("this browser", "Revoke this browser", thisDevice);
    const dialog = await screen.findByRole("dialog", {
      name: "Revoke this browser?",
    });
    expect(dialog).not.toHaveTextContent(
      "the encrypted chats saved here are deleted"
    );
    expect(dialog).toHaveTextContent(
      "The encrypted chats saved in this browser stay."
    );
  });

  it("asks again instead of revoking when the device changed while its dialog was open", async () => {
    const listed = (linked: boolean) =>
      classifyDevices({
        grants: [grant("laptop", { device_label: "Laptop" })],
        encryptedDevices: linked
          ? [encrypted("e-laptop", { grantId: "laptop", label: "Laptop" })]
          : [],
        ownSigningKeys: [],
        now: NOW,
      });
    const revoke = jest.fn(async () => undefined);
    mockState = state({ ...listed(false), revoke });
    const { rerender } = render(<DevicesSecuritySettings />);
    await chooseDeviceAction("Laptop", "Revoke Laptop");
    const dialog = await screen.findByRole("dialog", {
      name: "Revoke Laptop?",
    });
    expect(dialog).toHaveTextContent("It will stop posting as you.");
    // Meanwhile its encrypted device is linked: revoking only the grant
    // would leave encrypted DMs on.
    mockState = state({ ...listed(true), revoke });
    rerender(<DevicesSecuritySettings />);
    await act(async () => {
      fireEvent.click(
        within(dialog).getByRole("button", { name: "Revoke device" })
      );
    });
    expect(revoke).not.toHaveBeenCalled();
    expect(within(dialog).getByRole("alert")).toHaveTextContent(
      "This device changed while this was open."
    );
    expect(dialog).toHaveTextContent(
      "It will stop posting as you and stop receiving encrypted DMs."
    );
    // Confirmed again with the scope it now shows.
    await act(async () => {
      fireEvent.click(
        within(dialog).getByRole("button", { name: "Revoke device" })
      );
    });
    expect(revoke).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "laptop",
        encryptedDms: expect.objectContaining({ status: "active" }),
      })
    );
  });

  it("keeps the dialog open when the row stops offering Revoke before confirm", async () => {
    const revoke = jest.fn(async () => undefined);
    mockState = state({ revoke });
    const { rerender } = render(<DevicesSecuritySettings />);
    await chooseDeviceAction("6529 app on iPhone", "Revoke 6529 app on iPhone");
    const dialog = await screen.findByRole("dialog", {
      name: "Revoke 6529 app on iPhone?",
    });
    // The encrypted-DMs list is unknown again (the engine stopped and the
    // fallback list is loading): the same row, but Revoke isn't offered.
    mockState = state({ revoke, canRevoke: () => false });
    rerender(<DevicesSecuritySettings />);
    await act(async () => {
      fireEvent.click(
        within(dialog).getByRole("button", { name: "Revoke device" })
      );
    });
    expect(revoke).not.toHaveBeenCalled();
    expect(within(dialog).getByRole("alert")).toHaveTextContent(
      "This device can’t be revoked from here right now"
    );
  });

  it("keeps Set up backup first unavailable while this browser's revoke runs", async () => {
    mockBackupSnapshot = { phase: "off" };
    try {
      let failRevoke: (error: unknown) => void = () => undefined;
      const revoke = jest.fn(
        () =>
          new Promise<void>((_, reject) => {
            failRevoke = reject;
          })
      );
      mockState = state({ revoke });
      render(<DevicesSecuritySettings />);
      const thisDevice = screen.getByRole("region", {
        name: "Brave on Windows",
      });
      await chooseDeviceAction(
        "this browser",
        "Revoke this browser",
        thisDevice
      );
      const dialog = await screen.findByRole("dialog", {
        name: "Revoke this browser?",
      });
      fireEvent.click(
        within(dialog).getByRole("button", { name: "Revoke this browser" })
      );
      const setUp = within(dialog).getByRole("button", {
        name: "Set up backup first",
      });
      await waitFor(() => expect(setUp).toBeDisabled());
      fireEvent.click(setUp);
      expect(screen.getByRole("dialog", { name: "Revoke this browser?" })).toBe(
        dialog
      );

      // The revoke fails: the dialog is still open to say so.
      await act(async () => {
        failRevoke(new Error("offline"));
      });
      expect(await within(dialog).findByRole("alert")).toBeInTheDocument();
      expect(setUp).toBeEnabled();
    } finally {
      mockBackupSnapshot = null;
    }
  });

  it("requires the stricter dialog to revoke this browser", async () => {
    render(<DevicesSecuritySettings />);
    const thisDevice = screen.getByRole("region", { name: "Brave on Windows" });
    await chooseDeviceAction("this browser", "Revoke this browser", thisDevice);
    const dialog = await screen.findByRole("dialog", {
      name: "Revoke this browser?",
    });
    expect(mockState.revoke).not.toHaveBeenCalled();
    expect(dialog).toHaveTextContent(
      "Brave on Windows is the browser you’re using now."
    );
    expect(dialog).toHaveTextContent(
      "the encrypted chats saved here are deleted"
    );
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Revoke this browser" })
    );
    await waitFor(() =>
      expect(mockState.revoke).toHaveBeenCalledWith(
        expect.objectContaining({ id: "this" })
      )
    );
  });

  it("shows why a revoke failed and keeps the dialog open", async () => {
    mockState = state({
      revoke: jest.fn(async () => {
        throw new Error("network");
      }),
    });
    render(<DevicesSecuritySettings />);
    await chooseDeviceAction("6529 app on iPhone", "Revoke 6529 app on iPhone");
    const dialog = await screen.findByRole("dialog", {
      name: "Revoke 6529 app on iPhone?",
    });
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Revoke device" })
    );
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Couldn’t revoke the device. Try again."
    );
  });

  describe("Clean up", () => {
    it("revokes the pre-selected earlier setups after one review", async () => {
      render(<DevicesSecuritySettings />);
      fireEvent.click(screen.getByRole("button", { name: "Clean up…" }));
      const dialog = await screen.findByRole("dialog", {
        name: "Clean up earlier setups",
      });
      const checkbox = within(dialog).getByRole("checkbox", {
        name: /^Brave on Windows · Signed posts, Encrypted DMs/,
      });
      expect(checkbox).toBeChecked();
      await act(async () => {
        fireEvent.click(
          within(dialog).getByRole("button", { name: "Revoke 1 device" })
        );
      });
      expect(mockState.revoke).toHaveBeenCalledWith(
        expect.objectContaining({ id: "earlier" })
      );
      expect(await screen.findByText("1 device revoked.")).toBeInTheDocument();
    });

    it("lets the user keep a device and names failures", async () => {
      mockState = state({
        revoke: jest.fn(async () => {
          throw new Error("network");
        }),
      });
      render(<DevicesSecuritySettings />);
      fireEvent.click(screen.getByRole("button", { name: "Clean up…" }));
      const dialog = await screen.findByRole("dialog", {
        name: "Clean up earlier setups",
      });
      const checkbox = within(dialog).getByRole("checkbox");
      fireEvent.click(checkbox);
      expect(
        within(dialog).getByRole("button", { name: "Revoke 0 devices" })
      ).toBeDisabled();
      fireEvent.click(checkbox);
      await act(async () => {
        fireEvent.click(
          within(dialog).getByRole("button", { name: "Revoke 1 device" })
        );
      });
      expect(within(dialog).getByRole("alert")).toHaveTextContent(
        "Couldn’t revoke Brave on Windows."
      );
    });
  });

  it("keeps Rename available when revocation is blocked", async () => {
    mockState = state({ canRevoke: () => false });
    render(<DevicesSecuritySettings />);
    expect(screen.queryByRole("button", { name: "Clean up…" })).toBeNull();
    await userEvent.click(
      screen.getByRole("button", { name: "More actions for this browser" })
    );
    expect(await screen.findByRole("menuitem")).toHaveTextContent(/^Rename$/);
  });

  it("says when this browser's encrypted device can't be read, with a retry", () => {
    const retry = jest.fn();
    mockState = state({
      ownDeviceKnown: false,
      ownDeviceUnreadable: true,
      retry,
    });
    render(<DevicesSecuritySettings />);
    expect(
      screen.getByText(/couldn’t read its saved encrypted-messages device/)
    ).toBeVisible();
    expect(screen.queryByRole("button", { name: "Clean up…" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalled();
  });

  it("offers no clean-up until this browser's own encrypted device is known", () => {
    mockState = state({ ownDeviceKnown: false });
    render(<DevicesSecuritySettings />);
    expect(screen.queryByRole("button", { name: "Clean up…" })).toBeNull();
  });

  it("says when this browser's keys can't be read, and warns on every revoke", async () => {
    mockState = state({ localKeysUnreadable: true });
    render(<DevicesSecuritySettings />);
    expect(
      screen.getByText(
        /couldn’t read its own keys, so it can’t tell which device/
      )
    ).toHaveProperty("tagName", "OUTPUT");
    await chooseDeviceAction("6529 app on iPhone", "Revoke 6529 app on iPhone");
    expect(
      await screen.findByText(/this may be the permission this browser uses/)
    ).toBeVisible();
  });

  it("renames this device from its card", async () => {
    render(<DevicesSecuritySettings />);
    await chooseDeviceAction("this browser", "Rename this device");
    const dialog = await screen.findByRole("dialog", {
      name: "Rename this device",
    });
    fireEvent.change(within(dialog).getByLabelText("Device name"), {
      target: { value: "Work laptop" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save name" }));
    await waitFor(() =>
      expect(mockState.rename).toHaveBeenCalledWith(
        expect.objectContaining({ id: "this" }),
        "Work laptop"
      )
    );
  });

  it("renames another device from its row", async () => {
    render(<DevicesSecuritySettings />);
    await chooseDeviceAction("6529 app on iPhone", "Rename 6529 app on iPhone");
    const dialog = await screen.findByRole("dialog", {
      name: "Rename 6529 app on iPhone",
    });
    fireEvent.change(within(dialog).getByLabelText("Device name"), {
      target: { value: "My phone" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save name" }));
    await waitFor(() =>
      expect(mockState.rename).toHaveBeenCalledWith(
        expect.objectContaining({ id: "phone" }),
        "My phone"
      )
    );
  });

  it("says why Revoke is missing and offers the next step", async () => {
    mockState = state({
      canRevoke: (device) => device.id !== "phone",
      revokeBlocker: (device) => (device.id === "phone" ? "elsewhere" : null),
    });
    render(<DevicesSecuritySettings />);
    const phoneRow = screen
      .getByText("6529 app on iPhone", { selector: "span" })
      .closest("li")!;
    expect(
      within(phoneRow).getByText(
        "Encrypted DMs are open in another 6529 tab. Use them here to revoke this device."
      )
    ).toBeVisible();
    expect(
      within(phoneRow).getByRole("button", { name: "Use here" })
    ).toBeVisible();
    await userEvent.click(
      within(phoneRow).getByRole("button", {
        name: "More actions for 6529 app on iPhone",
      })
    );
    expect(await screen.findByRole("menuitem")).toHaveTextContent(/^Rename$/);
  });

  it("offers setup when this browser has no permissions, before any wallet request", () => {
    mockState = state({ thisDevice: null });
    mockDeviceSecurity = { proof: "off", canEnableEncryption: false };
    const setup = jest.fn();
    window.addEventListener("6529:device-setup", setup, { once: true });
    render(<DevicesSecuritySettings />);
    expect(
      screen.getByText(/This browser has no permissions yet/)
    ).toBeVisible();
    fireEvent.click(
      screen.getByRole("button", { name: "Turn on signed posts" })
    );
    expect(setup).toHaveBeenCalledWith(
      expect.objectContaining({ detail: "posts" })
    );
  });

  it("hides the turn-on action while this browser has both permissions", () => {
    render(<DevicesSecuritySettings />);
    expect(screen.queryByRole("button", { name: /^Turn on/ })).toBeNull();
  });

  it("names both permissions when revoking a combined device", async () => {
    render(<DevicesSecuritySettings />);
    const earlier = screen.getByRole("list", {
      name: "Earlier setups of this browser · 1",
    });
    await chooseDeviceAction(
      "Brave on Windows",
      "Revoke Brave on Windows",
      earlier
    );
    const dialog = await screen.findByRole("dialog", {
      name: "Revoke Brave on Windows?",
    });
    expect(dialog).toHaveTextContent(
      "It will stop posting as you and stop receiving encrypted DMs."
    );
    // Signed here, so that device can verify it and delete its chats.
    expect(dialog).toHaveTextContent(
      "It deletes the encrypted chats saved on it once it confirms"
    );
  });

  it("says a combined device keeps its chats when this browser can't sign the revoke", async () => {
    mockState = state({ signsRevocations: false });
    render(<DevicesSecuritySettings />);
    const earlier = screen.getByRole("list", {
      name: "Earlier setups of this browser · 1",
    });
    await chooseDeviceAction(
      "Brave on Windows",
      "Revoke Brave on Windows",
      earlier
    );
    const dialog = await screen.findByRole("dialog", {
      name: "Revoke Brave on Windows?",
    });
    expect(dialog).toHaveTextContent(
      "The encrypted chats saved on it stay there until they’re removed on that device"
    );
  });

  it("offers Add device on an own device this browser doesn't add to chats yet", async () => {
    const trustDevice = jest.fn(async () => undefined);
    mockState = state({
      engine: { trustDevice } as unknown as SecurityDevicesState["engine"],
      approvalFor: (device) =>
        device.id === "phone"
          ? {
              deviceKey: "phone",
              label: "6529 app on iPhone",
              platform: "phone",
              createdAt: NOW - 10 * DAY,
              lastSeenAt: NOW - HOUR,
              expiresAt: NOW + 170 * DAY,
              revokedAt: null,
              isThisDevice: false,
              verified: true,
              needsApproval: true,
              wallet: WALLET,
            }
          : null,
    });
    render(<DevicesSecuritySettings />);
    expect(screen.getAllByText("Not added on this device")).toHaveLength(1);
    await userEvent.click(
      screen.getByRole("button", { name: /^Add device signed by wallet/ })
    );
    expect(trustDevice).toHaveBeenCalledWith("phone");
  });

  it("marks nothing as unknown once this browser's keys were read", async () => {
    render(<DevicesSecuritySettings />);
    expect(screen.queryByText(/couldn’t read its own keys/)).toBeNull();
    await chooseDeviceAction("6529 app on iPhone", "Revoke 6529 app on iPhone");
    await screen.findByRole("dialog", { name: "Revoke 6529 app on iPhone?" });
    expect(
      screen.queryByText(/this may be the permission this browser uses/)
    ).toBeNull();
  });

  it("shows loading, a recoverable error and the proxy state", () => {
    mockState = state({ loading: true });
    const { rerender } = render(<DevicesSecuritySettings />);
    expect(screen.getByLabelText("Loading devices")).toBeInTheDocument();

    const retry = jest.fn();
    mockState = state({ failed: true, retry });
    rerender(<DevicesSecuritySettings />);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Couldn’t load your devices."
    );
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalled();

    mockState = state({ proxy: true });
    rerender(<DevicesSecuritySettings />);
    expect(
      screen.getByText(
        "Switch to your own profile to manage devices and backup."
      )
    ).toBeVisible();
    expect(
      screen.queryByRole("region", { name: "Brave on Windows" })
    ).toBeNull();
  });
});
