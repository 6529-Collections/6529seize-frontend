import * as browserLocale from "@/hooks/useBrowserLocale";
import * as dictionaries from "@/i18n/localeDictionaries";
import { t } from "@/i18n/messages";
import { ChainEntryPendingError } from "@/lib/chain-waves/entryWriters";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import CompetitionEntryForm from "@/components/competitions/CompetitionEntryForm";
import { getCreateWaveDropRequest } from "@/components/waves/create-wave/services/createWaveDropRequest";
import { ApiMediaUploadPurpose } from "@/generated/models/ApiMediaUploadPurpose";
import { createCompetitionEntry } from "@/services/api/competitions-api";

let mockRequiredMetadata: Array<{ name: string; type: string }> = [];
let mockTerms: string | null = null;
let mockAnonymousSubmissions = false;
let mockSignatureRequired = false;
let mockSubmitPermission = true;
let mockCompetitionOrigin: Record<string, unknown> = {};
const mockSign = jest.fn();
const mockSnapshot = {
  title: null,
  parts: [
    {
      content: "See #[Another wave] and @admins",
      media: [],
      quoted_drop: null,
    },
  ],
  metadata: [],
  referenced_nfts: [],
  mentioned_users: [],
  mentioned_waves: [
    { wave_id: "another-wave", wave_name_in_content: "Another wave" },
  ],
  hide_link_preview: true,
  signature: "old-signature",
  signer_address: "old-signer",
  is_safe_signature: true,
};
// What the editor holds now, when a test sets it apart from mockSnapshot.
let mockEditorSnapshot: typeof mockSnapshot | null = null;
// An editor that reports no change by itself: the test reports each one
// through the draft context the editor last rendered with.
let mockQuietEditor = false;
let mockLatestDraft: { readonly onChange: () => void } | null = null;
const mockSaveReceipt = jest.fn();
const mockDropEditorProps = jest.fn();
jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn() }),
}));
jest.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ isError: false }),
  useQueryClient: () => ({
    setQueryData: mockSaveReceipt,
    invalidateQueries: jest.fn().mockResolvedValue(undefined),
  }),
}));
const mockSetToast = jest.fn();
const mockRequestAuth = jest.fn(async () => ({ success: true }));
jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => ({
    connectedProfile: { id: "author" },
    activeProfileProxy: null,
    requestAuth: mockRequestAuth,
    setToast: mockSetToast,
  }),
}));
jest.mock("@/contexts/CompetitionContext", () => ({
  useCompetition: () => ({
    wave: {
      id: "wave",
      name: "Wave",
      picture: null,
      visibility: { scope: { group: null } },
      wave: { authenticated_user_eligible_for_admin: false },
    },
    competition: {
      id: "competition",
      config_version: 1,
      title: "Competition",
      lifecycle: "PUBLISHED",
      participation: {
        anonymous_submissions: mockAnonymousSubmissions,
        required_metadata: mockRequiredMetadata,
        required_media: [],
        signature_required: mockSignatureRequired,
        terms: mockTerms,
      },
      permissions: { submit: mockSubmitPermission },
      ...mockCompetitionOrigin,
    },
  }),
}));
const mockChainEntrySubmit = jest.fn();
const mockChainEntryEdit = jest.fn();
let mockChainEntriesActive = false;
jest.mock("@/components/chain-waves/useChainEntryWriters", () => ({
  useChainEntrySubmit: () =>
    mockChainEntriesActive ? mockChainEntrySubmit : null,
  useChainEntryEdit: () => (mockChainEntriesActive ? mockChainEntryEdit : null),
  invalidateChainEntryQueries: jest.fn().mockResolvedValue(undefined),
}));
const mockDraftStart = jest.fn();
const mockWhenIndexHasRead = jest.fn();
const mockHeldEntry = jest.fn((_waveId: unknown): unknown => null);
jest.mock("@/components/chain-waves/useHeldChainEntry", () => ({
  useHeldChainEntry: (waveId: unknown) => mockHeldEntry(waveId),
}));
jest.mock("@/lib/chain-waves/optimistic", () => ({
  ...jest.requireActual("@/lib/chain-waves/optimistic"),
  whenIndexHasRead: (txId: unknown, onPhase: unknown) =>
    mockWhenIndexHasRead(txId, onPhase),
}));
jest.mock("@/lib/chain-identity/active", () => ({
  ...jest.requireActual("@/lib/chain-identity/active"),
  isChainIdentityActive: jest.fn(() => false),
}));
jest.mock("@/hooks/competitions/useCompetitionQueries", () => ({
  useCompetitionViewer: () => "author:self",
}));
jest.mock("@/hooks/competitions/useCompetitionSignature", () => ({
  ...jest.requireActual("@/hooks/competitions/useCompetitionSignature"),
  useCompetitionSignature: () => mockSign,
}));
jest.mock("@/helpers/ProfileHelpers", () => ({
  profileAndConsolidationsToProfileMin: () => ({
    id: "author",
    handle: "author",
    primary_address: "0x123",
  }),
}));
jest.mock("@/components/utils/input/identity/IdentitySearch", () => ({
  __esModule: true,
  default: () => null,
  IdentitySearchSize: { MD: "md" },
}));
jest.mock("@/components/waves/CreateDropEmojiPickerLayerContext", () => ({
  CreateDropEmojiPickerLayerProvider: ({
    children,
  }: {
    children: React.ReactNode;
  }) => children,
}));
jest.mock(
  "@/components/drops/create/lexical/plugins/mentions/MentionSearchScopeContext",
  () => ({
    MentionSearchScopeProvider: ({ children }: { children: React.ReactNode }) =>
      children,
  })
);
jest.mock("@/components/drops/create/DropEditor", () => {
  const React = require("react");
  return {
    __esModule: true,
    default: React.forwardRef(
      (
        props: {
          onCanSubmitChange: (ready: boolean) => void;
          mediaUploadPurpose?: ApiMediaUploadPurpose;
        },
        ref: React.Ref<unknown>
      ) => {
        mockDropEditorProps(props);
        const draft = React.useContext(
          require("@/components/drops/create/CreateDropDraftContext")
            .CreateDropDraftContext
        );
        mockDraftStart(draft?.initialDrop ?? null);
        mockLatestDraft = draft;
        React.useImperativeHandle(ref, () => ({
          getDropSnapshot: () => mockEditorSnapshot ?? mockSnapshot,
        }));
        React.useEffect(() => {
          props.onCanSubmitChange(true);
        }, [props.onCanSubmitChange]);
        // As the editor does once it shows its start, before any input.
        const reported = React.useRef(false);
        React.useLayoutEffect(() => {
          if (reported.current) return;
          reported.current = true;
          draft?.onReady?.(mockEditorSnapshot ?? mockSnapshot);
        });
        // As the editor does on each change.
        React.useEffect(() => {
          if (!mockQuietEditor) draft?.onChange();
        });
        return null;
      }
    ),
  };
});
jest.mock(
  "@/components/waves/create-wave/services/createWaveDropRequest",
  () => ({
    getCreateWaveDropRequest: jest.fn(async () => ({
      title: null,
      parts: mockSnapshot.parts,
      metadata: [],
      referenced_nfts: [],
      mentioned_users: [],
      signature: null,
    })),
  })
);
jest.mock("@/services/api/competitions-api", () => ({
  competitionScope: () => ({}),
  createCompetitionEntry: jest.fn().mockResolvedValue({ id: "entry" }),
  invalidateCompetition: jest.fn().mockResolvedValue(undefined),
}));

