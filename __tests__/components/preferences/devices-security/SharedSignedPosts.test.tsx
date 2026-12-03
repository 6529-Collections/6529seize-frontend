import { render, screen } from "@testing-library/react";
import type { SecurityDevice } from "@/components/preferences/devices-security/classifyDevices";
import { PermissionChips } from "@/components/preferences/devices-security/DeviceParts";
import { RevokeDeviceDialog } from "@/components/preferences/devices-security/RevokeDeviceDialog";

jest.mock("@/components/e2ee/devices/RevokeThisBrowserDetails", () => ({
  RevokeThisBrowserDetails: () => null,
}));

const DAY = 86_400_000;
const NOW = Date.now();
const active = { status: "active" as const, expiresAt: NOW + 90 * DAY, endedAt: null };

/** This browser: encrypted DMs on, signed posts held through another device's grant. */
const card: SecurityDevice = {
  id: "0xe1",
  label: "Chrome on Mac",
  platform: "web",
  isThisDevice: true,
  signedPosts: { status: "revoked", expiresAt: NOW + 90 * DAY, endedAt: NOW - DAY },
  encryptedDms: active,
  grant: null,
  encryptedDevice: null,
  createdAt: NOW - 8 * DAY,
  lastActiveAt: NOW,
  expiresAt: NOW + 90 * DAY,
  endedAt: null,
  wallet: null,
  unverified: false,
  sharedSignedPosts: { permission: active, sharedWith: "Chrome on Mac air" },
};

describe("signed posts shared with another device", () => {
  it("show as on in this browser's permissions", () => {
    render(<PermissionChips locale="en-US" device={card} />);
    expect(screen.getByText("Signed posts")).toBeInTheDocument();
    expect(screen.queryByText("Signed posts off")).toBeNull();
  });

  it("are named in Revoke this browser as staying on, with the device that ends them", () => {
    render(
      <RevokeDeviceDialog
        device={card}
        localKeysUnreadable={false}
        signed
        onRevoke={jest.fn(async () => undefined)}
        onClose={jest.fn()}
      />
    );
    expect(
      screen.getByText(
        "Signed posts stay on. This browser signs with a permission it shares with Chrome on Mac air; revoke Chrome on Mac air to end them."
      )
    ).toBeInTheDocument();
  });
});
