import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { requestE2eeBackupSetup } from "@/components/e2ee/backup/backupSetupRequest";
import { E2eeBackupPanel } from "@/components/e2ee/backup/E2eeBackupPanel";
import type { E2eeBackupManager, E2eeBackupSnapshot } from "@/lib/e2ee/backup";
import { BackupError } from "@/lib/e2ee/backup/errors";
import type { E2eeDeviceInfo } from "@/lib/e2ee/types";
import {
  contextFor,
  createFakeE2eeEngine,
  device,
  E2eeTestProvider,
} from "./fakeE2eeEngine";

const THIS_DEVICE = device({
  deviceKey: `0x${"1".repeat(64)}`,
  isThisDevice: true,
});

const CODE =
  "ABCD-EFGH-JKMN-PQRS-TVWX-YZ01-2345-6789-ABCD-EFGH-JKMN-PQRS-TVWX-YZ01";

function snapshot(patch: Partial<E2eeBackupSnapshot> = {}): E2eeBackupSnapshot {
  return {
    phase: "off",
    backupCreatedAt: null,
    backupUpdatedAt: null,
    usedBytes: 0,
    quotaBytes: 256 * 1024 * 1024,
    lastBackupAt: null,
    busy: false,
    uploading: false,
    lastError: null,
    ...patch,
  };
}

function fakeManager(initial: E2eeBackupSnapshot) {
  let current = initial;
  const listeners = new Set<() => void>();
  const manager = {
    getSnapshot: () => current,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    set(next: E2eeBackupSnapshot) {
      current = next;
      listeners.forEach((listener) => listener());
    },
    prepareBackup: jest.fn(async () => ({
      code: CODE,
      secret: new Uint8Array(32),
    })),
    confirmBackup: jest.fn(async (): Promise<boolean> => {
      manager.set(snapshot({ phase: "on", lastBackupAt: Date.now() }));
      return true;
    }),
    restore: jest.fn(async (code: string) => {
      if (code.trim() !== CODE) {
        throw new BackupError("E2EE_BACKUP_WRONG_CODE");
      }
      return { conversations: 2, messages: 5 };
    }),
    backupNow: jest.fn(async (): Promise<boolean> => true),
    turnOff: jest.fn(async () => {
      manager.set(snapshot({ phase: "off" }));
    }),
    refresh: jest.fn(async () => undefined),
  };
  return manager;
}

function renderPanel(
  manager: ReturnType<typeof fakeManager>,
  devices = [THIS_DEVICE]
) {
  const engine = createFakeE2eeEngine({ devices });
  return render(
    <E2eeTestProvider
      value={contextFor(engine, {
        backup: manager as unknown as E2eeBackupManager,
      })}
    >
      <E2eeBackupPanel />
    </E2eeTestProvider>
  );
}

