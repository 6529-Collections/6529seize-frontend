import { fireEvent, render, screen } from "@testing-library/react";
import { BackupSetupLink } from "@/components/e2ee/backup/BackupSetupLink";
import { takeE2eeBackupSetupRequest } from "@/components/e2ee/backup/backupSetupRequest";

describe("BackupSetupLink", () => {
  beforeEach(() => {
    takeE2eeBackupSetupRequest();
  });

  it.each([
    ["Ctrl", { ctrlKey: true }],
    ["Cmd", { metaKey: true }],
    ["Shift", { shiftKey: true }],
    ["the middle button", { button: 1 }],
  ])(
    "leaves no request behind in this tab for a %s-click",
    (_, modifiers) => {
      const onNavigate = jest.fn();
      render(
        <BackupSetupLink onNavigate={onNavigate}>Set up backup</BackupSetupLink>
      );
      fireEvent.click(
        screen.getByRole("link", { name: "Set up backup" }),
        modifiers
      );
      expect(takeE2eeBackupSetupRequest()).toBe(false);
      expect(onNavigate).not.toHaveBeenCalled();
    }
  );

  it("asks the backup card to start setup on a plain click", () => {
    const onNavigate = jest.fn();
    render(
      <BackupSetupLink onNavigate={onNavigate}>Set up backup</BackupSetupLink>
    );
    fireEvent.click(screen.getByRole("link", { name: "Set up backup" }));
    expect(takeE2eeBackupSetupRequest()).toBe(true);
    expect(onNavigate).toHaveBeenCalled();
  });
});