beforeEach(() => {
  mockAnonymousSubmissions = false;
  mockSignatureRequired = false;
});

it("explains winner disclosure before submitting an anonymous entry", () => {
  mockAnonymousSubmissions = true;
  render(<CompetitionEntryForm onClose={jest.fn()} />);
  expect(
    screen.getByText(
      "Your identity will be revealed automatically if this submission wins. Information you include in the submission or its metadata remains visible."
    )
  ).toBeInTheDocument();
});

it("explains how to recover when an older upload cannot be submitted anonymously", async () => {
  mockAnonymousSubmissions = true;
  jest.mocked(createCompetitionEntry).mockRejectedValueOnce({
    status: 400,
    response: {
      body: { code: "ANONYMOUS_SUBMISSION_MEDIA_REUPLOAD_REQUIRED" },
    },
  });
  render(<CompetitionEntryForm onClose={jest.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: "Submit an entry" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Upload your media again, then retry this anonymous submission."
  );
});

it("says the wallet did not complete the signature when signing fails", async () => {
  mockSignatureRequired = true;
  mockSign.mockRejectedValueOnce(new Error("Request expired"));
  const callsBefore = jest.mocked(createCompetitionEntry).mock.calls.length;
  render(<CompetitionEntryForm onClose={jest.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: "Submit an entry" }));
  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("Your wallet didn’t complete the signature.");
  expect(alert).toHaveTextContent("Your input has been preserved.");
  expect(createCompetitionEntry).toHaveBeenCalledTimes(callsBefore);
});

it("reads a wallet's own rejection as a cancelled signature", async () => {
  mockSignatureRequired = true;
  mockSign.mockRejectedValueOnce({ code: 4001 });
  render(<CompetitionEntryForm onClose={jest.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: "Submit an entry" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "The wallet signature was cancelled."
  );
});

it("preserves wave and group mentions in the competition submission command and strips legacy signing fields", async () => {
  render(<CompetitionEntryForm onClose={jest.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: "Submit an entry" }));
  await waitFor(() => expect(createCompetitionEntry).toHaveBeenCalled());
  const body = jest.mocked(createCompetitionEntry).mock.calls[0]![1];
  expect(body.drop).toMatchObject({
    wave_id: "wave",
    drop_type: "PARTICIPATORY",
    mentioned_waves: mockSnapshot.mentioned_waves,
    mentioned_groups: ["ADMINS"],
    hide_link_preview: true,
    signature: null,
  });
  expect(body.drop).not.toHaveProperty("signer_address");
  expect(body.drop).not.toHaveProperty("is_safe_signature");
  expect(mockSaveReceipt).toHaveBeenCalledWith(
    expect.arrayContaining(["submission-receipt", "entry"]),
    { id: "entry" }
  );
});

it("uploads the entry's media as a decision entry, which keeps the original file", async () => {
  // Mocks are not cleared between tests in this file, so only calls made by
  // this test count.
  mockDropEditorProps.mockClear();
  jest.mocked(getCreateWaveDropRequest).mockClear();
  render(<CompetitionEntryForm onClose={jest.fn()} />);
  expect(mockDropEditorProps).toHaveBeenLastCalledWith(
    expect.objectContaining({
      mediaUploadPurpose: ApiMediaUploadPurpose.DecisionEntry,
    })
  );
  expect(getCreateWaveDropRequest).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Submit an entry" }));
  await waitFor(() =>
    expect(getCreateWaveDropRequest).toHaveBeenCalledTimes(1)
  );
  expect(jest.mocked(getCreateWaveDropRequest).mock.lastCall).toEqual([
    mockSnapshot,
    ApiMediaUploadPurpose.DecisionEntry,
  ]);
});

