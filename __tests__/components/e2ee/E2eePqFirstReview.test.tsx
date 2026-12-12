import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { firstComparisonCode } from "@/components/e2ee/pq/pqFirstReview";
import { E2eeApiError } from "@/lib/e2ee/api-errors";
import { E2eeError } from "@/lib/e2ee/engine/errors";
import { E2eePqCard } from "@/components/e2ee/pq/E2eePqCard";
import { E2eePqNudgeBanner } from "@/components/e2ee/pq/E2eePqNudgeBanner";
import type {
  ApiE2eePqFirstNotice,
  ApiE2eePqFirstState,
} from "@/lib/e2ee/api-types";
import type { E2eePqState } from "@/lib/e2ee/types";
import {
  contextFor,
  createFakeE2eeEngine,
  device,
  E2eeTestProvider,
  pqState,
  SELF_ID,
} from "./fakeE2eeEngine";

const CONTRACT_LIMITS =
  "A contract wallet can cancel a request, but it can't acknowledge or confirm one. If your primary wallet is a contract wallet, use another device.";
const NOW = Date.UTC(2026, 11, 12, 12);
const DAY = 86_400_000;
const PRIMARY = "0x" + "11".repeat(20);
const OTHER = "0x" + "22".repeat(20);
const DEVICE = "0x" + "11".repeat(32);
const PRIOR = "0x" + "22".repeat(32);
const ID = "0x" + "44".repeat(32);
const ROOT = "0x" + "77".repeat(32);

function notice(
  overrides: Partial<ApiE2eePqFirstNotice> = {}
): ApiE2eePqFirstNotice {
  return {
    request_id: ID,
    device_key: DEVICE,
    root_key_hash: ROOT,
    primary_wallet: PRIMARY,
    expected_backup_id: "0x" + "33".repeat(16),
    status: "pending",
    created_at: NOW - 3 * DAY,
    expires_at: NOW + 4 * DAY,
    confirm_after: null,
    acknowledged_by: null,
    challenge: "0x" + "55".repeat(32),
    confirm_challenge: null,
    eligible_actors: [OTHER, PRIOR],
    cancel_actors: [DEVICE, PRIMARY, OTHER, PRIOR],
    ...overrides,
  };
}

function state(
  request: ApiE2eePqFirstNotice | null,
  overrides: Partial<ApiE2eePqFirstState> = {}
): ApiE2eePqFirstState {
  return {
    version: 1,
    enabled: true,
    primary_wallet: PRIMARY,
    profile_id: SELF_ID,
    has_independent_proof: true,
    request,
    ...overrides,
  };
}

function show(
  firstEnrolment: ApiE2eePqFirstState | null,
  overrides: Partial<E2eePqState> = {},
  inbox = false
) {
  const pq = pqState({
    firstLocalRequestId: null,
    firstEnrolment,
    ...overrides,
  });
  const engine = createFakeE2eeEngine({
    thisDevice: device({
      deviceKey: pq.firstDeviceKey ?? DEVICE,
      isThisDevice: true,
      wallet: PRIMARY,
    }),
    pq,
  });
  render(
    <E2eeTestProvider value={contextFor(engine)}>
      {inbox ? <E2eePqNudgeBanner /> : <E2eePqCard />}
    </E2eeTestProvider>
  );
  return engine;
}

const ready = (overrides: Partial<ApiE2eePqFirstNotice> = {}) =>
  notice({
    status: "ready",
    acknowledged_by: PRIOR,
    confirm_after: NOW,
    confirm_challenge: "0x" + "66".repeat(32),
    ...overrides,
  });
const getButton = (name: string) => screen.getByRole("button", { name });
const click = (name: string) => fireEvent.click(getButton(name));

