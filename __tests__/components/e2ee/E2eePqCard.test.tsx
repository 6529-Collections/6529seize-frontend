import { act, fireEvent, render, screen } from "@testing-library/react";
import { E2eePqCard } from "@/components/e2ee/pq/E2eePqCard";
import type { E2eePqPendingDevice } from "@/lib/e2ee/types";
import {
  contextFor,
  createFakeE2eeEngine,
  E2eeTestProvider,
  type FakeE2eeEngine,
  pqState,
  SELF_ID,
} from "./fakeE2eeEngine";

const CODE = "7K2M-QX9D-4HTR";
const PHONE_KEY = `0x${"44".repeat(32)}`;
const PHONE: E2eePqPendingDevice = {
  deviceKey: PHONE_KEY,
  label: "6529 app on iPhone",
  platform: "phone",
  createdAt: Date.UTC(2026, 11, 1),
};

function renderCard(engine: FakeE2eeEngine) {
  return render(
    <E2eeTestProvider value={contextFor(engine)}>
      <E2eePqCard />
    </E2eeTestProvider>
  );
}

describe("E2eePqCard", () => {
  it("asks an approved device whose approval names no key to finish with its code", () => {
    renderCard(
      createFakeE2eeEngine({
        pq: pqState({
          enrolled: true,
          thisDevice: {
            approved: true,
            approvalCode: CODE,
            needsKeyBinding: true,
          },
        }),
      })
    );
    expect(screen.getByText("On")).toBeVisible();
    expect(
      screen.getByText(
        "Finish setting up this device: enter this code on another of your devices."
      )
    ).toBeVisible();
    expect(screen.getByText(CODE)).toBeVisible();
  });

  it("finishes setting up another device with the code it shows", async () => {
    const engine = createFakeE2eeEngine({
      pq: pqState({
        enrolled: true,
        enrolmentEnabled: false,
        thisDevice: { approved: true, canApprove: true },
        unboundOwnDevices: [PHONE],
      }),
    });
    (engine.approveOwnDevice as jest.Mock).mockResolvedValue(PHONE_KEY);
    renderCard(engine);
    expect(
      screen.getByText(
        "Finish setting up 6529 app on iPhone: enter the code it shows."
      )
    ).toBeVisible();
    fireEvent.change(
      screen.getByLabelText("Code shown on 6529 app on iPhone"),
      {
        target: { value: "7k2m qx9d 4htr" },
      }
    );
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Approve" }));
    });
    expect(engine.approveOwnDevice).toHaveBeenCalledWith("7k2m qx9d 4htr");
  });

  it("offers no finish form on a device that can't approve", () => {
    renderCard(
      createFakeE2eeEngine({
        pq: pqState({
          enrolled: true,
          thisDevice: { approved: true, canApprove: false },
          unboundOwnDevices: [PHONE],
        }),
      })
    );
    expect(
      screen.queryByLabelText("Code shown on 6529 app on iPhone")
    ).toBeNull();
  });

  it("signs the approvals that wait for this browser on Sign now", async () => {
    const engine = createFakeE2eeEngine({
      pq: pqState({
        enrolled: true,
        thisDevice: { approved: true, canApprove: true },
        signingWaits: true,
      }),
    });
    renderCard(engine);
    expect(
      screen.getByText(
        "This browser can’t sign approvals in the background, so some wait for you. Each takes about 2 seconds, and the page pauses while it signs."
      )
    ).toBeVisible();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Sign now" }));
    });
    expect(engine.finishPqSigning).toHaveBeenCalledTimes(1);
  });

  it("asks to accept the profile's own new key instead of showing a code", () => {
    const enrolmentId = `0x${"5e".repeat(32)}`;
    renderCard(
      createFakeE2eeEngine({
        pq: pqState({
          enrolled: true,
          thisDevice: { approved: false, approvalCode: CODE },
          ownKeyChange: { profileId: SELF_ID, reason: "replaced", enrolmentId },
          needsAccept: [
            { profileId: SELF_ID, reason: "replaced", enrolmentId },
          ],
        }),
      })
    );
    expect(screen.getByText("Waiting for approval")).toBeVisible();
    expect(
      screen.getByText(
        "Your post-quantum protection changed on another device."
      )
    ).toBeVisible();
    expect(screen.getByRole("button", { name: "Accept" })).toBeVisible();
    expect(screen.queryByText(CODE)).toBeNull();
  });
});
