import { t } from "@/i18n/messages";
import { AuthContext } from "@/components/auth/Auth";
import { ReactQueryWrapperContext } from "@/components/react-query-wrapper/ReactQueryWrapper";
import QuorumProposalDropModal from "@/components/waves/quorum/QuorumProposalDropModal";
import {
  ActiveDropAction,
  type ActiveDropState,
} from "@/types/dropInteractionTypes";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

jest.mock("next/dynamic", () => ({
  __esModule: true,
  default: () => () => null,
}));

jest.mock("@/hooks/useDeviceInfo", () => ({
  __esModule: true,
  default: jest.fn(() => ({ isApp: false })),
}));

jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: jest.fn(() => ({
    isSafeWallet: false,
    address: null,
  })),
}));

const mockSignDrop = jest.fn(async () => ({
  success: true,
  signature: "0xabc",
}));
jest.mock("@/hooks/drops/useDropSignature", () => ({
  useDropSignature: jest.fn(() => ({ signDrop: mockSignDrop })),
}));

jest.mock("@/contexts/wave/MyStreamContext", () => ({
  useMyStreamActions: jest.fn(() => ({
    processIncomingDrop: jest.fn(),
  })),
}));

jest.mock("@/components/waves/CreateDropReplyingWrapper", () => ({
  __esModule: true,
  default: () => null,
}));

let mockChainWaves = false;
jest.mock("@/hooks/useWavesMovePhase", () => ({
  ...jest.requireActual("@/hooks/useWavesMovePhase"),
  useChainWavesActive: () => mockChainWaves,
}));

jest.mock("@/lib/chain-identity/gateway", () => {
  const actual = jest.requireActual("@/lib/chain-identity/gateway");
  return {
    ...actual,
    chainGateway: { ...actual.chainGateway, getReadiness: jest.fn() },
  };
});
const mockGetReadiness = jest.requireMock("@/lib/chain-identity/gateway")
  .chainGateway.getReadiness as jest.Mock;
const mockSetToast = jest.fn();
const CATCHING_UP =
  "The 6529 Network connection is catching up, so nothing was signed. Try again once it has caught up.";

jest.mock(
  "@/components/drops/view/part/DropPartMarkdownWithPropLogger",
  () => ({
    __esModule: true,
    default: ({ partContent }: { partContent: string }) => <p>{partContent}</p>,
  })
);

const wave = {
  id: "wave-1",
  name: "QUORUM",
  participation: {
    signature_required: false,
    terms: null,
    authenticated_user_eligible: true,
  },
  voting: {
    authenticated_user_eligible: true,
    credit_type: "REP",
    period: {},
    forbid_negative_votes: false,
  },
  chat: {
    authenticated_user_eligible: true,
  },
  description_drop: { id: "description" },
  metrics: {},
  wave: {},
} as any;

const renderModal = (
  submitDrop = jest.fn(),
  modalWave = wave,
  onClose = jest.fn(),
  activeDrop: ActiveDropState | null = null
) => {
  render(
    <AuthContext.Provider
      value={
        {
          requestAuth: async () => ({ success: true }),
          setToast: mockSetToast,
          connectedProfile: null,
        } as any
      }
    >
      <ReactQueryWrapperContext.Provider
        value={{ addOptimisticDrop: jest.fn(async () => {}) } as any}
      >
        <QuorumProposalDropModal
          isOpen
          activeDrop={activeDrop}
          onCancelReplyQuote={jest.fn()}
          wave={modalWave}
          dropId={null}
          submitDrop={submitDrop}
          onClose={onClose}
        />
      </ReactQueryWrapperContext.Provider>
    </AuthContext.Provider>
  );
};

