import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { isDesktopApp } from "@/helpers/desktop-shell";
import { isBrowserWalletProfile } from "@/services/desktop/desktopBrowserWallet";
import { E2eePqCard } from "@/components/e2ee/pq/E2eePqCard";
import { E2eePqEnrolDialog } from "@/components/e2ee/pq/E2eePqEnrolDialog";
import type { E2eeBackupManager, E2eeBackupSnapshot } from "@/lib/e2ee/backup";
import { E2eeApiError } from "@/lib/e2ee/api-errors";
import { BackupError } from "@/lib/e2ee/backup/errors";
import { E2eeError } from "@/lib/e2ee/engine/errors";
import type { E2eePqEnrolResult, E2eePqProgress } from "@/lib/e2ee/types";
import {
  contextFor,
  createFakeE2eeEngine,
  device,
  E2eeTestProvider,
  type FakeE2eeEngine,
  pqState,
} from "./fakeE2eeEngine";

jest.mock("@/helpers/desktop-shell", () => ({
  ...jest.requireActual("@/helpers/desktop-shell"),
  isDesktopApp: jest.fn(() => false),
}));
jest.mock("@/services/desktop/desktopBrowserWallet", () => ({
  subscribeBrowserWalletProfiles: () => () => undefined,
  isBrowserWalletProfile: jest.fn(() => false),
}));

// The backup setup steps have their own tests: here they stand in with a
// button that hands the flow back once the backup exists.
jest.mock("@/components/e2ee/backup/BackupSetupDialog", () => ({
  ...jest.requireActual("@/components/e2ee/backup/BackupSetupDialog"),
  BackupSetupDialog: ({
    onConfirmed,
    onClose,
  }: {
    readonly onConfirmed?: () => void;
    readonly onClose: () => void;
  }) => (
    <div role="dialog" aria-label="Backup setup">
      <button type="button" onClick={onConfirmed}>
        Backup created
      </button>
      <button type="button" onClick={onClose}>
        Leave backup setup
      </button>
    </div>
  ),
}));

const THIS_KEY = `0x${"11".repeat(32)}`;
const PHONE_KEY = `0x${"22".repeat(32)}`;
const OLD_KEY = `0x${"33".repeat(32)}`;
const EXPIRED_KEY = `0x${"44".repeat(32)}`;
const FAR = Date.UTC(2099, 0, 1);
const THIS_WALLET = "0x70997970c51812dc3a010c7d01b50e0d17dc79c8";
const BACKUP_ID = "0x00000000000000000000000000000001";
const ENROLMENT_ID = `0x${"e".repeat(64)}`;

const result = (
  overrides: Partial<E2eePqEnrolResult> = {}
): E2eePqEnrolResult => ({
  enrolmentId: ENROLMENT_ID,
  revoked: 0,
  refused: 0,
  ...overrides,
});
const CODE =
  "ABCD-EFGH-JKMN-PQRS-TVWX-YZ01-2345-6789-ABCD-EFGH-JKMN-PQRS-TVWX-YZ01";

function backupManager(phase: E2eeBackupSnapshot["phase"]) {
  const secret = new Uint8Array(32).fill(7);
  const prepared = { code: CODE, secret: new Uint8Array(32).fill(9) };
  // A stable snapshot, as the real manager's: useSyncExternalStore loops on
  // a new object per read.
  const snapshot = { phase } as E2eeBackupSnapshot;
  const manager = {
    getSnapshot: () => snapshot,
    subscribe: () => () => undefined,
    unlockRecoverySecret: jest.fn(async () => ({
      secret,
      backupId: BACKUP_ID,
    })),
    prepareBackup: jest.fn(async () => prepared),
  };
  return {
    manager: manager as unknown as E2eeBackupManager & typeof manager,
    secret,
    prepared,
  };
}

