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

  it.each(["off", "expired", "elsewhere", "attention"] as const)(
    "shows N/A when encrypted DMs are %s on this device",
    (encrypted) => {
      render(
        <DeviceSecurityDetails
          {...details}
          encrypted={encrypted}
          backup={null}
        />
      );
      expect(screen.getByText("Encrypted backup: N/A")).toBeInTheDocument();
    }
  );

  it("updates the same row as encrypted DMs and backup resolve", () => {
    const view = render(
      <DeviceSecurityDetails {...details} encrypted="checking" backup={null} />
    );
    const row = screen.getByText("Encrypted backup: checking");
    for (const backup of ["checking", "unknown", "on"] as const) {
      view.rerender(<DeviceSecurityDetails {...details} backup={backup} />);
      expect(screen.getByText(/^Encrypted backup:/)).toBe(row);
      expect(row).toHaveTextContent(
        backup === "unknown" ? "could not verify" : backup
      );
    }
    view.rerender(
      <DeviceSecurityDetails {...details} encrypted="off" backup={null} />
    );
    expect(row).toHaveTextContent("Encrypted backup: N/A");
  });
});

describe("getBackupLineState", () => {
  const snapshot = (
    phase: E2eeBackupPhase,
    uploading = false,
    backupCreatedAt: number | null = 1
  ) => ({ phase, uploading, backupCreatedAt, statusCheckedAt: 1 });

  it("reads off while a first backup's upload is pending, on for a replacement", () => {
    // No backup is active on the server until the first upload finishes.
    expect(getBackupLineState("on", snapshot("on", true, null))).toBe("off");
    expect(getBackupLineState("on", snapshot("on", true, 1))).toBe("on");
  });

  it.each([
    ["on", "on", "on"],
    ["on", "off", "off"],
    ["on", "available", "elsewhere"],
    ["checking", "on", "checking"],
    ["on", "loading", "checking"],
    ["on", "error", "unknown"],
    ["off", "off", null],
    ["expired", "on", null],
  ] as const)(
    "encrypted DMs %s, backup %s → %s",
    (encrypted, phase, expected) => {
      expect(getBackupLineState(encrypted, snapshot(phase))).toBe(expected);
    }
  );

  it("checks until backup has loaded", () => {
    expect(getBackupLineState("on", null)).toBe("checking");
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
    ["checking", "neutral"],
    [null, "neutral"],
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