describe("QuorumProposalDropModal", () => {
  it("renders accessible labels and placeholders in the preferred language", () => {
    const languages = jest
      .spyOn(navigator, "languages", "get")
      .mockReturnValue(["es-ES"]);
    try {
      renderModal();
      const title = t("es-ES", "waves.composition.quorumProposal.title.label");
      const hint = t(
        "es-ES",
        "waves.composition.quorumProposal.title.placeholder"
      );
      expect(title).not.toBe("Title");
      expect(hint).not.toBe("QUORUM Proposal Template (Governance)");
      expect(screen.getByRole("textbox", { name: title })).toHaveAttribute(
        "placeholder",
        hint
      );
    } finally {
      languages.mockRestore();
    }
  });

  it("only asks to discard when the form has input and keeps it when editing resumes", async () => {
    const user = userEvent.setup();
    const onClose = jest.fn();
    renderModal(jest.fn(), wave, onClose);

    await user.click(screen.getByRole("button", { name: "Close modal" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    onClose.mockClear();

    await user.type(screen.getByLabelText("Summary"), "Keep this draft.");
    await user.keyboard("{Escape}");
    const discard = await screen.findByRole("dialog", {
      name: "Discard your changes?",
    });
    expect(onClose).not.toHaveBeenCalled();
    await user.click(
      within(discard).getByRole("button", { name: "Keep editing" })
    );
    expect(screen.getByLabelText("Summary")).toHaveValue("Keep this draft.");

    await user.click(screen.getByRole("button", { name: "Close modal" }));
    await user.click(
      await screen.findByRole("button", { name: "Discard changes" })
    );
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText("Summary")).toHaveValue("");
  });

  it("builds markdown and submits one participatory drop part", async () => {
    const user = userEvent.setup();
    const submitDrop = jest.fn();
    renderModal(submitDrop);

    await user.type(screen.getByLabelText("Summary"), "Coordinate proposals.");
    expect(screen.getByLabelText("Summary")).toHaveValue(
      "Coordinate proposals."
    );
    for (let i = 0; i < 4; i += 1) {
      await user.click(screen.getByRole("button", { name: "Next" }));
    }

    expect(screen.getByText(/Coordinate proposals./)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Submit Proposal" }));

    await waitFor(() => expect(submitDrop).toHaveBeenCalledTimes(1));
    const submitBody = submitDrop.mock.calls[0][0];
    expect(submitBody.drop.title).toBeNull();
    expect(submitBody.drop.drop_type).toBe("PARTICIPATORY");
    expect(submitBody.drop.parts).toHaveLength(1);
    expect(submitBody.drop.parts[0].content).toContain(
      "# Untitled QUORUM Proposal"
    );
    expect(submitBody.drop.parts[0].content).toContain("Coordinate proposals.");
  });

  it("keeps a pending proposal open and preserves its fields after a failed submit", async () => {
    const user = userEvent.setup();
    const submitDrop = jest.fn();
    const onClose = jest.fn();
    renderModal(submitDrop, wave, onClose);

    await user.type(screen.getByLabelText("Summary"), "Keep this if it fails.");
    for (let i = 0; i < 4; i += 1) {
      await user.click(screen.getByRole("button", { name: "Next" }));
    }
    await user.click(screen.getByRole("button", { name: "Submit Proposal" }));
    await waitFor(() => expect(submitDrop).toHaveBeenCalledTimes(1));

    expect(screen.getByRole("button", { name: "Close modal" })).toBeDisabled();
    await user.keyboard("{Escape}");
    expect(
      screen.queryByRole("dialog", { name: "Discard your changes?" })
    ).toBeNull();
    expect(onClose).not.toHaveBeenCalled();

    act(() => submitDrop.mock.calls[0][0].onError());
    expect(
      screen.getByRole("button", { name: "Submit Proposal" })
    ).toBeEnabled();
    expect(screen.getByText("Keep this if it fails.")).toBeVisible();
  });

  it("signs the client_drop_id it submits", async () => {
    const user = userEvent.setup();
    const submitDrop = jest.fn();
    renderModal(submitDrop, {
      ...wave,
      participation: { ...wave.participation, signature_required: true },
    });

    await user.type(screen.getByLabelText("Summary"), "Signed proposal.");
    for (let i = 0; i < 4; i += 1) {
      await user.click(screen.getByRole("button", { name: "Next" }));
    }
    await user.click(screen.getByRole("button", { name: "Submit Proposal" }));

    await waitFor(() => expect(submitDrop).toHaveBeenCalledTimes(1));
    const submitted = submitDrop.mock.calls[0][0].drop;
    expect(submitted.client_drop_id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
    );
    expect(submitted.signature).toBe("0xabc");
    expect(mockSignDrop).toHaveBeenCalledWith(
      expect.objectContaining({
        drop: expect.objectContaining({
          client_drop_id: submitted.client_drop_id,
        }),
      })
    );
  });

  it.each([ActiveDropAction.REPLY, ActiveDropAction.QUOTE])(
    "keeps the existing %s reference on the proposal payload",
    async (action) => {
      const user = userEvent.setup();
      const submitDrop = jest.fn();
      renderModal(submitDrop, wave, jest.fn(), {
        action,
        drop: { id: "original-drop" } as ActiveDropState["drop"],
        partId: 2,
      });

      await user.type(screen.getByLabelText("Summary"), "Keep the reference.");
      for (let i = 0; i < 4; i += 1) {
        await user.click(screen.getByRole("button", { name: "Next" }));
      }
      await user.click(screen.getByRole("button", { name: "Submit Proposal" }));

      await waitFor(() => expect(submitDrop).toHaveBeenCalledTimes(1));
      const payload = submitDrop.mock.calls[0][0].drop;
      const reference = { drop_id: "original-drop", drop_part_id: 2 };
      if (action === ActiveDropAction.REPLY) {
        expect(payload.reply_to).toEqual(reference);
        expect(payload.parts[0].quoted_drop).toBeNull();
      } else {
        expect(payload.reply_to).toBeUndefined();
        expect(payload.parts[0].quoted_drop).toEqual(reference);
      }
    }
  );

  it("keeps submit disabled until the draft has content", async () => {
    const user = userEvent.setup();
    renderModal();

    for (let i = 0; i < 4; i += 1) {
      await user.click(screen.getByRole("button", { name: "Next" }));
    }

    expect(
      screen.getByRole("button", { name: "Submit Proposal" })
    ).toBeDisabled();
  });

  describe("in a wave on the 6529 Network that asks for signed drops", () => {
    beforeEach(() => {
      mockSignDrop.mockClear();
      mockGetReadiness.mockReset();
      mockSetToast.mockClear();
    });
    afterEach(() => {
      mockChainWaves = false;
    });

    const signedWave = (terms: string | null) => ({
      ...wave,
      participation: {
        ...wave.participation,
        signature_required: true,
        terms,
      },
    });
    const submit = async (submitDrop: jest.Mock, terms: string | null) => {
      const user = userEvent.setup();
      renderModal(submitDrop, signedWave(terms));
      await user.type(screen.getByLabelText("Summary"), "Held proposal.");
      for (let i = 0; i < 4; i += 1) {
        await user.click(screen.getByRole("button", { name: "Next" }));
      }
      await user.click(screen.getByRole("button", { name: "Submit Proposal" }));
    };

    it.each([
      ["without terms", null],
      ["with terms", "Sign these terms."],
    ])(
      "asks the wallet for nothing %s while the gateway catches up",
      async (_label, terms) => {
        mockChainWaves = true;
        mockGetReadiness.mockResolvedValue({
          ready: false,
          notReady: "behind",
        });
        const showTerms = jest.fn();
        document.addEventListener("showTermsModal", showTerms);
        const submitDrop = jest.fn();
        await submit(submitDrop, terms);

        await waitFor(() =>
          expect(mockSetToast).toHaveBeenCalledWith({
            type: "error",
            message: CATCHING_UP,
          })
        );
        document.removeEventListener("showTermsModal", showTerms);
        expect(mockSignDrop).not.toHaveBeenCalled();
        expect(showTerms).not.toHaveBeenCalled();
        expect(submitDrop).not.toHaveBeenCalled();
      }
    );

    it("checks the gateway before the wallet signs, then signs and sends", async () => {
      mockChainWaves = true;
      mockGetReadiness.mockResolvedValue({ ready: true });
      const submitDrop = jest.fn();
      await submit(submitDrop, null);

      await waitFor(() => expect(submitDrop).toHaveBeenCalledTimes(1));
      expect(mockSignDrop).toHaveBeenCalledTimes(1);
      expect(mockGetReadiness.mock.invocationCallOrder[0]).toBeLessThan(
        mockSignDrop.mock.invocationCallOrder[0]!
      );
      expect(mockSetToast).not.toHaveBeenCalled();
    });

    it("reads nothing in a wave whose writes stay on 6529.io", async () => {
      const submitDrop = jest.fn();
      await submit(submitDrop, null);

      await waitFor(() => expect(submitDrop).toHaveBeenCalledTimes(1));
      expect(mockGetReadiness).not.toHaveBeenCalled();
      expect(mockSignDrop).toHaveBeenCalledTimes(1);
    });
  });
});
