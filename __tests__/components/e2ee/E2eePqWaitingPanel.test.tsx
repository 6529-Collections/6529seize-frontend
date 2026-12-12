import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { E2eeConversationListPage } from "@/components/e2ee/list/E2eeConversationListPage";
import { E2eePqWaitingPanel } from "@/components/e2ee/pq/E2eePqWaitingPanel";
import { E2eeError } from "@/lib/e2ee/engine/errors";
import {
  contextFor,
  conversation,
  createFakeE2eeEngine,
  E2eeTestProvider,
  type FakeE2eeEngine,
  pqState,
} from "./fakeE2eeEngine";

// jsdom has no SubtleCrypto: a stand-in parser accepts one code.
const VALID_CODE = "valid recovery code";
const mockSecrets: Uint8Array[] = [];
jest.mock("@/lib/e2ee/backup/recovery-code", () => ({
  ...jest.requireActual("@/lib/e2ee/backup/recovery-code"),
  parseRecoveryCode: async (input: string) => {
    if (input !== "valid recovery code") {
      return null;
    }
    const secret = new Uint8Array(32).fill(5);
    mockSecrets.push(secret);
    return secret;
  },
}));
jest.mock("@/components/e2ee/conversation/E2eeEmojiProvider", () => ({
  E2eeEmojiProvider: ({ children }: { children: ReactNode }) => children,
  useE2eeEmojis: () => ({ sources: new Map(), native: new Map() }),
}));
jest.mock("@/components/device-signing/DeviceSecurityStatus", () => ({
  useDeviceSecurityState: () => ({
    proofGrant: null,
    proofRenewal: null,
    encryptionRenewal: null,
  }),
}));
jest.mock("@/hooks/device-signing/useEnableSignedMessages", () => ({
  useEnableSignedMessages: () => ({ canEnable: false, isEnabling: false }),
}));
jest.mock("@/hooks/useCreateModalState", () => ({
  __esModule: true,
  default: () => ({ isApp: false, openDirectMessage: jest.fn() }),
}));
jest.mock("next/navigation", () => ({
  usePathname: () => "/messages/encrypted",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({
    push: jest.fn(),
    replace: jest.fn(),
    prefetch: jest.fn(),
  }),
}));

const APPROVAL_CODE = "7K2M-QX9D-4HTR";

const waitingEngine = (
  overrides: Parameters<typeof pqState>[0] = {}
): FakeE2eeEngine =>
  createFakeE2eeEngine({
    pq: pqState({
      enrolled: true,
      thisDevice: { approved: false, approvalCode: APPROVAL_CODE },
      ...overrides,
    }),
  });

function renderPanel(engine: FakeE2eeEngine) {
  return render(
    <E2eeTestProvider value={contextFor(engine)}>
      <E2eePqWaitingPanel view={{ engine, pq: engine.getPqState() }} />
    </E2eeTestProvider>
  );
}