afterEach(() => {
  mockRequiredMetadata = [];
  mockTerms = null;
});

it("gives blank metadata requirements an accessible fallback name", () => {
  mockRequiredMetadata = [{ name: " ", type: "NUMBER" }];
  render(<CompetitionEntryForm onClose={jest.fn()} />);
  const field = screen.getByRole("spinbutton", {
    name: "Required information 1",
  });
  expect(field).toBeRequired();
  fireEvent.change(field, { target: { value: "1" } });
  fireEvent.change(field, { target: { value: "" } });
  expect(field).toHaveAttribute("aria-invalid", "true");
});

it("keeps submission terms separate from the checkbox accessible name", () => {
  mockTerms = "The complete competition participation terms.";
  render(<CompetitionEntryForm onClose={jest.fn()} />);
  const checkbox = screen.getByRole("checkbox", {
    name: "I agree to this decision’s terms.",
  });
  expect(checkbox).toHaveAccessibleDescription(mockTerms);
  expect(screen.getByText(mockTerms).closest("label")).toBeNull();
  fireEvent.click(checkbox);
  expect(checkbox).toBeChecked();
});

describe("on the 6529 Network", () => {
  beforeEach(() => {
    mockChainEntriesActive = true;
    mockChainEntrySubmit.mockReset().mockResolvedValue({ entryId: "0xentry" });
    mockWhenIndexHasRead.mockReset().mockResolvedValue(null);
    mockHeldEntry.mockReset().mockReturnValue(null);
    jest.mocked(createCompetitionEntry).mockClear();
  });

  afterEach(() => {
    mockChainEntriesActive = false;
  });

  it("sends the entry there, not to 6529.io's competition route", async () => {
    const onClose = jest.fn();
    render(<CompetitionEntryForm onClose={onClose} />);
    fireEvent.click(screen.getByRole("button", { name: "Submit an entry" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(mockChainEntrySubmit).toHaveBeenCalledWith({
      request: expect.objectContaining({
        wave_id: "wave",
        drop_type: "PARTICIPATORY",
        mentioned_groups: ["ADMINS"],
        signature: null,
      }),
      terms: null,
      onStage: expect.any(Function),
    });
    expect(createCompetitionEntry).not.toHaveBeenCalled();
    // Done once a block holds it, with the note until its block is final.
    expect(mockSetToast).toHaveBeenCalledWith({
      title: "Done",
      description: "In a block. The network can still replace it.",
      type: "success",
    });
  });

  it("holds a form opened anew while an entry in the wave isn't final", () => {
    mockHeldEntry.mockImplementation((waveId) =>
      waveId === "wave" ? { phase: "in_block" } : null
    );
    render(<CompetitionEntryForm onClose={jest.fn()} />);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Done. Final in a few minutes."
    );
    expect(
      screen.getByRole("button", { name: "Submit an entry" })
    ).toBeDisabled();
  });

  it("holds the form at Done until 6529.io has likely listed the entry", async () => {
    const TX = `0x${"7e".repeat(32)}`;
    let listed!: (phase: string | null) => void;
    mockWhenIndexHasRead.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          listed = resolve;
        })
    );
    mockChainEntrySubmit.mockResolvedValue({ entryId: "0xentry", txId: TX });
    const onClose = jest.fn();
    render(<CompetitionEntryForm onClose={onClose} />);
    fireEvent.click(screen.getByRole("button", { name: "Submit an entry" }));
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Done. Final in a few minutes."
    );
    expect(mockWhenIndexHasRead).toHaveBeenCalledWith(TX, expect.any(Function));
    expect(onClose).not.toHaveBeenCalled();
    // The line follows the entry back to waiting for a block.
    const onPhase = mockWhenIndexHasRead.mock.calls[0][1] as (
      phase: string
    ) => void;
    act(() => onPhase("waiting"));
    expect(screen.getByRole("status")).toHaveTextContent(
      "Waiting for a block."
    );
    act(() => onPhase("in_block"));
    // Nothing more is sent meanwhile; the form can still be closed.
    expect(
      screen.getByRole("button", { name: "Submit an entry" })
    ).toBeDisabled();
    await act(async () => listed("final"));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it("stops saying done and holding when a block not final refuses the entry", async () => {
    const TX = `0x${"7e".repeat(32)}`;
    mockWhenIndexHasRead.mockImplementationOnce(() => new Promise(() => {}));
    mockChainEntrySubmit.mockResolvedValue({ entryId: "0xentry", txId: TX });
    render(<CompetitionEntryForm onClose={jest.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Submit an entry" }));
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Done. Final in a few minutes."
    );
    const onPhase = mockWhenIndexHasRead.mock.calls[0][1] as (
      phase: string,
      refused: boolean
    ) => void;
    act(() => onPhase("in_block", true));
    expect(
      screen.queryByText("Done. Final in a few minutes.")
    ).not.toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Submit an entry" })
      ).toBeEnabled()
    );
    // If the refusal doesn't stand, the form says done again.
    act(() => onPhase("in_block", false));
    expect(screen.getByRole("status")).toHaveTextContent(
      "Done. Final in a few minutes."
    );
  });

  it("refreshes the lists once the entry is listed, even after the form was closed", async () => {
    const { invalidateChainEntryQueries } = jest.requireMock(
      "@/components/chain-waves/useChainEntryWriters"
    );
    let listed!: (phase: string | null) => void;
    mockWhenIndexHasRead.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          listed = resolve;
        })
    );
    mockChainEntrySubmit.mockResolvedValue({
      entryId: "0xentry",
      txId: `0x${"7e".repeat(32)}`,
    });
    const onClose = jest.fn();
    const { unmount } = render(<CompetitionEntryForm onClose={onClose} />);
    fireEvent.click(screen.getByRole("button", { name: "Submit an entry" }));
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Done. Final in a few minutes."
    );
    // Closed at Done.
    unmount();
    const before = invalidateChainEntryQueries.mock.calls.length;
    await act(async () => listed("final"));
    await waitFor(() =>
      expect(invalidateChainEntryQueries.mock.calls.length).toBe(before + 1)
    );
    expect(invalidateChainEntryQueries).toHaveBeenLastCalledWith(
      expect.anything(),
      "wave"
    );
    // Nothing navigates from a form already closed.
    expect(onClose).not.toHaveBeenCalled();
  });

  it("keeps the form when an entry's block wasn't kept and its time passed", async () => {
    let listed!: (phase: string | null) => void;
    mockWhenIndexHasRead.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          listed = resolve;
        })
    );
    mockChainEntrySubmit.mockResolvedValue({
      entryId: "0xentry",
      txId: `0x${"7e".repeat(32)}`,
    });
    const onClose = jest.fn();
    render(<CompetitionEntryForm onClose={onClose} />);
    fireEvent.click(screen.getByRole("button", { name: "Submit an entry" }));
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Done. Final in a few minutes."
    );
    await act(async () => listed("lapsed"));
    await waitFor(() =>
      expect(screen.queryByRole("status")).not.toBeInTheDocument()
    );
    expect(onClose).not.toHaveBeenCalled();
  });

  it("says where the entry stands, and says it is sending only once it is", async () => {
    let finish!: () => void;
    mockChainEntrySubmit.mockImplementation(
      ({ onStage }: { onStage: (stage: string) => void }) =>
        new Promise((resolve) => {
          onStage("preparing");
          finish = () => resolve({ entryId: "0xentry" });
        })
    );
    const onClose = jest.fn();
    render(<CompetitionEntryForm onClose={onClose} />);
    fireEvent.click(screen.getByRole("button", { name: "Submit an entry" }));
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Getting your entry ready."
    );
    expect(screen.getByRole("status")).not.toHaveTextContent("Sending");
    const { onStage } = mockChainEntrySubmit.mock.calls[0][0];
    act(() => onStage("wallet"));
    expect(screen.getByRole("status")).toHaveTextContent(
      "Waiting for your wallet."
    );
    act(() => onStage("sending"));
    expect(screen.getByRole("status")).toHaveTextContent(
      "Sending to the 6529 Network."
    );
    act(() => finish());
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it("keeps the localized wallet, sending and pending statuses distinct", async () => {
    const locale = jest
      .spyOn(browserLocale, "useBrowserLocale")
      .mockReturnValue("de-DE");
    const dictionary = jest
      .spyOn(dictionaries, "getLocaleDictionary")
      .mockReturnValue({
        "chainIdentity.waves.entry.preparing": "Beitrag wird vorbereitet.",
        "chainIdentity.waves.vote.stage.wallet": "Warten auf deine Wallet.",
        "chainIdentity.waves.vote.stage.sending": "Senden an das 6529 Network.",
        "chainIdentity.waves.entry.pending":
          "Gesendet, aber noch in keinem Block.",
      });
    try {
      const error = new ChainEntryPendingError(
        t("en-US", "chainIdentity.waves.entry.pending"),
        null
      );
      let show!: (stage: string) => void;
      let pending!: () => void;
      mockChainEntrySubmit.mockImplementationOnce(
        ({ onStage }: { onStage: (stage: string) => void }) =>
          new Promise((_resolve, reject) => {
            show = onStage;
            onStage("preparing");
            pending = () => reject(error);
          })
      );
      render(<CompetitionEntryForm onClose={jest.fn()} />);
      const button = screen.getByRole("button", { name: "Submit an entry" });
      fireEvent.click(button);
      expect(await screen.findByRole("status")).toHaveTextContent(
        "Beitrag wird vorbereitet."
      );
      act(() => show("wallet"));
      expect(screen.getByRole("status")).toHaveTextContent(
        "Warten auf deine Wallet."
      );
      act(() => show("sending"));
      expect(screen.getByRole("status")).toHaveTextContent(
        "Senden an das 6529 Network."
      );
      act(() => pending());
      await waitFor(() =>
        expect(screen.getByRole("status")).toHaveTextContent(
          "Gesendet, aber noch in keinem Block."
        )
      );
      expect(button).toBeDisabled();
      expect(mockChainEntrySubmit).toHaveBeenCalledTimes(1);
    } finally {
      dictionary.mockRestore();
      locale.mockRestore();
    }
  });

  it("says an entry that isn't final yet was sent and offers no second send", async () => {
    const { ChainEntryPendingError } = jest.requireActual(
      "@/lib/chain-waves/entryWriters"
    );
    mockChainEntrySubmit.mockRejectedValue(
      new ChainEntryPendingError(
        "Your entry was sent to the 6529 Network but isn't final yet.",
        null
      )
    );
    render(<CompetitionEntryForm onClose={jest.fn()} />);
    const button = screen.getByRole("button", { name: "Submit an entry" });
    fireEvent.click(button);
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Your entry was sent to the 6529 Network but isn't final yet."
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await waitFor(() => expect(button).toBeDisabled());
  });

  it("shows no failure when the wallet prompt is declined", async () => {
    mockChainEntrySubmit.mockRejectedValue(
      Object.assign(new Error("User rejected"), { code: 4001 })
    );
    render(<CompetitionEntryForm onClose={jest.fn()} />);
    const button = screen.getByRole("button", { name: "Submit an entry" });
    fireEvent.click(button);
    await waitFor(() => expect(mockChainEntrySubmit).toHaveBeenCalled());
    await waitFor(() => expect(button).toBeEnabled());
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  describe("from a wallet with no identity on the 6529 Network", () => {
    /** The entry stops where the chain writer looks up the wallet. */
    const entryWithoutIdentity = () => {
      const { chainGateway } = jest.requireActual(
        "@/lib/chain-identity/gateway"
      );
      const { identityOfWallet } = jest.requireActual(
        "@/lib/chain-waves/signing"
      );
      jest.spyOn(chainGateway, "getIdentityByWallet").mockResolvedValue(null);
      return identityOfWallet(`0x${"12".repeat(20)}`);
    };
    const { isChainIdentityActive } = jest.requireMock(
      "@/lib/chain-identity/active"
    );

    beforeEach(() => {
      mockChainEntrySubmit.mockImplementation(entryWithoutIdentity);
    });
    afterEach(() => {
      isChainIdentityActive.mockReturnValue(false);
      jest.restoreAllMocks();
    });

    it("points to the identity page once it takes changes", async () => {
      isChainIdentityActive.mockReturnValue(true);
      render(<CompetitionEntryForm onClose={jest.fn()} />);
      fireEvent.click(screen.getByRole("button", { name: "Submit an entry" }));
      expect(await screen.findByRole("alert")).toHaveTextContent(
        "This wallet has no identity on the 6529 Network yet. Create one on your identity page."
      );
      expect(
        screen.getByRole("link", { name: "your identity page" })
      ).toHaveAttribute("href", "/network/identity");
      expect(createCompetitionEntry).not.toHaveBeenCalled();
    });

    it("keeps the plain line while the identity page can't help", async () => {
      render(<CompetitionEntryForm onClose={jest.fn()} />);
      fireEvent.click(screen.getByRole("button", { name: "Submit an entry" }));
      expect(await screen.findByRole("alert")).toHaveTextContent(
        "This wallet has no identity on the 6529 Network yet."
      );
      expect(
        screen.queryByRole("link", { name: "your identity page" })
      ).not.toBeInTheDocument();
    });
  });

  it("says what the 6529 Network refused", async () => {
    const { ChainOperationError } = jest.requireActual(
      "@/lib/chain-identity/operation"
    );
    mockChainEntrySubmit.mockRejectedValue(
      new ChainOperationError(
        "rejected",
        "This decision isn't taking entries right now."
      )
    );
    render(<CompetitionEntryForm onClose={jest.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Submit an entry" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This decision isn't taking entries right now."
    );
    expect(createCompetitionEntry).not.toHaveBeenCalled();
  });

  it("says a refusal from a block still paid its fee, in plain words", async () => {
    const { ChainOperationError } = jest.requireActual(
      "@/lib/chain-identity/operation"
    );
    mockChainEntrySubmit.mockRejectedValue(
      new ChainOperationError(
        "failed",
        "The 6529 Network refused this change: PARTICIPATION_CLOSED.",
        "PARTICIPATION_CLOSED"
      )
    );
    render(<CompetitionEntryForm onClose={jest.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Submit an entry" }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "The change didn't go through, and its fee was still charged. This decision isn't taking entries right now."
    );
    expect(alert).not.toHaveTextContent("PARTICIPATION_CLOSED");
  });

  describe("a decision made there", () => {
    const CHAIN_ID = `0x${"3c".repeat(32)}`;

    afterEach(() => {
      mockSubmitPermission = true;
      mockCompetitionOrigin = {};
    });

    it("says what the network refused when the viewer can't enter", async () => {
      const { ChainOperationError } = jest.requireActual(
        "@/lib/chain-identity/operation"
      );
      mockCompetitionOrigin = { chain_id: CHAIN_ID };
      mockChainEntrySubmit.mockRejectedValue(
        new ChainOperationError(
          "rejected",
          "You aren't in the group that can enter this decision."
        )
      );
      render(<CompetitionEntryForm onClose={jest.fn()} />);
      fireEvent.click(screen.getByRole("button", { name: "Submit an entry" }));
      expect(await screen.findByRole("alert")).toHaveTextContent(
        "You aren't in the group that can enter this decision."
      );
    });

    it("keeps 6529.io's closed submissions, as for an imported decision", () => {
      mockSubmitPermission = false;
      mockCompetitionOrigin = { chain_id: CHAIN_ID };
      render(<CompetitionEntryForm onClose={jest.fn()} />);
      expect(
        screen.getByText(
          "Entries are currently closed or you are not eligible to submit."
        )
      ).toBeInTheDocument();
      const button = screen.getByRole("button", { name: "Submit an entry" });
      expect(button).toBeDisabled();
      fireEvent.click(button);
      expect(mockChainEntrySubmit).not.toHaveBeenCalled();
    });
  });
});

describe("editing an entry on the 6529 Network", () => {
  const keptMedia = {
    url: "https://example.org/entry.png",
    mime_type: "image/png",
    media_upload_id: "upload-1",
  };
  const entryDrop = {
    id: "0xentry",
    title: "Old title",
    parts: [
      {
        part_id: 1,
        content: "The entry's words",
        media: [{ ...keptMedia, width: 10, height: 10 }],
        attachments: [{ attachment_id: "file-1", file_name: "notes.pdf" }],
        quoted_drop: { drop_id: "quoted", drop_part_id: 1 },
      },
    ],
    referenced_nfts: [],
    mentioned_users: [],
    mentioned_waves: [],
    metadata: [
      { data_key: "note", data_value: "kept", resolved_profile: null },
    ],
    reply_to: undefined,
    hide_link_preview: false,
    is_additional_action_promised: null,
  };
  const drop = entryDrop as never;
  // The version's content as the 6529 Network keeps it.
  const storedLatest = {
    title: "Old title",
    parts: [
      {
        content: "The entry's words",
        media: [keptMedia],
        quoted_drop: { drop_id: "quoted", drop_part_id: 1 },
        attachments: [{ attachment_id: "file-1" }],
      },
    ],
    metadata: [{ data_key: "note", data_value: "kept" }],
  };
  const onEdited = jest.fn();
  const renderEdit = (
    minutesLeft = 9,
    entry: never = drop,
    latest: Record<string, unknown> = storedLatest
  ) =>
    render(
      <CompetitionEntryForm
        onClose={jest.fn()}
        edit={{
          drop: entry,
          openedOn: "0xlatest",
          latest,
          minutesLeft,
          onEdited,
        }}
      />
    );

  beforeEach(() => {
    mockEditorSnapshot = null;
    mockChainEntriesActive = true;
    mockChainEntryEdit
      .mockReset()
      .mockResolvedValue({ entryId: "0xedited", txId: "0xtx" });
    mockWhenIndexHasRead.mockReset().mockResolvedValue(null);
    mockHeldEntry.mockReset().mockReturnValue(null);
    mockDraftStart.mockClear();
    onEdited.mockClear();
    jest.mocked(createCompetitionEntry).mockClear();
  });

  afterEach(() => {
    mockChainEntriesActive = false;
    mockEditorSnapshot = null;
    mockQuietEditor = false;
    mockLatestDraft = null;
  });

  // The editor writes words back as its own markdown: here it drops the
  // two spaces that end the entry's first line.
  const entryWords = "A line  \nnext";
  const editorWords = "A line\nnext";
  const wordsDrop = {
    ...entryDrop,
    parts: [{ ...entryDrop.parts[0], content: entryWords }],
  } as never;
  const editorShows = (content: string) => {
    mockEditorSnapshot = {
      ...mockSnapshot,
      parts: [{ content, media: [], quoted_drop: null }],
    };
  };
  // The request the editor's words make at Save.
  const editorSends = (content: string) => {
    jest.mocked(getCreateWaveDropRequest).mockResolvedValueOnce({
      title: null,
      parts: [{ content, media: [], quoted_drop: null }],
      metadata: [],
      referenced_nfts: [],
      mentioned_users: [],
      signature: null,
    } as never);
  };

  it("an edit of the title alone sends the entry's words byte for byte", async () => {
    editorShows(editorWords);
    editorSends(editorWords);
    renderEdit(9, wordsDrop);
    fireEvent.change(screen.getByLabelText("Entry title"), {
      target: { value: "New title" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save edit" }));
    await waitFor(() => expect(mockChainEntryEdit).toHaveBeenCalled());
    const request = mockChainEntryEdit.mock.calls[0][0].request;
    expect(request.title).toBe("New title");
    expect(request.parts[0].content).toBe(entryWords);
  });

  // The request the editor makes at Save, still with the title the edit
  // started from.
  const editorKeepsTitle = (editorTitle: string) => {
    jest.mocked(getCreateWaveDropRequest).mockResolvedValueOnce({
      title: editorTitle,
      parts: [{ content: "The entry's words", media: [], quoted_drop: null }],
      metadata: [],
      referenced_nfts: [],
      mentioned_users: [],
      signature: null,
    } as never);
  };

  it("renders a translated pending edit without offering a second send", async () => {
    const locale = jest
      .spyOn(browserLocale, "useBrowserLocale")
      .mockReturnValue("de-DE");
    const dictionary = jest
      .spyOn(dictionaries, "getLocaleDictionary")
      .mockReturnValue({
        "waves.artSubmission.upload.editPending":
          "Änderung gesendet, aber noch in keinem Block.",
      });
    try {
      const pending = t("en-US", "waves.artSubmission.upload.editPending");
      const error = new ChainEntryPendingError(pending, null);
      mockChainEntryEdit.mockRejectedValueOnce(error);
      renderEdit();
      const button = screen.getByRole("button", { name: "Save edit" });
      fireEvent.click(button);
      await waitFor(() =>
        expect(screen.getByRole("status")).toHaveTextContent(
          "Änderung gesendet, aber noch in keinem Block."
        )
      );
      expect(button).toBeDisabled();
      expect(mockChainEntryEdit).toHaveBeenCalledTimes(1);
      expect(error.message).toBe(pending);
    } finally {
      dictionary.mockRestore();
      locale.mockRestore();
    }
  });

  it("a title cleared on an edit stays cleared, though the editor still holds the old one", async () => {
    editorKeepsTitle("Old title");
    renderEdit();
    fireEvent.change(screen.getByLabelText("Entry title"), {
      target: { value: "" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save edit" }));
    await waitFor(() => expect(mockChainEntryEdit).toHaveBeenCalled());
    expect(mockChainEntryEdit.mock.calls[0][0].request.title).toBeNull();
  });

  it("a new entry with no title typed keeps the editor's title", async () => {
    mockChainEntrySubmit.mockReset().mockResolvedValue({ entryId: "0xentry" });
    editorKeepsTitle("The editor's title");
    render(<CompetitionEntryForm onClose={jest.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Submit an entry" }));
    await waitFor(() => expect(mockChainEntrySubmit).toHaveBeenCalled());
    expect(mockChainEntrySubmit.mock.calls[0][0].request.title).toBe(
      "The editor's title"
    );
  });

  it("words the author changed go out as the editor wrote them", async () => {
    editorShows(editorWords);
    renderEdit(9, wordsDrop);
    // The author changes the words once the editor shows them.
    editorShows("A new line");
    editorSends("A new line");
    fireEvent.click(screen.getByRole("button", { name: "Save edit" }));
    await waitFor(() => expect(mockChainEntryEdit).toHaveBeenCalled());
    expect(mockChainEntryEdit.mock.calls[0][0].request.parts[0].content).toBe(
      "A new line"
    );
  });

  // One paste is the editor's first and only change report.
  const editorChangesTo = (content: string) => {
    editorShows(content);
    act(() => mockLatestDraft?.onChange());
    editorSends(content);
  };

  it("words pasted in one go are sent, though the editor reported no change before the paste", async () => {
    mockQuietEditor = true;
    editorShows(editorWords);
    renderEdit(9, wordsDrop);
    editorChangesTo("Pasted words");
    fireEvent.click(screen.getByRole("button", { name: "Save edit" }));
    await waitFor(() => expect(mockChainEntryEdit).toHaveBeenCalled());
    expect(mockChainEntryEdit.mock.calls[0][0].request.parts[0].content).toBe(
      "Pasted words"
    );
  });

  it("a caption pasted into an entry that had only an image is sent", async () => {
    mockQuietEditor = true;
    // An editor without words holds no part yet.
    mockEditorSnapshot = { ...mockSnapshot, parts: [] };
    renderEdit(9, {
      ...entryDrop,
      parts: [{ ...entryDrop.parts[0], content: null }],
    } as never);
    editorChangesTo("A caption");
    fireEvent.click(screen.getByRole("button", { name: "Save edit" }));
    await waitFor(() => expect(mockChainEntryEdit).toHaveBeenCalled());
    expect(mockChainEntryEdit.mock.calls[0][0].request.parts[0].content).toBe(
      "A caption"
    );
  });

  it("fills in the entry and says the minutes left and what an edit does", () => {
    renderEdit();
    expect(
      screen.getByRole("heading", { name: "Edit your entry" })
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Edit your entry? 9 minutes left. Editing resets every vote on it, and the voters get their votes back."
      )
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Entry title")).toHaveValue("Old title");
    expect(mockDraftStart).toHaveBeenLastCalledWith(
      expect.objectContaining({
        title: "Old title",
        parts: [
          {
            content: "The entry's words",
            quoted_drop: { drop_id: "quoted", drop_part_id: 1 },
            media: [],
          },
        ],
        metadata: [{ data_key: "note", data_value: "kept" }],
      })
    );
    expect(screen.getByRole("link", { name: "Current image" })).toHaveAttribute(
      "href",
      keptMedia.url
    );
    expect(screen.getByRole("button", { name: "Replace" })).toBeInTheDocument();
  });

  it("an edit of the title alone keeps the media as they stand", async () => {
    renderEdit();
    fireEvent.change(screen.getByLabelText("Entry title"), {
      target: { value: "New title" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save edit" }));
    await waitFor(() => expect(mockChainEntryEdit).toHaveBeenCalled());
    const input = mockChainEntryEdit.mock.calls[0][0];
    expect(input.dropId).toBe("0xentry");
    // The version the form was filled from goes with the edit.
    expect(input.openedOn).toBe("0xlatest");
    expect(input.request.title).toBe("New title");
    expect(input.request.parts[0].media).toEqual([keptMedia]);
    expect(input.request.parts[0].attachments).toEqual([
      { attachment_id: "file-1" },
    ]);
    expect(input.request.parts[0].quoted_drop).toEqual({
      drop_id: "quoted",
      drop_part_id: 1,
    });
    expect(createCompetitionEntry).not.toHaveBeenCalled();
    // It stays on the same drop, which shows the new version once the
    // backend writes the edit into the first drop.
    await waitFor(() => expect(onEdited).toHaveBeenCalled());
  });

  it("keeps the attached files of the version it opened on, which the drop doesn't list, in what it signs", async () => {
    // 6529.io lists no attached file for an entry on the 6529 Network.
    const listed = {
      ...entryDrop,
      parts: [{ ...entryDrop.parts[0], attachments: [] }],
    } as never;
    renderEdit(9, listed);
    fireEvent.change(screen.getByLabelText("Entry title"), {
      target: { value: "New title" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save edit" }));
    await waitFor(() => expect(mockChainEntryEdit).toHaveBeenCalled());
    const part = mockChainEntryEdit.mock.calls[0][0].request.parts[0];
    expect(part.attachments).toEqual([{ attachment_id: "file-1" }]);
    expect(part.media).toEqual([keptMedia]);
  });

  it("Replace drops the current media and keeps the attached files", async () => {
    renderEdit();
    fireEvent.click(screen.getByRole("button", { name: "Replace" }));
    // The screen still says the attached file stays.
    expect(screen.getByText("1 attached file stays")).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Current image" })
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save edit" }));
    await waitFor(() => expect(mockChainEntryEdit).toHaveBeenCalled());
    const part = mockChainEntryEdit.mock.calls[0][0].request.parts[0];
    expect(part.media).toEqual([]);
    expect(part.attachments).toEqual([{ attachment_id: "file-1" }]);
  });

  it("Replace and a new file: the new file is the media, and the attached files stay", async () => {
    const newMedia = {
      url: "https://example.org/new.png",
      mime_type: "image/png",
    };
    jest.mocked(getCreateWaveDropRequest).mockResolvedValueOnce({
      title: null,
      parts: [
        { content: "The entry's words", media: [newMedia], quoted_drop: null },
      ],
      metadata: [],
      referenced_nfts: [],
      mentioned_users: [],
      signature: null,
    } as never);
    renderEdit();
    fireEvent.click(screen.getByRole("button", { name: "Replace" }));
    fireEvent.click(screen.getByRole("button", { name: "Save edit" }));
    await waitFor(() => expect(mockChainEntryEdit).toHaveBeenCalled());
    const part = mockChainEntryEdit.mock.calls[0][0].request.parts[0];
    expect(part.media).toEqual([newMedia]);
    expect(part.attachments).toEqual([{ attachment_id: "file-1" }]);
  });

  it("a new file takes the media's place, and the attached files stay", async () => {
    const newMedia = {
      url: "https://example.org/new.png",
      mime_type: "image/png",
    };
    jest.mocked(getCreateWaveDropRequest).mockResolvedValueOnce({
      title: null,
      parts: [
        { content: "The entry's words", media: [newMedia], quoted_drop: null },
      ],
      metadata: [],
      referenced_nfts: [],
      mentioned_users: [],
      signature: null,
    } as never);
    renderEdit();
    fireEvent.click(screen.getByRole("button", { name: "Save edit" }));
    await waitFor(() => expect(mockChainEntryEdit).toHaveBeenCalled());
    const part = mockChainEntryEdit.mock.calls[0][0].request.parts[0];
    expect(part.media).toEqual([newMedia]);
    expect(part.attachments).toEqual([{ attachment_id: "file-1" }]);
    expect(part.quoted_drop).toEqual({ drop_id: "quoted", drop_part_id: 1 });
  });

  it("says so at Save while entries don't go to the 6529 Network, sending nothing", async () => {
    mockChainEntriesActive = false;
    renderEdit();
    fireEvent.click(screen.getByRole("button", { name: "Save edit" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Editing entries isn't available right now. Nothing was signed. Try again later."
    );
    expect(mockChainEntryEdit).not.toHaveBeenCalled();
    expect(createCompetitionEntry).not.toHaveBeenCalled();
  });

  it("signs nothing for words past a drop's size limits, though the entry keeps its media, and says the text is too long", async () => {
    editorShows("The entry's words");
    renderEdit();
    // The author types 22,000 characters of three bytes each: 66,000
    // bytes, past a part's 65,535.
    editorShows("€".repeat(22_000));
    fireEvent.click(screen.getByRole("button", { name: "Save edit" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Your entry's text is too long. Shorten it and save again. Nothing was signed."
    );
    expect(mockChainEntryEdit).not.toHaveBeenCalled();
    expect(createCompetitionEntry).not.toHaveBeenCalled();
  });

  // An entry with these words in its one part.
  const entryWith = (content: string) =>
    ({
      ...entryDrop,
      parts: [{ ...entryDrop.parts[0], content }],
    }) as never;

  it("an edit of the title alone is checked on the entry's own words, which go out, though the editor's are past a drop's size limits", async () => {
    // The editor writes words back as its own markdown: here it escapes
    // each star, so its words are past a part's 25,000 characters, while
    // the entry's own are within them.
    const ownWords = "*".repeat(20_000);
    editorShows("\\*".repeat(20_000));
    renderEdit(9, entryWith(ownWords));
    fireEvent.change(screen.getByLabelText("Entry title"), {
      target: { value: "New title" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save edit" }));
    await waitFor(() => expect(mockChainEntryEdit).toHaveBeenCalled());
    expect(mockChainEntryEdit.mock.calls[0][0].request.parts[0].content).toBe(
      ownWords
    );
  });

  it("an edit of the title alone is refused before any sign-in or upload when the entry's own words, which go out, are past a drop's size limits", async () => {
    // The editor drops the two spaces that end each of the entry's lines,
    // so its words are within a part's 25,000 characters, while the
    // entry's own are past them.
    editorShows("A line\n".repeat(3_000));
    renderEdit(9, entryWith("A line  \n".repeat(3_000)));
    mockRequestAuth.mockClear();
    jest.mocked(getCreateWaveDropRequest).mockClear();
    fireEvent.change(screen.getByLabelText("Entry title"), {
      target: { value: "New title" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save edit" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Your entry's text is too long. Shorten it and save again. Nothing was signed."
    );
    expect(getCreateWaveDropRequest).not.toHaveBeenCalled();
    expect(mockRequestAuth).not.toHaveBeenCalled();
    expect(mockChainEntryEdit).not.toHaveBeenCalled();
  });

  it("offers no save once the window is over", () => {
    renderEdit(0);
    expect(
      screen.getByText(
        "The 15 minutes to edit this entry are over, so it can't be edited any more."
      )
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save edit" })).toBeDisabled();
  });
});
