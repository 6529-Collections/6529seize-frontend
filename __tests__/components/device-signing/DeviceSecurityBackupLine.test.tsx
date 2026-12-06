import { render, screen } from "@testing-library/react";
import {
  DeviceSecurityDetails,
  getBackupLineState,
  getShieldTone,
} from "@/components/device-signing/DeviceSecurityStatus";
import type { E2eeBackupPhase } from "@/lib/e2ee/backup/manager-types";

const details = {
  proof: "on" as const,
  encrypted: "on" as const,
  proofRenewal: null,
  encryptionRenewal: null,
};

describe("security status backup line", () => {
  it("says when encrypted backup is off", async () => {
    render(<DeviceSecurityDetails {...details} backup="off" />);
    expect(await screen.findByText(/^Encrypted backup:/)).toHaveTextContent(
      "Encrypted backup: off"
    );
  });

  it("says when it is on", async () => {
    render(<DeviceSecurityDetails {...details} backup="on" />);
    expect(await screen.findByText(/^Encrypted backup:/)).toHaveTextContent(
      "Encrypted backup: on"
    );
  });

  it("says when a backup exists but this browser isn't in it", async () => {
    render(<DeviceSecurityDetails {...details} backup="elsewhere" />);
    expect(await screen.findByText(/^Encrypted backup:/)).toHaveTextContent(
      "Encrypted backup: not restored here"
    );
  });

  it("leaves it out while unknown or without encrypted DMs", () => {
    const { rerender } = render(
      <DeviceSecurityDetails {...details} backup={null} />
    );
    expect(screen.queryByText(/Encrypted backup/)).toBeNull();
    rerender(<DeviceSecurityDetails {...details} backup="unknown" />);
    expect(screen.queryByText(/Encrypted backup/)).toBeNull();
  });
});

describe("getBackupLineState", () => {
  const snapshot = (
    phase: E2eeBackupPhase,
    uploading = false,
    backupCreatedAt: number | null = 1
  ) => ({ phase, uploading, backupCreatedAt });

  it("reads off while a first backup's upload is pending, on for a replacement", () => {
    // No backup is active on the server until the first upload finishes.
    expect(getBackupLineState("on", snapshot("on", true, null))).toBe("off");
    expect(getBackupLineState("on", snapshot("on", true, 1))).toBe("on");
  });

  it.each([
    ["on", "on", "on"],
    ["on", "off", "off"],
    ["on", "available", "elsewhere"],
    ["on", "loading", "unknown"],
    ["on", "error", "unknown"],
    ["off", "off", null],
    ["expired", "on", null],
  ] as const)(
    "encrypted DMs %s, backup %s → %s",
    (encrypted, phase, expected) => {
      expect(getBackupLineState(encrypted, snapshot(phase))).toBe(expected);
    }
  );

  it("is unknown until backup has loaded", () => {
    expect(getBackupLineState("on", null)).toBe("unknown");
    expect(getBackupLineState("off", null)).toBeNull();
  });
});

describe("getShieldTone", () => {
  it.each([
    ["on", "healthy"],
    ["off", "attention"],
    ["elsewhere", "attention"],
    // Loading or unreadable: neither green nor amber.
    ["unknown", "neutral"],
    // Another profile's backup isn't known here and doesn't hold green back.
    [null, "healthy"],
  ] as const)("both permissions on, backup %s → %s", (backup, expected) => {
    expect(getShieldTone({ ...details, backup })).toBe(expected);
  });

  it("asks for attention when a renewal is due, whatever the backup", () => {
    expect(
      getShieldTone({ ...details, backup: "unknown", proofRenewal: now() })
    ).toBe("attention");
  });
});

function now() {
  return Date.now() + 86_400_000;
}