describe("E2eePqWaitingPanel", () => {
  beforeEach(() => {
    mockSecrets.length = 0;
    localStorage.clear();
  });

  it("shows this device's code large, with where to type it", () => {
    renderPanel(waitingEngine());
    expect(
      screen.getByRole("heading", { name: "Approve this device" })
    ).toBeVisible();
    expect(
      screen.getByText(
        "Open 6529.io on a device you already have and enter this code."
      )
    ).toBeVisible();
    const code = screen.getByRole("status", { name: "Approval code" });
    expect(code).toHaveTextContent(APPROVAL_CODE);
    expect(code).toHaveClass("tw-font-mono");
  });

  it("warns about a mismatched key without offering a code or hiding recovery", () => {
    renderPanel(
      waitingEngine({
        enrolmentEnabled: false,
        thisDevice: { keyConflict: true, approvalCode: null },
        signingWaits: true,
      })
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "The approval key listed for this device doesn’t match"
    );
    expect(screen.queryByText("Preparing this device’s code…")).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Prepare the code" })
    ).toBeNull();
    fireEvent.click(
      screen.getByRole("button", { name: "Use your recovery code instead" })
    );
    expect(screen.getByLabelText("Recovery code")).toBeVisible();
  });

  it("says the code is still being prepared before it is announced", () => {
    renderPanel(waitingEngine({ thisDevice: { approvalCode: null } }));
    expect(screen.getByText("Preparing this device’s code…")).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "Prepare the code" })
    ).toBeNull();
  });

  it("prepares the code on request where it can't be made in the background", async () => {
    const engine = waitingEngine({
      thisDevice: { approvalCode: null },
      signingWaits: true,
    });
    renderPanel(engine);
    expect(
      screen.getByText(
        "This browser can’t prepare the code in the background. It takes a moment, and the page pauses while it does."
      )
    ).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Prepare the code" }));
    await waitFor(() =>
      expect(engine.finishPqSigning).toHaveBeenCalledTimes(1)
    );
  });

  it("approves this device with the recovery code and wipes its secret", async () => {
    const engine = waitingEngine();
    renderPanel(engine);
    fireEvent.click(
      screen.getByRole("button", { name: "Use your recovery code instead" })
    );
    fireEvent.change(screen.getByLabelText("Recovery code"), {
      target: { value: VALID_CODE },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Approve this device" })
    );
    await waitFor(() =>
      expect(engine.approveThisDeviceWithRecoveryCode).toHaveBeenCalledTimes(1)
    );
    const [secret] = mockSecrets;
    expect(engine.approveThisDeviceWithRecoveryCode).toHaveBeenCalledWith(
      secret
    );
    await waitFor(() => expect(secret).toEqual(new Uint8Array(32)));
  });

  it("refuses a malformed code before asking the engine", async () => {
    const engine = waitingEngine();
    renderPanel(engine);
    fireEvent.click(
      screen.getByRole("button", { name: "Use your recovery code instead" })
    );
    fireEvent.change(screen.getByLabelText("Recovery code"), {
      target: { value: "not a code" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Approve this device" })
    );
    expect(
      await screen.findByText(
        "That doesn’t look like a recovery code. Check for typos and try again."
      )
    ).toBeVisible();
    expect(engine.approveThisDeviceWithRecoveryCode).not.toHaveBeenCalled();
  });

  it("explains a recovery code that isn't the one protection was turned on with", async () => {
    const engine = waitingEngine();
    (
      engine.approveThisDeviceWithRecoveryCode as jest.Mock
    ).mockRejectedValueOnce(new E2eeError("E2EE_PQ_WRONG_RECOVERY_CODE"));
    renderPanel(engine);
    fireEvent.click(
      screen.getByRole("button", { name: "Use your recovery code instead" })
    );
    fireEvent.change(screen.getByLabelText("Recovery code"), {
      target: { value: VALID_CODE },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Approve this device" })
    );
    expect(
      await screen.findByText(
        "That isn’t the recovery code you turned on post-quantum protection with. If you replaced your code since, use the earlier one."
      )
    ).toBeVisible();
    await waitFor(() => expect(mockSecrets[0]).toEqual(new Uint8Array(32)));
  });

  describe("in the encrypted inbox", () => {
    const renderInbox = (engine: FakeE2eeEngine) =>
      render(
        <E2eeTestProvider value={contextFor(engine)}>
          <E2eeConversationListPage />
        </E2eeTestProvider>
      );

    it("takes the place of an empty chat list while this device waits", () => {
      renderInbox(waitingEngine());
      expect(
        screen.getByRole("heading", { name: "Approve this device" })
      ).toBeVisible();
      expect(screen.queryByText("No encrypted chats yet")).toBeNull();
    });

    it("stays above the chats this device already has", () => {
      const engine = waitingEngine();
      engine.update({ conversations: [conversation()] });
      renderInbox(engine);
      expect(
        screen.getByRole("heading", { name: "Approve this device" })
      ).toBeVisible();
      expect(screen.getByText("Collectors")).toBeVisible();
    });

    it("asks to accept the profile's own new key before showing a code", async () => {
      const KEY_ID = `0x${"5e".repeat(32)}`;
      const engine = waitingEngine({
        ownKeyChange: {
          profileId: "profile-self",
          reason: "late",
          enrolmentId: KEY_ID,
        },
      });
      renderInbox(engine);
      expect(
        screen.getByRole("heading", {
          name: "Check your post-quantum protection",
        })
      ).toBeVisible();
      expect(
        screen.getByText(
          "You turned on post-quantum protection on another device after the cutoff."
        )
      ).toBeVisible();
      expect(
        screen.getByText("Accept it only if you made that change.")
      ).toBeVisible();
      // No code yet: until the key is accepted no approval would count.
      expect(screen.queryByText(APPROVAL_CODE)).toBeNull();
      expect(
        screen.queryByRole("heading", { name: "Approve this device" })
      ).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Accept" }));
      await waitFor(() =>
        expect(engine.acceptPqKey).toHaveBeenCalledWith("profile-self", KEY_ID)
      );
    });

    it("says when the key changed again before the accept", async () => {
      const engine = waitingEngine({
        ownKeyChange: {
          profileId: "profile-self",
          reason: "replaced",
          enrolmentId: `0x${"5e".repeat(32)}`,
        },
      });
      (engine.acceptPqKey as jest.Mock).mockRejectedValueOnce(
        new E2eeError("E2EE_PQ_KEY_CHANGED")
      );
      renderInbox(engine);
      expect(
        screen.getByText(
          "Your post-quantum protection changed on another device."
        )
      ).toBeVisible();
      fireEvent.click(screen.getByRole("button", { name: "Accept" }));
      expect(
        await screen.findByText(
          "Post-quantum protection changed again. Check the latest change before you accept it."
        )
      ).toBeVisible();
    });

    it.each([
      ["before this device's standing is checked", { checked: false }],
      ["once this device is approved", { thisDevice: { approved: true } }],
      ["while the profile has no protection", { enrolled: false }],
    ] as const)("shows nothing %s", (_name, overrides) => {
      renderInbox(waitingEngine(overrides));
      expect(
        screen.queryByRole("heading", { name: "Approve this device" })
      ).toBeNull();
    });
  });
});