function engineWithDevices(
  extra: ReturnType<typeof device>[] = []
): FakeE2eeEngine {
  return createFakeE2eeEngine({
    pq: pqState(),
    devices: [
      ...extra,
      device({
        deviceKey: THIS_KEY,
        label: "Chrome on Windows",
        isThisDevice: true,
        expiresAt: FAR,
      }),
      device({
        deviceKey: PHONE_KEY,
        label: "6529 app on iPhone",
        platform: "phone",
        expiresAt: FAR,
      }),
      device({ deviceKey: OLD_KEY, label: "Old laptop", expiresAt: FAR }),
    ],
  });
}

function renderDialog(
  engine: FakeE2eeEngine,
  manager: E2eeBackupManager,
  onClose = jest.fn()
) {
  render(
    <E2eeTestProvider value={contextFor(engine, { backup: manager })}>
      <E2eePqEnrolDialog engine={engine} onClose={onClose} />
    </E2eeTestProvider>
  );
  return onClose;
}

async function reachDevices() {
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  fireEvent.change(await screen.findByLabelText("Recovery code"), {
    target: { value: CODE },
  });
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  await screen.findByRole("heading", { name: "Confirm your devices" });
}

describe("E2eePqEnrolDialog", () => {
  it.each([true, false])(
    "explains once before signing, forwarded to connector %s",
    async (forwarded) => {
      jest.mocked(isDesktopApp).mockReturnValue(forwarded);
      jest.mocked(isBrowserWalletProfile).mockReturnValue(forwarded);
      try {
        const { manager } = backupManager("on");
        const engine = engineWithDevices();
        renderDialog(engine, manager);
        await reachDevices();
        expect(
          screen.queryAllByText(
            "You're approving the keys this device uses for encrypted chats. They're designed to protect your messages against future quantum computers. After this, a new device can join your chats only when one of your devices or your recovery code approves it. Only approve a device you recognize."
          )
        ).toHaveLength(forwarded ? 0 : 1);
        expect(engine.enrolPq).not.toHaveBeenCalled();
      } finally {
        jest.mocked(isDesktopApp).mockReturnValue(false);
        jest.mocked(isBrowserWalletProfile).mockReturnValue(false);
      }
    }
  );
  it("explains it in two sentences and starts at step 1 of 4", () => {
    const { manager } = backupManager("on");
    renderDialog(engineWithDevices(), manager);
    expect(
      screen.getByRole("heading", { name: "Turn on post-quantum protection" })
    ).toBeVisible();
    expect(screen.getByText("Step 1 of 4")).toBeVisible();
    expect(
      screen.getByText(
        "Even if someone can forge your wallet signature, that alone won’t let them add a device to your encrypted chats."
      )
    ).toBeVisible();
    expect(
      screen.getByText(
        "After this, a new device joins your chats only when one of your devices, or your recovery code, approves it."
      )
    ).toBeVisible();
  });

  it("turns it on with the recovery code, keeps the checked devices and re-authorizes them", async () => {
    const { manager, secret } = backupManager("on");
    const engine = engineWithDevices();
    let report: ((progress: E2eePqProgress) => void) | undefined;
    let finish: (done: E2eePqEnrolResult) => void = () => undefined;
    let sent: Uint8Array | null = null;
    (engine.enrolPq as jest.Mock).mockImplementation(
      (input: {
        recoverySecret: Uint8Array;
        onProgress?: (progress: E2eePqProgress) => void;
      }) => {
        sent = new Uint8Array(input.recoverySecret);
        report = input.onProgress;
        return new Promise<E2eePqEnrolResult>((resolve) => {
          finish = resolve;
        });
      }
    );
    renderDialog(engine, manager);
    await reachDevices();
    expect(manager.unlockRecoverySecret).toHaveBeenCalledWith(CODE);

    const thisDevice = screen.getByRole("checkbox", {
      name: /Chrome on Windows/u,
    });
    expect(thisDevice).toBeChecked();
    expect(thisDevice).toBeDisabled();
    const old = screen.getByRole("checkbox", { name: /Old laptop/u });
    expect(old).toBeChecked();
    fireEvent.click(old);
    expect(old).not.toBeChecked();
    expect(
      screen.getByText("1 device is revoked when you finish.")
    ).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "These are all mine" }));
    expect(
      await screen.findByRole("heading", { name: "Sign in your wallet" })
    ).toBeVisible();
    // The wallet prompt is open: the dialog can't be closed under it.
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
    expect(engine.enrolPq).toHaveBeenCalledWith(
      expect.objectContaining({
        keepDeviceKeys: [THIS_KEY, PHONE_KEY],
        expectedBackupId: BACKUP_ID,
        confirmedDeviceKeys: [THIS_KEY, PHONE_KEY, OLD_KEY],
      })
    );
    expect(sent).toEqual(new Uint8Array(32).fill(7));

    act(() => report?.({ done: 1, total: 2 }));
    expect(
      screen.getByRole("heading", { name: "Approving your devices" })
    ).toBeVisible();
    expect(
      screen.getAllByText("Approving your devices (1 of 2)")[0]
    ).toBeVisible();

    await act(async () => finish(result({ revoked: 1 })));
    expect(
      await screen.findByRole("heading", {
        name: "Post-quantum protection is on",
      })
    ).toBeVisible();
    expect(screen.getByText("Revoked 1 device.")).toBeVisible();
    // The recovery secret is wiped once it is no longer needed.
    expect(secret).toEqual(new Uint8Array(32));
  });

  it("requires another review and leaves an arriving device unchecked", async () => {
    const { manager } = backupManager("on");
    const engine = engineWithDevices();
    (engine.enrolPq as jest.Mock).mockResolvedValueOnce(result({ revoked: 2 }));
    renderDialog(engine, manager);
    await reachDevices();
    fireEvent.click(screen.getByRole("checkbox", { name: /Old laptop/u }));
    const arrival = device({
      deviceKey: "0x" + "55".repeat(32),
      label: "New laptop",
      expiresAt: FAR,
    });
    act(() => engine.update({ devices: [...engine.getDevices(), arrival] }));
    const confirm = screen.getByRole("button", { name: "These are all mine" });
    const added = screen.getByRole("checkbox", { name: /New laptop/u });
    expect(added).not.toBeChecked();
    expect(confirm).toBeDisabled();
    fireEvent.click(confirm);
    expect(engine.enrolPq).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole("button", { name: "Review updated list" })
    );
    expect(added).toBeEnabled();
    expect(added).not.toBeChecked();
    expect(
      screen.getByRole("checkbox", { name: /Old laptop/u })
    ).not.toBeChecked();
    expect(
      screen.getByText("2 devices are revoked when you finish.")
    ).toBeVisible();
    fireEvent.click(confirm);
    expect(await screen.findByText("Revoked 2 devices.")).toBeVisible();
    expect(engine.enrolPq).toHaveBeenCalledWith(
      expect.objectContaining({
        keepDeviceKeys: [THIS_KEY, PHONE_KEY],
        confirmedDeviceKeys: [THIS_KEY, PHONE_KEY, OLD_KEY, arrival.deviceKey],
      })
    );
  });

  it("keeps late devices unchecked even when the first list was empty", async () => {
    const { manager } = backupManager("on");
    const engine = engineWithDevices();
    const devices = [...engine.getDevices()];
    engine.update({ devices: [] });
    renderDialog(engine, manager);
    await reachDevices();
    act(() => engine.update({ devices }));
    fireEvent.click(
      screen.getByRole("button", { name: "Review updated list" })
    );
    expect(
      screen.getByRole("checkbox", { name: /Old laptop/u })
    ).not.toBeChecked();
    expect(
      screen.getByRole("checkbox", { name: /Chrome on Windows/u })
    ).toBeChecked();
    expect(engine.enrolPq).not.toHaveBeenCalled();
  });

  it("keeps at most 10 devices, and says to uncheck the rest", async () => {
    const { manager } = backupManager("on");
    const extra = Array.from({ length: 9 }, (_, index) =>
      device({
        deviceKey: `0x${(index + 1).toString(16).padStart(2, "0").repeat(32)}`,
        label: `Spare ${index + 1}`,
        expiresAt: FAR,
      })
    );
    const engine = engineWithDevices(extra);
    renderDialog(engine, manager);
    await reachDevices();
    const confirm = screen.getByRole("button", { name: "These are all mine" });
    const tooMany =
      "Keep at most 10 devices. Uncheck the ones you don’t use; they’re revoked.";
    // Twelve checked.
    expect(screen.getByText(tooMany)).toBeVisible();
    expect(confirm).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox", { name: /Spare 1\b/u }));
    expect(confirm).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox", { name: /Spare 2\b/u }));
    expect(screen.queryByText(tooMany)).toBeNull();
    expect(confirm).toBeEnabled();
  });

  it("counts the expired devices it revokes too, as the engine reports them", async () => {
    const { manager } = backupManager("on");
    const engine = engineWithDevices([
      device({
        deviceKey: EXPIRED_KEY,
        label: "Expired tablet",
        expiresAt: Date.UTC(2020, 0, 1),
      }),
    ]);
    (engine.enrolPq as jest.Mock).mockResolvedValueOnce(result({ revoked: 2 }));
    renderDialog(engine, manager);
    await reachDevices();
    // Not offered to keep, and counted with the unchecked one.
    expect(
      screen.queryByRole("checkbox", { name: /Expired tablet/u })
    ).toBeNull();
    expect(
      screen.getByText("1 device is revoked when you finish.")
    ).toBeVisible();
    fireEvent.click(screen.getByRole("checkbox", { name: /Old laptop/u }));
    expect(
      screen.getByText("2 devices are revoked when you finish.")
    ).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "These are all mine" }));
    expect(await screen.findByText("Revoked 2 devices.")).toBeVisible();
    expect(engine.enrolPq).toHaveBeenCalledWith(
      expect.objectContaining({ keepDeviceKeys: [THIS_KEY, PHONE_KEY] })
    );
  });

  it("offers Cancel after a minute without the wallet's answer and drops a late one", async () => {
    jest.useFakeTimers();
    try {
      const { manager } = backupManager("on");
      const engine = engineWithDevices();
      let signal: AbortSignal | undefined;
      let answer: (done: E2eePqEnrolResult) => void = () => undefined;
      (engine.enrolPq as jest.Mock).mockImplementationOnce(
        (input: { signal?: AbortSignal }) => {
          signal = input.signal;
          return new Promise<E2eePqEnrolResult>((resolve) => {
            answer = resolve;
          });
        }
      );
      renderDialog(engine, manager);
      await reachDevices();
      fireEvent.click(
        screen.getByRole("button", { name: "These are all mine" })
      );
      await screen.findByRole("heading", { name: "Sign in your wallet" });
      expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
      act(() => {
        jest.advanceTimersByTime(60_000);
      });
      expect(
        screen.getByText(
          "Your wallet hasn’t answered yet. Check it, or cancel and try again."
        )
      ).toBeVisible();
      fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
      expect(signal?.aborted).toBe(true);
      expect(
        screen.getByRole("heading", { name: "Confirm your devices" })
      ).toBeVisible();
      expect(
        screen.getByText(
          "You cancelled the wallet signature. Nothing changed, even if your wallet answers later."
        )
      ).toBeVisible();
      // The wallet's late answer changes nothing here.
      await act(async () => answer(result()));
      expect(
        screen.getByRole("heading", { name: "Confirm your devices" })
      ).toBeVisible();
    } finally {
      jest.useRealTimers();
    }
  });

  it("says when 6529.io refused this device's own approval", async () => {
    const { manager } = backupManager("on");
    const engine = engineWithDevices();
    (engine.enrolPq as jest.Mock).mockImplementationOnce(
      async ({ onStored }) => {
        onStored(ENROLMENT_ID);
        engine.update({
          pq: pqState({ enrolled: true, enrolmentId: ENROLMENT_ID }),
        });
        throw new E2eeError("E2EE_PQ_SELF_REFUSED", "suites");
      }
    );
    renderDialog(engine, manager);
    await reachDevices();
    fireEvent.click(screen.getByRole("button", { name: "These are all mine" }));
    expect(
      await screen.findByText(
        "6529.io refused this device’s own approval, so it can’t approve your other devices yet. Approve it with your recovery code."
      )
    ).toBeVisible();
    expect(screen.queryByText(/^Approvals are still running/u)).toBeNull();
  });

  it("counts the kept devices whose approval 6529.io refused", async () => {
    const { manager } = backupManager("on");
    const engine = engineWithDevices();
    (engine.enrolPq as jest.Mock).mockResolvedValueOnce(result({ refused: 1 }));
    renderDialog(engine, manager);
    await reachDevices();
    fireEvent.click(screen.getByRole("button", { name: "These are all mine" }));
    expect(
      await screen.findByText(
        "6529.io refused the approval of 1 device. It joins your chats once one of your devices approves its code."
      )
    ).toBeVisible();
  });

  it("does not take an answer that differs from what the wallet signed", async () => {
    const { manager } = backupManager("on");
    const engine = engineWithDevices();
    (engine.enrolPq as jest.Mock).mockImplementationOnce(async () => {
      engine.update({ pq: pqState({ enrolled: true }) });
      throw new E2eeError("E2EE_PQ_BAD_RESPONSE");
    });
    renderDialog(engine, manager);
    await reachDevices();
    fireEvent.click(screen.getByRole("button", { name: "These are all mine" }));
    expect(
      await screen.findByText(
        "6529.io’s answer didn’t match what your wallet signed, so this device didn’t accept it."
      )
    ).toBeVisible();
    expect(
      screen.queryByRole("heading", { name: "Post-quantum protection is on" })
    ).toBeNull();
  });

  it("keeps a refused recovery code on its step", async () => {
    const { manager } = backupManager("on");
    manager.unlockRecoverySecret.mockRejectedValueOnce(
      new BackupError("E2EE_BACKUP_WRONG_CODE")
    );
    renderDialog(engineWithDevices(), manager);
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    fireEvent.change(await screen.findByLabelText("Recovery code"), {
      target: { value: CODE },
    });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(
      await screen.findByText("That recovery code doesn’t open this backup.")
    ).toBeVisible();
    expect(
      screen.getByRole("heading", { name: "Enter your recovery code" })
    ).toBeVisible();
  });

  it("explains a failed availability check while signing and wipes the code", async () => {
    const { manager, secret } = backupManager("on");
    const engine = engineWithDevices();
    const pending = Promise.withResolvers<E2eePqEnrolResult>();
    (engine.enrolPq as jest.Mock).mockReturnValueOnce(pending.promise);
    render(
      <E2eeTestProvider value={contextFor(engine, { backup: manager })}>
        <E2eePqCard />
      </E2eeTestProvider>
    );
    fireEvent.click(screen.getByRole("button", { name: "Turn on" }));
    await reachDevices();
    fireEvent.click(screen.getByRole("button", { name: "These are all mine" }));
    await screen.findByRole("heading", { name: "Sign in your wallet" });
    act(() =>
      engine.update({
        pq: pqState({ enrolmentEnabled: false, enrolmentUnavailable: true }),
      })
    );
    expect(
      screen.getByText(
        "Turning this on isn't available right now. Try again later."
      )
    ).toBeVisible();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(secret).toEqual(new Uint8Array(32));
    await act(async () => pending.resolve(result()));
    expect(screen.queryByRole("button", { name: "Turn on" })).toBeNull();
  });

  it("closes and wipes a first enrolment refused during the wallet prompt", async () => {
    const { manager, secret } = backupManager("on");
    const engine = engineWithDevices();
    (engine.enrolPq as jest.Mock).mockRejectedValueOnce(
      new E2eeError("E2EE_PQ_UNAVAILABLE")
    );
    const onClose = renderDialog(engine, manager);
    await reachDevices();
    fireEvent.click(screen.getByRole("button", { name: "These are all mine" }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(secret).toEqual(new Uint8Array(32));
    expect(engine.enrolPq).toHaveBeenCalledTimes(1);
  });

  it("explains a declined wallet signature and tries again from the device list", async () => {
    const { manager } = backupManager("on");
    const engine = engineWithDevices();
    (engine.enrolPq as jest.Mock).mockRejectedValueOnce(
      new E2eeError("E2EE_SIGNATURE_REJECTED")
    );
    renderDialog(engine, manager);
    await reachDevices();
    fireEvent.click(screen.getByRole("button", { name: "These are all mine" }));
    expect(
      await screen.findByText(
        "You declined the signature in your wallet. Nothing changed."
      )
    ).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "These are all mine" }));
    expect(
      await screen.findByRole("heading", {
        name: "Post-quantum protection is on",
      })
    ).toBeVisible();
    expect(engine.enrolPq).toHaveBeenCalledTimes(2);
  });

  it("names this device's wallet and waits while another one is connected (v1.6)", () => {
    const { manager } = backupManager("on");
    const engine = engineWithDevices();
    engine.update({
      pq: pqState({ thisDevice: { walletToConnect: THIS_WALLET } }),
    });
    renderDialog(engine, manager);
    expect(
      screen.getByText(
        "Connect 0x7099…79C8, the wallet this device was set up with, then try again."
      )
    ).toBeVisible();
    expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled();
    expect(manager.unlockRecoverySecret).not.toHaveBeenCalled();
  });

  it("names this device's wallet when the engine refuses another one", async () => {
    const { manager } = backupManager("on");
    const engine = engineWithDevices();
    engine.update({
      devices: engine
        .getDevices()
        .map((item) =>
          item.isThisDevice ? { ...item, wallet: THIS_WALLET } : item
        ),
    });
    (engine.enrolPq as jest.Mock).mockRejectedValueOnce(
      new E2eeError("E2EE_PQ_OTHER_WALLET")
    );
    renderDialog(engine, manager);
    await reachDevices();
    fireEvent.click(screen.getByRole("button", { name: "These are all mine" }));
    expect(
      await screen.findByText(
        "Connect 0x7099…79C8, the wallet this device was set up with, then try again."
      )
    ).toBeVisible();
  });

  it("explains a request 6529.io refused", async () => {
    const { manager } = backupManager("on");
    const engine = engineWithDevices();
    (engine.enrolPq as jest.Mock).mockRejectedValueOnce(
      new E2eeError("E2EE_PQ_REFUSED", "device_not_active")
    );
    renderDialog(engine, manager);
    await reachDevices();
    fireEvent.click(screen.getByRole("button", { name: "These are all mine" }));
    expect(
      await screen.findByText("6529.io refused the request. Try again.")
    ).toBeVisible();
  });

  it("returns to the code and wipes the old secret when a backup changes during signing", async () => {
    const { manager, secret } = backupManager("on");
    const engine = engineWithDevices();
    (engine.enrolPq as jest.Mock).mockRejectedValueOnce(
      new E2eeApiError({
        status: 409,
        code: "E2EE_PQ_CONFLICT",
        reason: "backup_changed",
        message: "stale",
      })
    );
    renderDialog(engine, manager);
    await reachDevices();
    fireEvent.click(screen.getByRole("button", { name: "These are all mine" }));
    expect(
      await screen.findByText(
        "Your encrypted backup changed. Enter the current recovery code."
      )
    ).toBeVisible();
    expect(screen.getByLabelText("Recovery code")).toHaveValue("");
    expect(secret).toEqual(new Uint8Array(32));
    expect(engine.enrolPq).toHaveBeenCalledTimes(1);
  });

  it("wipes a reviewed secret when another device enrols with the flag still on", async () => {
    const { manager, secret } = backupManager("on");
    const engine = engineWithDevices();
    const onClose = renderDialog(engine, manager);
    await reachDevices();
    act(() => {
      engine.update({
        pq: pqState({ enrolled: true, enrolmentId: ENROLMENT_ID }),
      });
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(secret).toEqual(new Uint8Array(32));
    expect(engine.enrolPq).not.toHaveBeenCalled();
  });

  it("does not claim another device's first enrolment after an ambiguous failure", async () => {
    const { manager } = backupManager("on");
    const engine = engineWithDevices();
    (engine.enrolPq as jest.Mock).mockImplementationOnce(async () => {
      engine.update({
        pq: pqState({ enrolled: true, enrolmentId: ENROLMENT_ID }),
      });
      throw new Error("network");
    });
    const onClose = renderDialog(engine, manager);
    await reachDevices();
    fireEvent.click(screen.getByRole("button", { name: "These are all mine" }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(
      screen.queryByRole("heading", { name: "Post-quantum protection is on" })
    ).toBeNull();
  });

  it("keeps our own enrolment when the engine announces it before onStored", async () => {
    const { manager, secret } = backupManager("on");
    const engine = engineWithDevices();
    const stored = Promise.withResolvers<void>();
    (engine.enrolPq as jest.Mock).mockImplementationOnce(
      async ({ onStored }) => {
        engine.update({
          pq: pqState({ enrolled: true, enrolmentId: ENROLMENT_ID }),
        });
        await stored.promise;
        onStored(ENROLMENT_ID);
        return result();
      }
    );
    const close = renderDialog(engine, manager);
    await reachDevices();
    fireEvent.click(screen.getByRole("button", { name: "These are all mine" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    await act(async () => stored.resolve());
    expect(
      await screen.findByRole("heading", {
        name: "Post-quantum protection is on",
      })
    ).toBeVisible();
    expect(secret).toEqual(new Uint8Array(32));
    expect(close).not.toHaveBeenCalled();
  });

  it("says when protection turned on but a later step failed", async () => {
    const { manager } = backupManager("on");
    const engine = engineWithDevices();
    (engine.enrolPq as jest.Mock).mockImplementationOnce(
      async ({ onStored }) => {
        onStored(ENROLMENT_ID);
        engine.update({
          pq: pqState({ enrolled: true, enrolmentId: ENROLMENT_ID }),
        });
        throw new Error("network");
      }
    );
    renderDialog(engine, manager);
    await reachDevices();
    fireEvent.click(screen.getByRole("button", { name: "These are all mine" }));
    expect(
      await screen.findByText(
        "Approvals are still running in the background. Check Devices & security for any device you unchecked."
      )
    ).toBeVisible();
  });

  it("sets up encrypted backup first when it is off, then continues with its code", async () => {
    const { manager, prepared } = backupManager("off");
    const engine = engineWithDevices();
    renderDialog(engine, manager);
    expect(
      screen.getByText(
        "It needs encrypted backup, so you set that up first and keep its recovery code."
      )
    ).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "Backup created" })
    );
    expect(manager.prepareBackup).toHaveBeenCalledTimes(1);
    expect(manager.unlockRecoverySecret).toHaveBeenCalledWith(prepared.code);
    await screen.findByRole("heading", { name: "Confirm your devices" });
    fireEvent.click(screen.getByRole("button", { name: "These are all mine" }));
    await screen.findByRole("heading", {
      name: "Post-quantum protection is on",
    });
    const [[input]] = (engine.enrolPq as jest.Mock).mock.calls as [
      [{ recoverySecret: Uint8Array }],
    ];
    // The engine got a copy, wiped after the call; the backup's own secret
    // is wiped once protection is on.
    expect(input.recoverySecret).toEqual(new Uint8Array(32));
    expect(prepared.secret).toEqual(new Uint8Array(32));
  });

  it("closes from backup setup without turning anything on", async () => {
    const { manager } = backupManager("off");
    const engine = engineWithDevices();
    const onClose = renderDialog(engine, manager);
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "Leave backup setup" })
    );
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(engine.enrolPq).not.toHaveBeenCalled();
  });

  it("wipes the recovery secret when it closes before turning on", async () => {
    const { manager, secret } = backupManager("on");
    const onClose = renderDialog(engineWithDevices(), manager);
    await reachDevices();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(secret).toEqual(new Uint8Array(32));
  });

  it("waits for a backup it can't read yet", () => {
    const { manager } = backupManager("loading");
    renderDialog(engineWithDevices(), manager);
    expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled();
  });

  it("says when the backup can't be checked", async () => {
    const { manager } = backupManager("error");
    renderDialog(engineWithDevices(), manager);
    expect(
      screen.getByText(
        "Couldn’t check your encrypted backup. Try again in a moment."
      )
    ).toBeVisible();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled()
    );
  });
});