describe("E2eeBackupPanel", () => {
  it("keeps the no-backup warning while backups are unavailable", () => {
    const engine = createFakeE2eeEngine();
    render(
      <E2eeTestProvider value={contextFor(engine)}>
        <E2eeBackupPanel />
      </E2eeTestProvider>
    );
    expect(
      screen.getByText(/unless you turn on encrypted backup/)
    ).toBeInTheDocument();
  });

  it("explains backup off, then sets it up through the guided steps", async () => {
    const manager = fakeManager(snapshot());
    renderPanel(manager);
    expect(
      screen.getByRole("heading", { name: "Encrypted backup" })
    ).toBeInTheDocument();
    expect(screen.getByText("Off")).toBeInTheDocument();
    expect(
      screen.getByText(/Your encrypted messages are saved only on your devices/)
    ).toBeInTheDocument();
    expect(
      within(
        screen.getByRole("list", { name: "How backup works" })
      ).getAllByRole("listitem")
    ).toHaveLength(3);
    fireEvent.click(screen.getByRole("button", { name: "Set up backup" }));
    const why = await screen.findByRole("dialog", {
      name: "Back up your encrypted messages",
    });
    fireEvent.click(within(why).getByRole("button", { name: "Continue" }));
    const save = screen.getByRole("dialog", {
      name: "Save your recovery code",
    });
    expect(
      within(save)
        .getAllByRole("listitem")
        .map((item) => item.textContent)
    ).toHaveLength(14);
    fireEvent.click(
      within(save).getByRole("checkbox", {
        name: "I wrote it down on paper instead",
      })
    );
    fireEvent.click(within(save).getByRole("button", { name: "Continue" }));
    const check = screen.getByRole("dialog", { name: "Check your saved code" });
    fireEvent.click(
      within(check).getByRole("button", {
        name: "Paste the whole code instead",
      })
    );
    fireEvent.change(within(check).getByLabelText("Recovery code"), {
      target: { value: CODE },
    });
    expect(manager.confirmBackup).not.toHaveBeenCalled();
    fireEvent.click(
      within(check).getByRole("button", { name: "Turn on backup" })
    );
    await waitFor(() => expect(manager.confirmBackup).toHaveBeenCalledTimes(1));
    const done = await screen.findByRole("dialog", { name: "Backup is on" });
    fireEvent.click(within(done).getByRole("button", { name: "Done" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    );
    expect(screen.getByText("Backup is on.")).toBeInTheDocument();
    expect(screen.getByText("On")).toBeInTheDocument();
    expect(screen.queryByText("PQRS")).not.toBeInTheDocument();
  });

  /**
   * Goes through the guided setup from the open first step to its last
   * button (Turn on backup, or Use the new code when replacing).
   */
  async function confirmThroughSteps(confirmName: string) {
    const why = await screen.findByRole("dialog");
    fireEvent.click(within(why).getByRole("button", { name: "Continue" }));
    const save = screen.getByRole("dialog");
    fireEvent.click(
      within(save).getByRole("checkbox", {
        name: "I wrote it down on paper instead",
      })
    );
    fireEvent.click(within(save).getByRole("button", { name: "Continue" }));
    const check = screen.getByRole("dialog", { name: "Check your saved code" });
    fireEvent.click(
      within(check).getByRole("button", {
        name: "Paste the whole code instead",
      })
    );
    fireEvent.change(within(check).getByLabelText("Recovery code"), {
      target: { value: CODE },
    });
    fireEvent.click(within(check).getByRole("button", { name: confirmName }));
  }

  /** The upload needs another run (a conflict or fork repair). */
  const queueRepair = (manager: ReturnType<typeof fakeManager>) =>
    manager.confirmBackup.mockImplementationOnce(async () => {
      manager.set(
        snapshot({ phase: "on", uploading: true, lastBackupAt: null })
      );
      return false;
    });

  // #4783's backup contract, through this branch's guided setup: the
  // dialog says "Backup is on" only once the backup is complete.
  it("keeps a new backup's dialog uploading until a queued repair run finishes it", async () => {
    const manager = fakeManager(snapshot());
    queueRepair(manager);
    renderPanel(manager);
    fireEvent.click(screen.getByRole("button", { name: "Set up backup" }));
    await confirmThroughSteps("Turn on backup");
    await waitFor(() => expect(manager.confirmBackup).toHaveBeenCalledTimes(1));
    const upload = await screen.findByRole("dialog", {
      name: "Backing up your messages",
    });
    expect(within(upload).getByRole("progressbar")).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Backup is on" })).toBeNull();

    // The queued run activates the backup and finishes the upload.
    act(() => {
      manager.set(snapshot({ phase: "on", lastBackupAt: 3000 }));
    });
    expect(
      await screen.findByRole("dialog", { name: "Backup is on" })
    ).toBeInTheDocument();
  });

  it("shows a replacement's failed queued run with Try again, then finishes", async () => {
    const manager = fakeManager(snapshot({ phase: "on", lastBackupAt: 2000 }));
    queueRepair(manager);
    renderPanel(manager);
    fireEvent.click(
      screen.getByRole("button", { name: "Replace recovery code" })
    );
    await confirmThroughSteps("Use the new code");
    await screen.findByRole("dialog", { name: "Backing up your messages" });

    // The queued run fails: its error, and Try again on the same backup.
    act(() => {
      manager.set(
        snapshot({
          phase: "on",
          uploading: true,
          lastBackupAt: null,
          lastError: "E2EE_RATE_LIMITED",
        })
      );
    });
    const failed = await screen.findByRole("dialog", {
      name: "Backup didn’t finish",
    });
    expect(within(failed).getByRole("alert")).toHaveTextContent(
      "Too many backup requests"
    );
    manager.backupNow.mockImplementationOnce(async () => {
      manager.set(snapshot({ phase: "on", lastBackupAt: 3000 }));
      return true;
    });
    fireEvent.click(within(failed).getByRole("button", { name: "Try again" }));
    await screen.findByRole("dialog", { name: "Backup is on" });
    expect(manager.backupNow).toHaveBeenCalledTimes(1);
    expect(manager.confirmBackup).toHaveBeenCalledTimes(1);
  });

  it("offers Try again on the same backup when its first upload fails", async () => {
    const manager = fakeManager(snapshot());
    // The backup was created; its first upload failed (and is retried).
    manager.confirmBackup.mockImplementationOnce(async () => {
      manager.set(
        snapshot({
          phase: "on",
          uploading: true,
          lastError: "E2EE_RATE_LIMITED",
        })
      );
      return false;
    });
    renderPanel(manager);
    fireEvent.click(screen.getByRole("button", { name: "Set up backup" }));
    await confirmThroughSteps("Turn on backup");
    const failed = await screen.findByRole("dialog", {
      name: "Backup didn’t finish",
    });
    expect(within(failed).getByRole("alert")).toHaveTextContent(
      "Too many backup requests"
    );
    manager.backupNow.mockImplementationOnce(async () => {
      manager.set(snapshot({ phase: "on", lastBackupAt: 3000 }));
      return true;
    });
    fireEvent.click(within(failed).getByRole("button", { name: "Try again" }));
    await screen.findByRole("dialog", { name: "Backup is on" });
    // Carried on with that backup: no second one was created.
    expect(manager.confirmBackup).toHaveBeenCalledTimes(1);
    expect(manager.backupNow).toHaveBeenCalledTimes(1);
  });

  it("offers restore instead of Try again once the backup was replaced elsewhere", async () => {
    const manager = fakeManager(snapshot());
    queueRepair(manager);
    renderPanel(manager);
    fireEvent.click(screen.getByRole("button", { name: "Set up backup" }));
    await confirmThroughSteps("Turn on backup");
    await screen.findByRole("dialog", { name: "Backing up your messages" });
    // Another device replaced the backup: this one's state is gone.
    act(() => {
      manager.set(
        snapshot({ phase: "available", lastError: "E2EE_BACKUP_REPLACED" })
      );
    });
    const failed = await screen.findByRole("dialog", {
      name: "Backup didn’t finish",
    });
    expect(within(failed).getByRole("alert")).toHaveTextContent(
      "Backup was turned off or replaced on another device"
    );
    expect(
      within(failed).queryByRole("button", { name: "Try again" })
    ).not.toBeInTheDocument();
    fireEvent.click(
      within(failed).getByRole("button", { name: "Restore messages" })
    );
    expect(
      await screen.findByRole("dialog", { name: "Restore messages" })
    ).toBeInTheDocument();
    expect(manager.backupNow).not.toHaveBeenCalled();
  });

  it("shows a stopped first upload as unfinished, with Try again on the same backup", async () => {
    const manager = fakeManager(
      snapshot({
        phase: "on",
        uploading: true,
        lastBackupAt: null,
        lastError: "E2EE_RATE_LIMITED",
        counts: { chats: 3, messages: 40 },
      })
    );
    manager.backupNow.mockImplementationOnce(async () => {
      manager.set(snapshot({ phase: "on", lastBackupAt: 3000 }));
      return true;
    });
    renderPanel(manager);

    // Not "Backing up": no progress bar and no keep-open note next to the
    // error, and the pill says it didn't finish.
    expect(screen.getByText("Didn’t finish")).toBeInTheDocument();
    expect(screen.getByText("Backup didn’t finish")).toBeInTheDocument();
    expect(screen.queryByText("Backing up your history…")).toBeNull();
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(
      screen.queryByText("Keep 6529 open in this tab until it finishes.")
    ).toBeNull();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Too many backup requests"
    );

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(manager.backupNow).toHaveBeenCalledTimes(1));
    expect(manager.confirmBackup).not.toHaveBeenCalled();
    expect(await screen.findByText("On")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows a later backup's progress while it runs", () => {
    const manager = fakeManager(
      snapshot({
        phase: "on",
        lastBackupAt: 3000,
        busy: true,
        progress: { done: 1, total: 4 },
      })
    );
    renderPanel(manager);
    expect(screen.getByRole("progressbar")).toBeInTheDocument();
  });

  it("shows a retry that is running as backing up again", () => {
    const manager = fakeManager(
      snapshot({
        phase: "on",
        uploading: true,
        busy: true,
        lastBackupAt: null,
        lastError: "E2EE_RATE_LIMITED",
      })
    );
    renderPanel(manager);
    expect(screen.getByText("Backing up")).toBeInTheDocument();
    expect(screen.queryByText("Backup didn’t finish")).toBeNull();
  });

  it("shows what the backup holds and the upload's progress", () => {
    const manager = fakeManager(
      snapshot({
        phase: "on",
        lastBackupAt: 2000,
        counts: { chats: 38, messages: 1240 },
      })
    );
    renderPanel(manager);
    expect(screen.getByText("38 chats, 1,240 messages")).toBeInTheDocument();
    act(() =>
      manager.set(
        snapshot({
          phase: "on",
          uploading: true,
          progress: { done: 3, total: 4 },
        })
      )
    );
    expect(screen.getByRole("progressbar")).toHaveAttribute("value", "75");
    expect(
      screen.getByText("Keep 6529 open in this tab until it finishes.")
    ).toBeInTheDocument();
  });

  it("restores with the code and explains a wrong code", async () => {
    const manager = fakeManager(snapshot({ phase: "available" }));
    renderPanel(manager);
    fireEvent.click(screen.getByRole("button", { name: "Restore messages" }));
    await screen.findByRole("dialog", { name: "Restore messages" });
    const input = screen.getByLabelText("Recovery code");
    fireEvent.change(input, { target: { value: "WRONG-CODE" } });
    fireEvent.click(screen.getByRole("button", { name: "Restore" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "That recovery code doesn’t open this backup."
    );
    expect(input).toHaveAttribute("aria-invalid", "true");
    fireEvent.change(input, { target: { value: CODE } });
    fireEvent.click(screen.getByRole("button", { name: "Restore" }));
    expect(
      await screen.findByText("Restored 5 messages from your backup.")
    ).toBeInTheDocument();
  });

  describe("rotation warning (F-03)", () => {
    const BACKUP_CREATED = Date.UTC(2026, 10, 9, 14, 46);
    const HOUR_MS = 60 * 60 * 1000;
    const revoked = (patch: Partial<E2eeDeviceInfo>) =>
      device({
        deviceKey: `0x${"9".repeat(64)}`,
        label: "Old iPhone",
        revokedAt: BACKUP_CREATED + 2 * HOUR_MS,
        ...patch,
      });

    const backupOn = () =>
      fakeManager(
        snapshot({
          phase: "on",
          backupCreatedAt: BACKUP_CREATED,
          lastBackupAt: BACKUP_CREATED,
        })
      );

    it("warns for a device revoked after the backup was created, even if last seen before it", () => {
      // A device can restore the backup and keep its key without its
      // last-seen time moving, so that time can't rule it out.
      renderPanel(backupOn(), [
        THIS_DEVICE,
        revoked({ lastSeenAt: BACKUP_CREATED - HOUR_MS }),
      ]);
      expect(screen.getByText("Replace your recovery code")).toBeVisible();
      expect(
        screen.getByText(
          /^You revoked Old iPhone on \w{3} \d{1,2}, 2026, after this backup was set up\./
        )
      ).toBeVisible();
    });

    it("stays quiet for devices revoked before the backup was created", () => {
      renderPanel(backupOn(), [
        THIS_DEVICE,
        revoked({ revokedAt: BACKUP_CREATED - HOUR_MS }),
      ]);
      expect(
        screen.queryByText("Replace your recovery code")
      ).not.toBeInTheDocument();
      expect(
        screen.getAllByRole("button", { name: "Replace recovery code" })
      ).toHaveLength(1);
    });

    it("names the revoked device and offers one replace action", async () => {
      renderPanel(backupOn(), [
        THIS_DEVICE,
        revoked({ lastSeenAt: BACKUP_CREATED + HOUR_MS }),
      ]);
      const replace = screen.getAllByRole("button", {
        name: "Replace recovery code",
      });
      expect(replace).toHaveLength(1);
      fireEvent.click(replace[0]!);
      expect(
        await screen.findByRole("dialog", {
          name: "Replace your recovery code",
        })
      ).toBeInTheDocument();
    });

    it("folds several revoked devices into one warning with their count", () => {
      renderPanel(backupOn(), [
        THIS_DEVICE,
        revoked({ lastSeenAt: BACKUP_CREATED - HOUR_MS }),
        revoked({
          deviceKey: `0x${"8".repeat(64)}`,
          label: "Firefox on Linux",
          lastSeenAt: null,
        }),
        revoked({
          deviceKey: `0x${"7".repeat(64)}`,
          label: "Brave on Windows",
          lastSeenAt: BACKUP_CREATED + HOUR_MS,
        }),
      ]);
      expect(screen.getAllByText("Replace your recovery code")).toHaveLength(1);
      expect(
        screen.getByText(
          /^You revoked 3 devices after this backup was set up\./
        )
      ).toBeVisible();
      expect(
        screen.getAllByRole("button", { name: "Replace recovery code" })
      ).toHaveLength(1);
    });
  });

  it("turns backup off only through the More menu and its confirmation (F-09)", async () => {
    const user = userEvent.setup();
    const manager = fakeManager(snapshot({ phase: "on", lastBackupAt: 2000 }));
    renderPanel(manager);
    expect(
      screen.queryByRole("button", { name: /Turn off backup/ })
    ).not.toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: "More backup options" })
    );
    await user.click(
      await screen.findByRole("menuitem", { name: "Turn off backup…" })
    );
    const dialog = await screen.findByRole("dialog", {
      name: "Turn off backup?",
    });
    expect(dialog).toHaveTextContent("It can still approve devices.");
    expect(dialog).toHaveTextContent(
      "If this browser clears its data later, those messages can’t be restored."
    );
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Turn off backup" })
    );
    await waitFor(() => expect(manager.turnOff).toHaveBeenCalledTimes(1));
    expect(await screen.findByText("Off")).toBeInTheDocument();
  });

  it.each([
    [0, "0 kB of 256 MB used"],
    [3000, "3 kB of 256 MB used"],
    [1536 * 1024, "1.5 MB of 256 MB used"],
  ])(
    "shows %d bytes in sensible units (F-08)",
    (usedBytes: number, text: string) => {
      renderPanel(
        fakeManager(snapshot({ phase: "on", lastBackupAt: 2000, usedBytes }))
      );
      expect(screen.getByText(text)).toBeInTheDocument();
    }
  );

  it("says it is still backing up, not up to date, while a repair run is queued", async () => {
    const manager = fakeManager(snapshot({ phase: "on", lastBackupAt: 2000 }));
    // The upload needs another run (a conflict or fork repair): the manager
    // marks the backup as still uploading and reports the run incomplete.
    manager.backupNow.mockImplementation(async () => {
      manager.set(
        snapshot({ phase: "on", lastBackupAt: 2000, uploading: true })
      );
      return false;
    });
    renderPanel(manager);
    fireEvent.click(screen.getByRole("button", { name: "Back up now" }));
    await waitFor(() => expect(manager.backupNow).toHaveBeenCalledTimes(1));
    expect(
      await screen.findByRole("progressbar", {
        name: "Backing up your history…",
      })
    ).toBeInTheDocument();
    expect(screen.queryByText(/^Last backed up /)).not.toBeInTheDocument();
    expect(screen.queryByText("Backup is up to date.")).not.toBeInTheDocument();

    // The queued run succeeds: only then does the status show the new time.
    act(() => {
      manager.set(snapshot({ phase: "on", lastBackupAt: 3000 }));
    });
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(screen.getByText(/^Last backed up /)).toBeInTheDocument();
  });

  it("announces a queued run's progress and its new backup time", async () => {
    const manager = fakeManager(snapshot({ phase: "on", lastBackupAt: 2000 }));
    renderPanel(manager);
    const line = screen.getByText(/^Last backed up /).closest("output");
    expect(line).not.toBeNull();
    act(() => {
      manager.set(
        snapshot({ phase: "on", lastBackupAt: 2000, uploading: true })
      );
    });
    expect(line).toHaveTextContent("Backing up your history…");
    act(() => {
      manager.set(snapshot({ phase: "on", lastBackupAt: 3000 }));
    });
    expect(line).toHaveTextContent(/^Last backed up /);
  });

  it("folds the back-up-now result into the status line and clears it (F-08)", async () => {
    jest.useFakeTimers();
    try {
      const manager = fakeManager(
        snapshot({ phase: "on", lastBackupAt: 2000 })
      );
      renderPanel(manager);
      fireEvent.click(screen.getByRole("button", { name: "Back up now" }));
      const status = (await screen.findByText("Backup is up to date.")).closest(
        "output"
      )!;
      expect(status).toHaveTextContent("Backup is up to date.");
      expect(screen.queryByText("Backed up")).not.toBeInTheDocument();
      act(() => {
        jest.advanceTimersByTime(6000);
      });
      expect(status).toHaveTextContent("");
    } finally {
      jest.useRealTimers();
    }
  });

  it("asks before starting over without restoring, naming the data loss (F-05)", async () => {
    const manager = fakeManager(snapshot({ phase: "available" }));
    renderPanel(manager);
    expect(
      screen.queryByRole("button", { name: "Start a new backup" })
    ).not.toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Lost your recovery code?" })
    );
    const dialog = await screen.findByRole("dialog", {
      name: "Start a new backup without restoring?",
    });
    expect(dialog).toHaveTextContent(
      "Starting over deletes it, including messages that aren’t on this browser. You can’t undo this."
    );
    expect(manager.prepareBackup).not.toHaveBeenCalled();
    fireEvent.click(
      within(dialog).getByRole("button", {
        name: "Delete old backup and start over",
      })
    );
    const code = await screen.findByRole("dialog", {
      name: "Replace your recovery code",
    });
    expect(manager.prepareBackup).toHaveBeenCalledTimes(1);
    expect(code).toHaveTextContent(
      "Messages that are in your backup but not on this browser won’t be in the new backup."
    );
  });

  it("keeps the start-over dialog open with the backup's own error when preparing fails", async () => {
    const manager = fakeManager(snapshot({ phase: "available" }));
    manager.prepareBackup.mockRejectedValueOnce(
      new BackupError("E2EE_RATE_LIMITED")
    );
    renderPanel(manager);
    fireEvent.click(
      screen.getByRole("button", { name: "Lost your recovery code?" })
    );
    const dialog = await screen.findByRole("dialog", {
      name: "Start a new backup without restoring?",
    });
    const confirm = within(dialog).getByRole("button", {
      name: "Delete old backup and start over",
    });
    fireEvent.click(confirm);
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Too many backup requests. Try again later."
    );
    expect(confirm).toBeEnabled();
    expect(
      screen.queryByRole("dialog", { name: "Replace your recovery code" })
    ).not.toBeInTheDocument();

    fireEvent.click(confirm);
    expect(
      await screen.findByRole("dialog", { name: "Replace your recovery code" })
    ).toBeInTheDocument();
    expect(manager.prepareBackup).toHaveBeenCalledTimes(2);
  });

  it("starts setup when another part of the page asks while backup is off", async () => {
    const manager = fakeManager(snapshot());
    renderPanel(manager);
    act(() => requestE2eeBackupSetup());
    expect(
      await screen.findByRole("dialog", {
        name: "Back up your encrypted messages",
      })
    ).toBeInTheDocument();
  });

  it("takes a setup request made before it mounted, once", async () => {
    requestE2eeBackupSetup();
    const manager = fakeManager(snapshot());
    const { unmount } = renderPanel(manager);
    expect(
      await screen.findByRole("dialog", {
        name: "Back up your encrypted messages",
      })
    ).toBeInTheDocument();
    unmount();
    renderPanel(fakeManager(snapshot()));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("keeps a request made while backup loads until the phase is known, then opens setup once", async () => {
    const manager = fakeManager(snapshot({ phase: "loading" }));
    requestE2eeBackupSetup();
    renderPanel(manager);
    // Still loading, in two steps: nothing opens and nothing is taken.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    act(() => manager.set(snapshot({ phase: "loading", busy: true })));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(manager.prepareBackup).not.toHaveBeenCalled();

    act(() => manager.set(snapshot({ phase: "off" })));
    expect(
      await screen.findByRole("dialog", {
        name: "Back up your encrypted messages",
      })
    ).toBeInTheDocument();
    // The event listener and the phase check never both act on it.
    act(() => manager.set(snapshot({ phase: "off", busy: false })));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(manager.prepareBackup).toHaveBeenCalledTimes(1);
  });

  it("opens restore for a setup request while a backup from another device exists", async () => {
    renderPanel(fakeManager(snapshot({ phase: "available" })));
    act(() => requestE2eeBackupSetup());
    expect(
      await screen.findByRole("dialog", { name: "Restore messages" })
    ).toBeInTheDocument();
  });

  it("ignores a setup request while backup is on", () => {
    const manager = fakeManager(snapshot({ phase: "on", lastBackupAt: 2000 }));
    renderPanel(manager);
    act(() => requestE2eeBackupSetup());
    expect(manager.prepareBackup).not.toHaveBeenCalled();
  });
  it.each([
    ["E2EE_BACKUP_QUOTA", "Your backup storage is full."],
    ["E2EE_RATE_LIMITED", "Too many backup requests. Try again later."],
  ] as const)(
    "explains a background %s failure with its specific copy",
    (lastError, copy) => {
      renderPanel(
        fakeManager(snapshot({ phase: "on", lastBackupAt: 2000, lastError }))
      );
      expect(screen.getByRole("alert")).toHaveTextContent(copy);
      expect(screen.getByRole("alert")).not.toHaveTextContent(
        "Something went wrong"
      );
    }
  );
});
