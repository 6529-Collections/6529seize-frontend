import { act, fireEvent, render, screen } from "@testing-library/react";
import { E2eeDeviceApproval } from "@/components/e2ee/devices/E2eeDeviceApproval";
import { E2eePqPendingDevicesBanner } from "@/components/e2ee/pq/E2eePqPendingDevicesBanner";
import { E2eeError } from "@/lib/e2ee/engine/errors";
import type { E2eePqPendingDevice } from "@/lib/e2ee/types";
import {
  contextFor,
  createFakeE2eeEngine,
  device,
  E2eeTestProvider,
  type FakeE2eeEngine,
  pqState,
} from "./fakeE2eeEngine";

const NOW = Date.UTC(2026, 11, 7, 12, 0);
const PENDING_KEY = `0x${"44".repeat(32)}`;
const PENDING: E2eePqPendingDevice = {
  deviceKey: PENDING_KEY,
  label: "Chrome on Windows",
  platform: "web",
  createdAt: NOW - 5 * 60_000,
};

const enrolledEngine = (canApprove = true): FakeE2eeEngine => {
  const engine = createFakeE2eeEngine({
    pq: pqState({
      enrolled: true,
      thisDevice: { approved: true, canApprove },
      pendingOwnDevices: [PENDING],
    }),
  });
  (engine.approveOwnDevice as jest.Mock).mockResolvedValue(PENDING_KEY);
  return engine;
};

function renderBanner(engine: FakeE2eeEngine) {
  return render(
    <E2eeTestProvider value={contextFor(engine)}>
      <E2eePqPendingDevicesBanner />
    </E2eeTestProvider>
  );
}

async function submitCode(label: string, code: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value: code } });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Approve" }));
  });
}

describe("approving a new device of this profile", () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: NOW });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("names the waiting device, its kind and age", () => {
    renderBanner(enrolledEngine());
    expect(
      screen.getByText(
        "A new device wants to join your chats: Chrome on Windows, Browser, 5 minutes ago"
      )
    ).toBeVisible();
  });

  it("approves the device whose code was typed, and says which", async () => {
    const engine = enrolledEngine();
    renderBanner(engine);
    await submitCode("Code shown on Chrome on Windows", "7k2m qx9d 4htr");
    expect(engine.approveOwnDevice).toHaveBeenCalledWith("7k2m qx9d 4htr");
    // Approved: the device leaves the pending list.
    act(() => {
      engine.update({
        pq: pqState({
          enrolled: true,
          thisDevice: { approved: true, canApprove: true },
        }),
      });
    });
    expect(screen.getByText("Approved Chrome on Windows.")).toBeVisible();
    expect(
      screen.queryByLabelText("Code shown on Chrome on Windows")
    ).toBeNull();
  });

  it("asks for the 12 characters before asking the engine", async () => {
    const engine = enrolledEngine();
    renderBanner(engine);
    await submitCode("Code shown on Chrome on Windows", "7K2M-QX9D");
    expect(
      screen.getByText("Enter the 12-character code shown on the new device.")
    ).toBeVisible();
    expect(engine.approveOwnDevice).not.toHaveBeenCalled();
  });

  it("explains a code no new device shows", async () => {
    const engine = enrolledEngine();
    (engine.approveOwnDevice as jest.Mock).mockRejectedValueOnce(
      new E2eeError("E2EE_PQ_CODE_NO_MATCH")
    );
    renderBanner(engine);
    await submitCode("Code shown on Chrome on Windows", "7K2M-QX9D-4HTR");
    expect(
      screen.getByText(
        "None of your new devices shows that code. Check it and try again."
      )
    ).toBeVisible();
  });

  it("says where to approve when this device can't", () => {
    renderBanner(enrolledEngine(false));
    expect(
      screen.getByText(
        "This device can’t approve new devices. Approve it from another of your devices, or with your recovery code on the new device."
      )
    ).toBeVisible();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("shows nothing without a waiting device or without device approval", () => {
    const { container, unmount } = renderBanner(
      createFakeE2eeEngine({ pq: pqState({ enrolled: true }) })
    );
    expect(container).toBeEmptyDOMElement();
    unmount();
    const { container: unavailable } = renderBanner(createFakeE2eeEngine());
    expect(unavailable).toBeEmptyDOMElement();
  });

  describe("in its device row", () => {
    const row = device({
      deviceKey: PENDING_KEY,
      label: "Chrome on Windows",
      needsApproval: true,
      wallet: "0x70997970c51812dc3a010c7d01b50e0d17dc79c8",
    });

    const renderRow = (engine: FakeE2eeEngine) =>
      render(
        <E2eeTestProvider value={contextFor(engine)}>
          <E2eeDeviceApproval device={row} engine={engine} />
        </E2eeTestProvider>
      );

    it("offers the code instead of Add device once the profile is protected", async () => {
      const engine = enrolledEngine();
      renderRow(engine);
      expect(screen.getByText("Waiting for approval")).toBeVisible();
      expect(screen.queryByRole("button", { name: /^Add device/u })).toBeNull();
      await submitCode("Code shown on Chrome on Windows", "7K2M-QX9D-4HTR");
      expect(engine.approveOwnDevice).toHaveBeenCalledWith("7K2M-QX9D-4HTR");
      expect(screen.getByText("Approved Chrome on Windows.")).toBeVisible();
      expect(engine.trustDevice).not.toHaveBeenCalled();
    });

    it("keeps Add device while the profile has no protection", () => {
      renderRow(createFakeE2eeEngine({ pq: pqState() }));
      expect(screen.getByText("Not added on this device")).toBeVisible();
      expect(
        screen.getByRole("button", { name: /^Add device/u })
      ).toBeVisible();
    });
  });
});