describe("first protection request", () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: NOW });
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it.each([false, true])(
    "keeps the old flag alone closed in inbox=%s",
    (inbox) => {
      show(null, { enrolmentEnabled: true }, inbox);
      expect(screen.queryByRole("button")).toBeNull();
    }
  );

  it("replaces an open setup with a private notice and never shows activation", () => {
    const engine = show(state(null));
    click("Request protection");
    expect(screen.getByRole("dialog")).toBeVisible();
    act(() =>
      engine.update({
        pq: pqState({
          firstEnrolment: state(notice()),
          firstLocalRequestId: ID,
        }),
      })
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByText("Waiting for a signed receipt")).toBeVisible();
    expect(screen.queryByText("On")).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Request protection" })
    ).toBeNull();
    expect(engine.actOnPqFirstEnrolment).not.toHaveBeenCalled();
    expect(engine.revokeDevice).not.toHaveBeenCalled();
  });

  it("allows immediate cancellation within the minute a request arrived", () => {
    jest.setSystemTime(NOW + 15_000);
    show(state(notice({ created_at: NOW + 14_000 })), {
      firstLocalRequestId: ID,
    });
    expect(getButton("Cancel request on this device")).toBeEnabled();
    expect(screen.getByText("4659 4690 7355")).toBeVisible();
    expect(screen.getByText(ID)).not.toBeVisible();
  });

  it.each([false, true])(
    "shows the same code on the requesting and reviewing device in inbox=%s",
    (inbox) => {
      const engine = show(
        state(notice({ eligible_actors: [PRIMARY, OTHER, PRIOR, DEVICE] })),
        { firstLocalRequestId: ID, firstWallet: PRIMARY },
        inbox
      );
      expect(
        screen.getByText(/You started this request on this device/u)
      ).toBeVisible();
      expect(screen.queryByRole("checkbox")).toBeNull();
      expect(
        screen.queryByRole("button", { name: /^Sign for notice|^Confirm/u })
      ).toBeNull();
      expect(screen.getByText("4659 4690 7355")).toBeVisible();
      act(() =>
        engine.update({
          thisDevice: device({
            deviceKey: PRIOR,
            isThisDevice: true,
            wallet: OTHER,
          }),
          pq: pqState({
            firstLocalRequestId: null,
            firstEnrolment: state(ready()),
            firstDeviceKey: PRIOR,
            firstWallet: OTHER,
          }),
        })
      );
      expect(screen.getByText("4659 4690 7355")).toBeVisible();
      expect(
        screen.getByText("This request came from another device.")
      ).toBeVisible();
      expect(
        screen.getByText("The requesting device isn't in your device list.")
      ).toBeVisible();
      expect(screen.getByText("Earliest confirmation")).toBeVisible();
      expect(screen.getByText(/Compare all 12 digits/u)).toBeVisible();
      expect(
        screen.getByRole("checkbox", {
          name: "I made this request and both codes match.",
        })
      ).not.toBeChecked();
      expect(screen.getByText(ID)).not.toBeVisible();
      expect(engine.actOnPqFirstEnrolment).not.toHaveBeenCalled();
    }
  );

  it.each([
    ["acknowledge", notice(), "Sign for notice with this wallet"],
    ["confirm", ready({ acknowledged_by: OTHER }), "Confirm with this wallet"],
  ] as const)(
    "lets an eligible second wallet %s on the proven starting device",
    async (action, request, label) => {
      const engine = show(state(request), {
        firstLocalRequestId: ID,
        firstWallet: OTHER,
      });
      expect(
        screen.getByText(/reviewing it here with a different wallet/u)
      ).toBeVisible();
      expect(
        screen.queryByText(
          /Comparison code|Compare all 12 digits|both codes match/u
        )
      ).toBeNull();
      expect(screen.queryByText("4659 4690 7355")).toBeNull();
      expect(screen.getByRole("button", { name: label })).toBeDisabled();
      fireEvent.click(
        screen.getByRole("checkbox", { name: /review it with this wallet/u })
      );
      click(label);
      await waitFor(() =>
        expect(engine.actOnPqFirstEnrolment).toHaveBeenCalledWith({
          requestId: ID,
          action,
          actor: OTHER,
        })
      );
    }
  );

  it("never treats a cancellation-only wallet as a second proof on the starter", () => {
    show(state(notice({ eligible_actors: [PRIOR] })), {
      firstLocalRequestId: ID,
      firstWallet: OTHER,
    });
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.getByText("4659 4690 7355")).toBeVisible();
    expect(getButton("Cancel request with this wallet")).toBeEnabled();
  });

  it("keeps leading zeroes and binds the fixed challenge independent of the receipt", () => {
    const request = notice({ request_id: "0x" + "07".repeat(32) });
    expect(firstComparisonCode(request)).toBe("0802 0479 9109");
    expect(firstComparisonCode(ready())).toBe(firstComparisonCode(notice()));
    expect(
      firstComparisonCode(ready({ confirm_challenge: "0x" + "ab".repeat(32) }))
    ).toBe("4659 4690 7355");
    for (const key of [
      "request_id",
      "device_key",
      "root_key_hash",
      "expected_backup_id",
      "challenge",
    ] as const) {
      const different = { ...request, [key]: request[key].slice(0, -1) + "a" };
      expect(firstComparisonCode(different)).not.toBe(
        firstComparisonCode(request)
      );
    }
  });

  it.each([
    ["self key without a local record", DEVICE, null],
    ["self key with a different request", DEVICE, ROOT],
  ] as const)(
    "offers cancellation and refresh but no approval for %s",
    async (_label, firstDeviceKey, firstLocalRequestId) => {
      const engine = show(state(ready()), {
        firstDeviceKey,
        firstLocalRequestId,
        firstWallet: OTHER,
      });
      expect(screen.getByRole("alert")).toBeVisible();
      expect(screen.queryByText("Comparison code")).toBeNull();
      expect(screen.queryByText("4659 4690 7355")).toBeNull();
      expect(screen.queryByRole("checkbox")).toBeNull();
      expect(getButton("Refresh request")).toBeEnabled();
      for (const button of screen.getAllByRole("button"))
        expect(button).toHaveTextContent(/^(Cancel request|Refresh request)/u);
      click("Cancel request on this device");
      await waitFor(() =>
        expect(engine.actOnPqFirstEnrolment).toHaveBeenCalledWith({
          requestId: ID,
          actor: firstDeviceKey,
          action: "cancel",
        })
      );
    }
  );

  it("blocks the exact recorded ID on a different device key without claiming an earlier request", () => {
    const engine = show(state(ready()), {
      firstDeviceKey: PRIOR,
      firstLocalRequestId: ID,
      firstWallet: OTHER,
    });
    expect(screen.getByRole("alert")).toHaveTextContent(
      /isn't the request you started/u
    );
    expect(screen.queryByText(/earlier request/u)).toBeNull();
    expect(screen.queryByText("4659 4690 7355")).toBeNull();
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(
      screen.queryByRole("button", { name: /^(Sign for|Confirm)/u })
    ).toBeNull();
    expect(getButton("Cancel request on this device")).toBeEnabled();
    expect(getButton("Refresh request")).toBeEnabled();
    expect(engine.actOnPqFirstEnrolment).not.toHaveBeenCalled();
  });

  it("only identifies the local request and hides the code after replacement", () => {
    const engine = show(state(notice()), { firstLocalRequestId: ID });
    expect(
      screen.getByText(/You started this request on this device/u)
    ).toBeVisible();
    const replacement = notice({ request_id: ROOT });
    act(() =>
      engine.update({
        pq: pqState({
          firstEnrolment: state(replacement),
          firstLocalRequestId: ID,
        }),
      })
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      /isn't the request you started/u
    );
    expect(screen.queryByText(firstComparisonCode(replacement))).toBeNull();
    expect(screen.queryByText(/You started this request/u)).toBeNull();
    expect(getButton("Cancel request on this device")).toBeEnabled();
  });

  it("uses the device list for the other device's name and date", () => {
    const engine = show(state(notice()), { firstDeviceKey: PRIOR });
    act(() =>
      engine.update({
        devices: [
          device({
            deviceKey: DEVICE,
            label: "Desk browser",
            createdAt: Date.UTC(2024, 4, 8, 12),
            wallet: PRIMARY,
          }),
        ],
      })
    );
    expect(
      screen.getByText("This request came from another device.")
    ).toBeVisible();
    expect(screen.getByText("Desk browser")).toBeVisible();
    expect(screen.getByText(/Added .*2024/u)).toBeVisible();
    expect(screen.queryByText(/isn't in your device list/u)).toBeNull();
  });

  it("recovers an unavailable local lookup on refresh without restoring consent", async () => {
    const firstEnrolment = state(notice());
    const engine = show(firstEnrolment, { firstDeviceKey: PRIOR });
    fireEvent.click(screen.getByRole("checkbox"));
    act(() =>
      engine.update({ pq: pqState({ firstDeviceKey: PRIOR, firstEnrolment }) })
    );
    expect(screen.getByRole("alert")).toHaveTextContent(/can't verify/u);
    expect(screen.queryByText("Comparison code")).toBeNull();
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(engine.actOnPqFirstEnrolment).not.toHaveBeenCalled();
    jest
      .mocked(engine.refreshPqFirstEnrolment)
      .mockImplementationOnce(async () => {
        engine.update({
          pq: pqState({
            firstDeviceKey: PRIOR,
            firstEnrolment,
            firstLocalRequestId: null,
          }),
        });
      });
    click("Refresh request");
    expect(await screen.findByRole("checkbox")).not.toBeChecked();
    expect(engine.refreshPqFirstEnrolment).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText("4659 4690 7355")).toBeVisible();
    expect(engine.actOnPqFirstEnrolment).not.toHaveBeenCalled();
  });

  it("does not offer signing with a stale local device key", () => {
    const engine = show(state(notice()), {
      firstDeviceKey: PRIOR,
      firstWallet: OTHER,
    });
    act(() => engine.update({ thisDevice: null }));
    expect(screen.getByRole("alert")).toHaveTextContent(/can't verify/u);
    expect(screen.queryByText("Comparison code")).toBeNull();
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Cancel request on this device" })
    ).toBeNull();
    expect(getButton("Cancel request with this wallet")).toBeEnabled();
  });

  it("hides a different identity's request", () => {
    show(state(notice(), { profile_id: "someone-else" }));
    expect(screen.queryByText(ID)).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it.each([false, true])(
    "requires verified signer history without a prompt in inbox=%s",
    (inbox) => {
      show(state(null, { has_independent_proof: false }), {}, inbox);
      expect(screen.getByText(CONTRACT_LIMITS)).toBeVisible();
      expect(
        screen.getByText(
          "Your primary wallet must stay the same for 48 hours before you make a request. Your other device must have been registered for at least 48 hours. To use another wallet, we need to verify that the wallets linked to your identity stayed the same for at least 48 hours. Try again once that's true."
        )
      ).toBeVisible();
      expect(
        screen.getByText(
          "You need another device or wallet you already used with this identity to confirm it's you. We can't turn on chat protection yet. Your existing chats stay as they are."
        )
      ).toBeVisible();
      expect(screen.queryByRole("button")).toBeNull();
    }
  );

  it.each([false, true])(
    "explains wallet and device eligibility once per open notice in inbox=%s",
    (inbox) => {
      show(state(notice()), { firstDeviceKey: PRIOR }, inbox);
      expect(
        screen.getByText(
          "Use another device registered at least 48 hours before the request, or another wallet whose links to this identity stayed the same for at least 48 hours before the request. Signing in again with the same wallet doesn't count."
        )
      ).toBeVisible();
      expect(screen.getByText(CONTRACT_LIMITS)).toBeVisible();
      expect(
        screen.queryByText(/Your primary wallet must stay the same/u)
      ).toBeNull();
    }
  );

  it("keeps a linked wallet's cancellation separate from the eligible device", async () => {
    const engine = show(state(notice({ eligible_actors: [PRIOR] })), {
      firstWallet: OTHER,
      firstDeviceKey: PRIOR,
    });
    expect(
      screen.queryByRole("button", { name: "Sign for notice with this wallet" })
    ).toBeNull();
    expect(getButton("Sign for notice on this device")).toBeDisabled();
    click("Cancel request with this wallet");
    await waitFor(() =>
      expect(engine.actOnPqFirstEnrolment).toHaveBeenCalledWith({
        requestId: ID,
        action: "cancel",
        actor: OTHER,
      })
    );
  });

  it.each([notice(), ready({ acknowledged_by: OTHER })])(
    "never infers proof eligibility from a linked wallet or its cancellation rights",
    (n) => {
      show(state({ ...n, eligible_actors: [PRIOR] }), {
        firstWallet: OTHER,
        firstDeviceKey: "0x" + "ab".repeat(32),
      });
      expect(
        screen.queryByRole("button", {
          name: "Sign for notice with this wallet",
        })
      ).toBeNull();
      expect(
        screen.queryByRole("button", { name: "Confirm with this wallet" })
      ).toBeNull();
      expect(getButton("Cancel request with this wallet")).toBeEnabled();
    }
  );

  it("does not count the requesting device itself even if it is five days old", () => {
    const soleDevice = device({
      deviceKey: DEVICE,
      isThisDevice: true,
      wallet: PRIMARY,
      createdAt: NOW - 5 * DAY,
    });
    const engine = createFakeE2eeEngine({
      thisDevice: soleDevice,
      devices: [soleDevice],
      pq: pqState({
        firstEnrolment: state(null, { has_independent_proof: false }),
      }),
    });
    render(
      <E2eeTestProvider value={contextFor(engine)}>
        <E2eePqNudgeBanner />
      </E2eeTestProvider>
    );
    expect(
      screen.getByText(
        "You need another device or wallet you already used with this identity to confirm it's you. We can't turn on chat protection yet. Your existing chats stay as they are."
      )
    ).toBeVisible();
    expect(screen.queryByRole("button")).toBeNull();
    expect(engine.enrolPq).not.toHaveBeenCalled();
  });

  it("requires the primary wallet before offering a new request", () => {
    show(state(null), { firstWallet: OTHER });
    expect(screen.getByText(/Connect your primary wallet/u)).toHaveTextContent(
      PRIMARY
    );
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("shows the exact proposal and allows no receipt from the requesting wallet or a fresh device", () => {
    const engine = show(
      state(notice()),
      { firstDeviceKey: "0x" + "ab".repeat(32) },
      true
    );
    expect(
      screen.getByText(
        "Check your other devices for a notice. After 48 hours, confirm this request from a different device or wallet you already used. If you didn't ask for this, cancel the request."
      )
    ).toBeVisible();
    expect(screen.getByText("4659 4690 7355")).toBeVisible();
    expect(screen.getByText("Expires")).toBeVisible();
    expect(screen.getByText(ID)).not.toBeVisible();
    fireEvent.click(screen.getByText("Details"));
    const wallets = screen.getAllByText(PRIMARY);
    expect(wallets).toHaveLength(2);
    for (const wallet of wallets) expect(wallet).toBeVisible();
    for (const field of [
      DEVICE,
      ID,
      ROOT,
      SELF_ID,
      notice().expected_backup_id,
    ])
      expect(screen.getByText(field)).toBeVisible();
    expect(
      screen.queryByRole("button", { name: /Sign for notice|Confirm/u })
    ).toBeNull();
    expect(engine.actOnPqFirstEnrolment).not.toHaveBeenCalled();
  });

  it.each([0, -1])(
    "keeps cancellation when the receipt wait would reach or exceed expiry (offset %i ms)",
    (offset) => {
      show(state(notice({ expires_at: NOW + 2 * DAY + offset })), {
        firstDeviceKey: PRIOR,
        firstWallet: OTHER,
      });
      expect(
        screen.queryByRole("button", { name: /^Sign for notice/u })
      ).toBeNull();
      expect(screen.queryByText(/Sign for the notice only/u)).toBeNull();
      expect(screen.queryByRole("checkbox")).toBeNull();
      expect(getButton("Cancel request on this device")).toBeEnabled();
      expect(getButton("Cancel request with this wallet")).toBeEnabled();
    }
  );

  it("offers a receipt only while the wait ends before expiry", () => {
    show(state(notice({ expires_at: NOW + 2 * DAY + 1 })), {
      firstDeviceKey: PRIOR,
    });
    expect(getButton("Sign for notice on this device")).toBeDisabled();
    act(() => {
      jest.advanceTimersByTime(60_000);
    });
    expect(
      screen.queryByRole("button", { name: /^Sign for notice/u })
    ).toBeNull();
    expect(getButton("Cancel request on this device")).toBeEnabled();
  });

  it.each([
    [null, "This request came from another device."],
    [
      ROOT,
      "This device started an earlier request. This one came from another device.",
    ],
  ] as const)(
    "reviews a newer request from another device with local record %s",
    async (firstLocalRequestId, source) => {
      const engine = show(state(notice()), {
        firstDeviceKey: PRIOR,
        firstLocalRequestId,
      });
      expect(screen.getByText(source)).toBeVisible();
      expect(
        screen.getByText("The requesting device isn't in your device list.")
      ).toBeVisible();
      expect(screen.getByText("4659 4690 7355")).toBeVisible();
      expect(screen.queryByRole("alert")).toBeNull();
      expect(getButton("Sign for notice on this device")).toBeDisabled();
      fireEvent.click(screen.getByRole("checkbox"));
      click("Sign for notice on this device");
      await waitFor(() =>
        expect(engine.actOnPqFirstEnrolment).toHaveBeenCalledWith({
          requestId: ID,
          action: "acknowledge",
          actor: PRIOR,
        })
      );
      expect(engine.enrolPq).not.toHaveBeenCalled();
    }
  );

  it("resets the check if the signed proposal changes", () => {
    const engine = show(state(notice()), {
      firstDeviceKey: PRIOR,
      firstWallet: OTHER,
    });
    fireEvent.click(screen.getByRole("checkbox"));
    act(() =>
      engine.update({
        pq: pqState({
          firstWallet: OTHER,
          firstDeviceKey: PRIOR,
          firstLocalRequestId: null,
          firstEnrolment: state(notice({ request_id: "0x" + "ff".repeat(32) })),
        }),
      })
    );
    expect(screen.getByRole("checkbox")).not.toBeChecked();
    expect(getButton("Sign for notice with this wallet")).toBeDisabled();
    expect(engine.actOnPqFirstEnrolment).not.toHaveBeenCalled();
  });

  it.each([
    ["one millisecond early", ready({ confirm_after: NOW + 1 })],
    [
      "less than 48 hours since the request",
      ready({ created_at: NOW - 2 * DAY + 1 }),
    ],
    ["still waiting after 48 hours", ready({ status: "waiting" })],
    ["no challenge", ready({ confirm_challenge: null })],
    ["different receipt signer", ready({ acknowledged_by: OTHER })],
    ["frozen after wallet change", ready({ status: "frozen" })],
    ["expired", ready({ expires_at: NOW })],
    ["cancelled", ready({ status: "cancelled" })],
  ] as const)("does not confirm when %s", (_label, request) => {
    const engine = show(state(request), { firstDeviceKey: PRIOR });
    expect(screen.queryByRole("button", { name: /^Confirm/u })).toBeNull();
    expect(engine.actOnPqFirstEnrolment).not.toHaveBeenCalled();
  });

  it("requires a separate click at the boundary with the receipt signer", async () => {
    const engine = show(state(ready()), { firstDeviceKey: PRIOR });
    expect(engine.actOnPqFirstEnrolment).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("checkbox"));
    click("Confirm on this device");
    await waitFor(() =>
      expect(engine.actOnPqFirstEnrolment).toHaveBeenCalledWith({
        requestId: ID,
        action: "confirm",
        actor: PRIOR,
      })
    );
    expect(screen.queryByText("On")).toBeNull();
  });

  it("reports no delivery after expiry without offering approval", () => {
    show(state(notice({ status: "expired" })));
    expect(
      screen.getByText(
        "We couldn't deliver the security notice. Nothing has changed."
      )
    ).toBeVisible();
    expect(
      screen.queryByRole("button", { name: /^Confirm|^Sign for/u })
    ).toBeNull();
  });

  it.each([
    ["Cancel request with this wallet", OTHER],
    ["Cancel request on this device", PRIOR],
  ])("keeps %s available when first enrolment pauses", async (name, actor) => {
    const engine = show(state(ready(), { enabled: false }), {
      firstWallet: OTHER,
      firstDeviceKey: PRIOR,
      enrolmentEnabled: false,
    });
    expect(screen.queryByRole("button", { name: /^Confirm/u })).toBeNull();
    click(name);
    await waitFor(() =>
      expect(engine.actOnPqFirstEnrolment).toHaveBeenCalledWith({
        requestId: ID,
        action: "cancel",
        actor,
      })
    );
  });

  it.each([
    [
      new E2eeError("E2EE_SIGNATURE_REJECTED"),
      "You declined the signature in your wallet. Nothing changed. Refresh the request to try again.",
    ],
    [
      new E2eeError("E2EE_PQ_UNAVAILABLE"),
      "Turning this on isn't available right now. Try again later.",
    ],
    [
      new E2eeApiError({ status: 429, message: "private" }),
      "Too many attempts. Wait a while before trying again.",
    ],
    [
      new E2eeApiError({
        status: 409,
        code: "E2EE_PQ_CONFLICT",
        reason: "request_used",
        message: "private",
      }),
      "This request has already been used. Check chat protection in Devices & security.",
    ],
    [
      new E2eeApiError({
        status: 409,
        code: "E2EE_PQ_CONFLICT",
        reason: "request_changed",
        message: "private",
      }),
      "This request changed. Refresh it and compare the codes again.",
    ],
  ] as const)("explains a known action error %s", async (error, message) => {
    const engine = show(state(notice()), {
      firstDeviceKey: PRIOR,
      firstWallet: OTHER,
    });
    jest.mocked(engine.actOnPqFirstEnrolment).mockRejectedValueOnce(error);
    fireEvent.click(screen.getByRole("checkbox"));
    click("Sign for notice with this wallet");
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(screen.getByRole("checkbox")).not.toBeChecked();
    expect(getButton("Cancel request with this wallet")).toBeEnabled();
    expect(engine.actOnPqFirstEnrolment).toHaveBeenCalledTimes(1);
  });

  it.each([
    new E2eeError("E2EE_PQ_BAD_RESPONSE"),
    new E2eeApiError({ status: 0, message: "offline" }),
    new E2eeApiError({ status: 503, message: "unknown" }),
    new TypeError("network"),
  ])(
    "requires a successful refresh and a new check after an ambiguous write %s",
    async (error) => {
      const engine = show(state(notice()), { firstDeviceKey: PRIOR });
      jest.mocked(engine.actOnPqFirstEnrolment).mockRejectedValueOnce(error);
      fireEvent.click(screen.getByRole("checkbox"));
      click("Sign for notice on this device");
      expect(await screen.findByRole("alert")).toHaveTextContent(
        /verify the result/u
      );
      expect(screen.getByRole("checkbox")).toBeDisabled();
      jest
        .mocked(engine.refreshPqFirstEnrolment)
        .mockRejectedValueOnce(new TypeError("offline"));
      click("Refresh request");
      await waitFor(() => expect(getButton("Refresh request")).toBeEnabled());
      expect(screen.getByRole("checkbox")).toBeDisabled();
      click("Refresh request");
      await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
      expect(screen.getByRole("checkbox")).toBeEnabled();
      expect(screen.getByRole("checkbox")).not.toBeChecked();
      expect(getButton("Sign for notice on this device")).toBeDisabled();
      expect(engine.actOnPqFirstEnrolment).toHaveBeenCalledTimes(1);
    }
  );

  it("only refreshes the notice when asked", async () => {
    const engine = show(state(notice()), { firstLocalRequestId: ID });
    click("Refresh request");
    await waitFor(() =>
      expect(engine.refreshPqFirstEnrolment).toHaveBeenCalledTimes(1)
    );
    expect(engine.actOnPqFirstEnrolment).not.toHaveBeenCalled();
  });
});
