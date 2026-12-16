import { render, act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type AgreementStep from "@/components/waves/memes/submission/steps/AgreementStep";
import MemesArtSubmissionContainer from "@/components/waves/memes/submission/MemesArtSubmissionContainer";
import { SubmissionStep } from "@/components/waves/memes/submission/types/Steps";
import { useArtworkSubmissionForm } from "@/components/waves/memes/submission/hooks/useArtworkSubmissionForm";
import {
  isChainSubmittedArtwork,
  useArtworkSubmissionMutation,
} from "@/components/waves/memes/submission/hooks/useArtworkSubmissionMutation";
import { useMemesSubmissionIdentity } from "@/components/waves/memes/submission/hooks/useMemesSubmissionIdentity";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import { useAuth } from "@/components/auth/Auth";
import { commonApiDelete } from "@/services/api/common-api";
import type { InteractiveMediaMimeType } from "@/components/waves/memes/submission/constants/media";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import { createProposalCardThumbnail } from "@/lib/proposal-card/thumbnail";
import { createInitialState } from "@/components/waves/memes/submission/hooks/artworkSubmissionFormState";
import { getArtworkDraft } from "@/components/waves/memes/submission/hooks/artworkSubmissionDraft";
import { readMemesSubmissionDraft } from "@/components/waves/memes/submission/hooks/useMemesSubmissionDraft";
import { ChainEntryEditOpenedOn } from "@/components/chain-waves/ChainEntryEditOpenedOn";

jest.mock("@/lib/proposal-card/thumbnail", () => ({
  createProposalCardThumbnail: jest.fn(),
}));

const mockDocumentationDropSubmitted = jest.fn();
let mockDocumentationProps: { readonly onStarted: () => void } | undefined;
jest.mock(
  "@/components/waves/memes/submission/MemesSubmissionDocumentation",
  () => {
    const React = jest.requireActual<typeof import("react")>("react");
    return React.forwardRef(
      (props: { readonly onStarted: () => void }, ref) => {
        mockDocumentationProps = props;
        React.useImperativeHandle(ref, () => ({
          onDropSubmitted: mockDocumentationDropSubmitted,
          prepareClose: async () => true,
        }));
        return null;
      }
    );
  }
);

jest.mock("@/components/auth/Auth");
jest.mock("@/components/waves/memes/submission/hooks/useArtworkSubmissionForm");
jest.mock(
  "@/components/waves/memes/submission/hooks/useArtworkSubmissionMutation"
);
jest.mock(
  "@/components/waves/memes/submission/hooks/useMemesSubmissionIdentity"
);
jest.mock("@/components/auth/SeizeConnectContext");
jest.mock("@/services/api/common-api", () => ({
  commonApiDelete: jest.fn(),
}));
const mockBackLayers: Array<{
  readonly element: { readonly current: HTMLElement | null };
  readonly onBack: () => void;
}> = [];
jest.mock("@/hooks/useAndroidBackLayer", () => ({
  useAndroidBackLayer: (
    _enabled: boolean,
    element: { readonly current: HTMLElement | null },
    onBack: () => void
  ) => {
    mockBackLayers.push({ element, onBack });
  },
}));
// The real edit save, with the form's submit kept so a test can call it the
// way the edit save does, but without an entry.
const mockEditSubmit: { current: (() => Promise<unknown>) | null } = {
  current: null,
};
jest.mock("@/components/waves/memes/submission/edit/useEntryEditSave", () => {
  const actual = jest.requireActual(
    "@/components/waves/memes/submission/edit/useEntryEditSave"
  );
  return {
    ...actual,
    useEntryEditSave: (args: { readonly submit: () => Promise<unknown> }) => {
      mockEditSubmit.current = args.submit;
      return actual.useEntryEditSave(args);
    },
  };
});
const mockFetchDropCompetitionContext = jest.fn();
jest.mock("@/services/api/competition-entry-edit-api", () => ({
  ...jest.requireActual("@/services/api/competition-entry-edit-api"),
  fetchDropCompetitionContextNow: (...args: unknown[]) =>
    mockFetchDropCompetitionContext(...args),
}));
jest.mock("@/services/auth/auth.utils", () => ({
  getAuthJwt: jest.fn(() => "jwt"),
  getWalletAddress: jest.fn(() => "0x123"),
}));
jest.mock("@/contexts/wave/MyStreamContext", () => ({
  useMyStreamActionsOptional: () => ({ processDropRemoved: jest.fn() }),
}));
jest.mock(
  "@/components/waves/memes/submission/layout/ModalLayout",
  () =>
    ({ children }: any) => <div>{children}</div>
);
let agreementProps: React.ComponentProps<typeof AgreementStep>;
jest.mock(
  "@/components/waves/memes/submission/steps/AgreementStep",
  () => (props: React.ComponentProps<typeof AgreementStep>) => {
    agreementProps = props;
    return <div data-testid="agreement">{props.wave.participation.terms}</div>;
  }
);
jest.mock("@/components/waves/memes/submission/utils/buildPreviewDrop", () => ({
  buildPreviewDrop: jest.fn(() => ({ id: "preview" })),
}));
jest.mock(
  "@/components/waves/memes/submission/preview/MemesSubmissionPreviewScreen",
  () => ({
    MemesSubmissionPreviewScreen: ({
      onBackToEdit,
    }: {
      onBackToEdit: () => void;
    }) => (
      <div data-testid="preview">
        <button onClick={onBackToEdit}>Back to edit</button>
      </div>
    ),
  })
);
let artworkProps: any;
jest.mock(
  "@/components/waves/memes/submission/steps/ArtworkStep",
  () => (props: any) => {
    artworkProps = props;
    return <div data-testid="artwork">{props.agreementNote}</div>;
  }
);
let additionalInfoProps: any;
jest.mock(
  "@/components/waves/memes/submission/steps/AdditionalInfoStep",
  () => (props: any) => {
    additionalInfoProps = props;
    return (
      <button data-testid="additional-submit" onClick={props.onSubmit}>
        submit
      </button>
    );
  }
);
let mockChainEntriesActive = false;
jest.mock("@/components/chain-waves/useChainEntryWriters", () => ({
  ...jest.requireActual("@/components/chain-waves/useChainEntryWriters"),
  useChainEntryWriters: () =>
    mockChainEntriesActive ? { withdrawEntry: jest.fn() } : null,
}));
const mockInBlockOutcome = jest.fn(
  async (_txId: unknown): Promise<unknown> => null
);
jest.mock("@/lib/chain-waves/inBlockWatch", () => ({
  ...jest.requireActual("@/lib/chain-waves/inBlockWatch"),
  inBlockOutcome: (txId: unknown) => mockInBlockOutcome(txId),
}));
let deleteConfirmationProps: any;
jest.mock(
  "@/components/waves/memes/submission/ResubmitDeleteConfirmation",
  () => ({
    ResubmitDeleteConfirmation: (props: any) => {
      deleteConfirmationProps = props;
      return (
        <button data-testid="delete-original" onClick={props.onDeleteOriginal}>
          delete original
        </button>
      );
    },
  })
);

const mockForm = useArtworkSubmissionForm as jest.MockedFunction<
  typeof useArtworkSubmissionForm
>;
const mockMutation = useArtworkSubmissionMutation as jest.MockedFunction<
  typeof useArtworkSubmissionMutation
>;
const mockIdentity = useMemesSubmissionIdentity as jest.MockedFunction<
  typeof useMemesSubmissionIdentity
>;
const mockSeizeConnect = useSeizeConnectContext as jest.MockedFunction<
  typeof useSeizeConnectContext
>;
const mockAuth = useAuth as jest.MockedFunction<typeof useAuth>;
const mockCommonApiDelete = commonApiDelete as jest.MockedFunction<
  typeof commonApiDelete
>;

describe("MemesArtSubmissionContainer", () => {
  const wave = {
    id: "w1",
    name: "The Memes",
    participation: { terms: "t" },
  } as any;
  const onClose = jest.fn();
  let formState: any;

  beforeEach(() => {
    jest.clearAllMocks();
    artworkProps = undefined;
    additionalInfoProps = undefined;
    deleteConfirmationProps = undefined;
    formState = {
      currentStep: SubmissionStep.ARTWORK,
      agreements: false,
      acceptedAgreement: { waveId: wave.id, terms: wave.participation.terms },
      setAgreements: jest.fn(),
      handleContinueFromTerms: jest.fn(),
      handleContinueFromArtwork: jest.fn(async () => true),
      traits: { title: "t", description: "d" },
      setTraits: jest.fn(),
      updateTraitField: jest.fn(),
      isAdditionalActionPromised: false,
      setAdditionalActionPlan: jest.fn((value: string) => {
        formState.operationalData.additional_action_plan = value;
      }),
      setAdditionalActionPromised: jest.fn((value: boolean) => {
        formState.isAdditionalActionPromised = value;
      }),
      artworkUploaded: false,
      artworkUrl: "",
      selectedFile: null,
      existingMedia: null,
      mediaSource: "upload",
      externalMediaUrl: "",
      externalMediaPreviewUrl: "",
      externalMediaHashInput: "",
      externalMediaProvider: "ipfs",
      externalMediaMimeType: "text/html",
      externalMediaError: null,
      externalMediaValidationStatus: "idle",
      isExternalMediaValid: false,
      operationalData: {
        airdrop_config: [{ id: "test-initial", address: "", count: 20 }],
        payment_info: {
          payment_address: "",
          has_designated_payee: false,
          designated_payee_name: "",
        },
        allowlist_batches: [],
        additional_media: {
          artist_profile_media: [],
          artwork_commentary_media: [],
          preview_image: "",
          promo_video: "",
        },
        commentary: "",
        about_artist: "",
      },
      setAirdropConfig: jest.fn(),
      setPaymentInfo: jest.fn(),
      setAllowlistBatches: jest.fn(),
      setAdditionalMedia: jest.fn(),
      setCommentary: jest.fn(),
      setAboutArtist: jest.fn(),
      handleBackToArtwork: jest.fn(),
    };

    formState.setArtworkUploaded = jest.fn((value: boolean) => {
      formState.artworkUploaded = value;
      if (!value) {
        formState.selectedFile = null;
      }
    });

    formState.handleFileSelect = jest.fn((file: File) => {
      formState.selectedFile = file;
      formState.artworkUploaded = true;
      formState.artworkUrl = "object-url";
    });

    formState.setMediaSource = jest.fn((mode: "upload" | "url") => {
      formState.mediaSource = mode;
    });

    formState.setExternalMediaHash = jest.fn((hash: string) => {
      formState.externalMediaHashInput = hash;
      if (hash) {
        formState.externalMediaUrl = `${formState.externalMediaProvider === "arweave" ? "ar://" : "ipfs://"}${hash}`;
        formState.externalMediaPreviewUrl =
          formState.externalMediaProvider === "arweave"
            ? `https://media.6529.io/arweave/${hash}`
            : `https://media.6529.io/ipfs/${hash}`;
        formState.isExternalMediaValid = true;
        formState.externalMediaValidationStatus = "valid";
        formState.externalMediaError = null;
      } else {
        formState.externalMediaUrl = "";
        formState.externalMediaPreviewUrl = "";
        formState.isExternalMediaValid = false;
        formState.externalMediaValidationStatus = "idle";
        formState.externalMediaError = null;
      }
    });

    formState.setExternalMediaProvider = jest.fn(
      (provider: "ipfs" | "arweave") => {
        formState.externalMediaProvider = provider;
        formState.setExternalMediaHash(formState.externalMediaHashInput);
      }
    );

    formState.setExternalMediaMimeType = jest.fn(
      (mimeType: InteractiveMediaMimeType) => {
        formState.externalMediaMimeType = mimeType;
      }
    );

    formState.clearExternalMedia = jest.fn(() => {
      formState.externalMediaHashInput = "";
      formState.externalMediaUrl = "";
      formState.externalMediaPreviewUrl = "";
      formState.isExternalMediaValid = false;
      formState.externalMediaValidationStatus = "idle";
      formState.externalMediaError = null;
    });

    formState.getSubmissionData = () => ({
      acceptedAgreement: formState.acceptedAgreement,
      imageUrl: formState.artworkUrl,
      traits: { title: "t", description: "d" },
      operationalData: formState.operationalData,
      isAdditionalActionPromised: formState.isAdditionalActionPromised,
    });
    formState.getMediaSelection = jest.fn(() => ({
      mediaSource: formState.mediaSource,
      selectedFile: formState.selectedFile,
      existingMedia: formState.existingMedia,
      externalUrl: formState.externalMediaUrl,
      externalPreviewUrl: formState.externalMediaPreviewUrl,
      externalProvider: formState.externalMediaProvider,
      externalHash: formState.externalMediaHashInput,
      externalMimeType: formState.externalMediaMimeType,
      isExternalValid: formState.isExternalMediaValid,
    }));

    mockForm.mockReturnValue(formState);
    mockAuth.mockReturnValue({
      connectedProfile: null,
      requestAuth: jest.fn(async () => ({ success: true })),
      setToast: jest.fn(),
    } as any);
    mockCommonApiDelete.mockResolvedValue(undefined as any);
    mockMutation.mockReturnValue({
      submitArtwork: jest.fn(async () => "ok"),
      uploadProgress: 0,
      submissionPhase: "idle",
      submissionError: undefined,
      isSubmitting: false,
    } as any);
    mockIdentity.mockReturnValue({
      status: "eligible",
      profile: { id: "profile-a", handle: "alice" },
      address: "0x123",
      walletName: "MetaMask",
      canSubmit: true,
      connectWallet: jest.fn(),
      verifyProfile: jest.fn(),
      retryEligibility: jest.fn(),
    } as any);
    mockSeizeConnect.mockReturnValue({
      address: "0x123",
      isSafeWallet: false,
      walletName: "MetaMask",
      walletIcon: "metamask-icon.svg",
      seizeConnect: jest.fn(),
      seizeDisconnect: jest.fn(),
      seizeDisconnectAndLogout: jest.fn(),
      seizeAcceptConnection: jest.fn(),
      seizeConnectOpen: false,
      isConnected: true,
      isAuthenticated: true,
    } as any);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  const TERMS_WAVE = {
    ...wave,
    participation: { terms: "Read these submission terms." },
  };
  const TERMS = { waveId: "w1", terms: "Read these submission terms." };
  const AGREED_NOTE = "You agreed to the submission terms when you submitted.";
  /** Render with the real form state instead of the mocked form. */
  const renderWithForm = (ui: React.ReactElement) => {
    const actualForm = jest.requireActual<
      typeof import("@/components/waves/memes/submission/hooks/useArtworkSubmissionForm")
    >("@/components/waves/memes/submission/hooks/useArtworkSubmissionForm");
    mockForm.mockImplementation(actualForm.useArtworkSubmissionForm);
    const queryClient = new QueryClient();
    const wrapper = ({ children }: { readonly children: React.ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    return render(ui, { wrapper });
  };

  it("starts a new submission on the terms", () => {
    renderWithForm(
      <MemesArtSubmissionContainer onClose={onClose} wave={TERMS_WAVE} />
    );
    expect(mockForm).toHaveBeenCalledWith(
      TERMS,
      undefined,
      undefined,
      undefined
    );
    expect(screen.getByTestId("agreement")).toHaveTextContent(TERMS.terms);
    expect(screen.queryByTestId("artwork")).not.toBeInTheDocument();
    expect(screen.queryByText(AGREED_NOTE)).not.toBeInTheDocument();
  });

  it("releases the framed preview image when returning to edit", async () => {
    formState.currentStep = SubmissionStep.ADDITIONAL_INFO;
    formState.proposalFrame = "portrait";
    formState.artworkUrl = "https://example.com/art.png";
    formState.existingMedia = {
      url: formState.artworkUrl,
      mimeType: "image/png",
    };
    jest
      .mocked(createProposalCardThumbnail)
      .mockResolvedValue(
        new File(["png"], "preview.png", { type: "image/png" })
      );
    const revoke = jest.spyOn(URL, "revokeObjectURL");
    const create = jest
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:frame");
    try {
      render(<MemesArtSubmissionContainer onClose={onClose} wave={wave} />);
      await act(async () => additionalInfoProps.onPreview());
      expect(screen.getByTestId("preview")).toBeInTheDocument();
      expect(revoke).not.toHaveBeenCalledWith("blob:frame");
      await userEvent.click(
        screen.getByRole("button", { name: "Back to edit" })
      );
      expect(revoke).toHaveBeenCalledWith("blob:frame");
      expect(screen.queryByTestId("preview")).not.toBeInTheDocument();
    } finally {
      revoke.mockRestore();
      create.mockRestore();
    }
  });

  it("returns to current terms on rerender, retains artwork, clears the old preview, and submits only after reacceptance", async () => {
    const actualForm = jest.requireActual<
      typeof import("@/components/waves/memes/submission/hooks/useArtworkSubmissionForm")
    >("@/components/waves/memes/submission/hooks/useArtworkSubmissionForm");
    mockForm.mockImplementation(actualForm.useArtworkSubmissionForm);
    const queryClient = new QueryClient();
    const wrapper = ({ children }: { readonly children: React.ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    const { rerender } = render(
      <MemesArtSubmissionContainer onClose={onClose} wave={wave} />,
      { wrapper }
    );
    act(() => agreementProps.setAgreements(true));
    act(() => agreementProps.onContinue());
    const file = new File(["artwork"], "art.png", { type: "image/png" });
    act(() => {
      artworkProps.setTraits({
        title: "Retained artwork",
        description: "Retained description",
      });
      artworkProps.handleFileSelect(file);
    });
    await waitFor(() => expect(artworkProps.artworkUploaded).toBe(true));
    act(() => artworkProps.onSubmit());
    act(() =>
      additionalInfoProps.onArtworkCommentaryChange("Retained commentary")
    );
    await act(async () => additionalInfoProps.onPreview());
    expect(screen.getByTestId("preview")).toBeInTheDocument();

    const updatedWave = {
      ...wave,
      participation: { ...wave.participation, terms: "Updated terms" },
    };
    rerender(
      <MemesArtSubmissionContainer onClose={onClose} wave={updatedWave} />
    );
    expect(screen.getByTestId("agreement")).toHaveTextContent("Updated terms");
    expect(agreementProps.agreements).toBe(false);
    expect(agreementProps.reviewRequired).toBe(true);
    expect(mockMutation().submitArtwork).not.toHaveBeenCalled();
    act(() => agreementProps.onContinue());
    expect(screen.getByTestId("agreement")).toBeInTheDocument();

    act(() => agreementProps.setAgreements(true));
    act(() => agreementProps.onContinue());
    expect(artworkProps.traits.title).toBe("Retained artwork");
    expect(artworkProps.artworkUploaded).toBe(true);
    act(() => artworkProps.onSubmit());
    expect(screen.queryByTestId("preview")).not.toBeInTheDocument();
    expect(additionalInfoProps.artworkCommentary).toBe("Retained commentary");
    await userEvent.click(screen.getByTestId("additional-submit"));
    expect(mockMutation().submitArtwork).toHaveBeenCalledWith(
      expect.objectContaining({
        imageFile: file,
        waveId: "w1",
        termsOfService: "Updated terms",
        traits: expect.objectContaining({ title: "Retained artwork" }),
      }),
      "0x123",
      false,
      expect.any(Object)
    );
  });

  it("tells a new submission how its signature ended, in the footer", () => {
    mockMutation.mockReturnValue({
      ...mockMutation(),
      signingOutcome: "failed",
    });
    formState.currentStep = SubmissionStep.ADDITIONAL_INFO;
    render(<MemesArtSubmissionContainer onClose={onClose} wave={wave} />);
    expect(additionalInfoProps.signingOutcome).toBe("failed");
  });

  it("clears the retained draft when submission succeeds and closes without a prompt", async () => {
    const user = userEvent.setup();
    const scope = { key: "successful-submission", persistent: false };
    const artwork = { id: "submitted-drop" } as ApiDrop;
    const submitArtwork = jest.fn(async () => artwork);
    mockMutation.mockReturnValue({
      ...mockMutation(),
      submitArtwork,
    });
    formState.currentStep = SubmissionStep.ADDITIONAL_INFO;
    formState.selectedFile = new File(["artwork"], "artwork.png", {
      type: "image/png",
    });
    formState.draft = getArtworkDraft({
      ...createInitialState({}),
      selectedFile: formState.selectedFile,
      acceptedAgreement: formState.acceptedAgreement,
    });
    const { rerender } = render(
      <MemesArtSubmissionContainer
        onClose={onClose}
        wave={wave}
        draftScope={scope}
      />
    );
    await expect(readMemesSubmissionDraft(scope)).resolves.toEqual({
      draft: formState.draft,
      savedOnDevice: false,
    });
    await user.click(screen.getByTestId("additional-submit"));
    expect(submitArtwork).toHaveBeenCalledTimes(1);
    await expect(readMemesSubmissionDraft(scope)).resolves.toBeNull();
    formState.draft = { ...formState.draft };
    rerender(
      <MemesArtSubmissionContainer
        onClose={onClose}
        wave={wave}
        draftScope={scope}
      />
    );
    await expect(readMemesSubmissionDraft(scope)).resolves.toBeNull();
    mockMutation.mockReturnValue({
      ...mockMutation(),
      submissionPhase: "success",
    });
    rerender(
      <MemesArtSubmissionContainer
        onClose={onClose}
        wave={wave}
        draftScope={scope}
      />
    );
    await user.click(screen.getByRole("button", { name: "Close modal" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Discard your changes?")).not.toBeInTheDocument();
  });

  it("keeps a saved draft recoverable after a failed submit without warning on reload", async () => {
    const user = userEvent.setup();
    const scope = { key: "failed-submission", persistent: true };
    const submitArtwork = jest.fn(async () => null);
    mockMutation.mockReturnValue({ ...mockMutation(), submitArtwork });
    formState.currentStep = SubmissionStep.ADDITIONAL_INFO;
    formState.selectedFile = new File(["artwork"], "artwork.png", {
      type: "image/png",
    });
    const draft = getArtworkDraft({
      ...createInitialState({}),
      selectedFile: formState.selectedFile,
      acceptedAgreement: formState.acceptedAgreement,
    });
    if (!draft) throw new Error("Expected a saved draft for the test");
    formState.draft = { ...draft };
    const addEventListener = jest.spyOn(globalThis, "addEventListener");
    try {
      render(
        <MemesArtSubmissionContainer
          onClose={onClose}
          wave={wave}
          draftScope={scope}
          restoredDraft={{ draft, savedOnDevice: true, filePreview: null }}
        />
      );
      const listener = addEventListener.mock.calls.find(
        ([eventName]) => eventName === "beforeunload"
      )?.[1];
      if (typeof listener !== "function")
        throw new Error("Expected a draft unload listener");
      const expectNoUnloadWarning = () => {
        const reload = new Event("beforeunload", { cancelable: true });
        listener(reload);
        expect(reload.defaultPrevented).toBe(false);
      };
      expectNoUnloadWarning();
      await user.click(screen.getByTestId("additional-submit"));
      expect(submitArtwork).toHaveBeenCalledTimes(1);
      expect(onClose).not.toHaveBeenCalled();
      expectNoUnloadWarning();
    } finally {
      addEventListener.mockRestore();
    }
  });

  it("auto closes on success", () => {
    jest.useFakeTimers();
    mockMutation.mockReturnValueOnce({
      submitArtwork: jest.fn(),
      uploadProgress: 0,
      submissionPhase: "success",
      submissionError: undefined,
      isSubmitting: false,
    } as any);
    render(<MemesArtSubmissionContainer onClose={onClose} wave={wave} />);
    jest.runAllTimers();
    expect(onClose).toHaveBeenCalled();
  });

  it("submits artwork when file selected", async () => {
    const submitArtwork = jest.fn(async () => "result");
    mockMutation.mockReturnValue({
      submitArtwork,
      uploadProgress: 0,
      submissionPhase: "idle",
      submissionError: undefined,
      isSubmitting: false,
    } as any);
    render(<MemesArtSubmissionContainer onClose={onClose} wave={wave} />);
    const file = new File(["a"], "a.png", { type: "image/png" });
    await act(async () => {
      artworkProps.handleFileSelect(file);
    });
    const res = await artworkProps.onSubmit();
    expect(res).toBeTruthy();
  });

  it("passes the additional action promise flag to submission", async () => {
    const user = userEvent.setup();
    const submitArtwork = jest.fn(async () => "result");
    formState.currentStep = SubmissionStep.ADDITIONAL_INFO;
    formState.isAdditionalActionPromised = true;
    formState.operationalData.additional_action_plan =
      "A free exhibition if selected.";
    formState.existingMedia = {
      url: "https://example.com/art.png",
      mimeType: "image/png",
    };
    formState.artworkUploaded = true;
    formState.artworkUrl = formState.existingMedia.url;
    mockMutation.mockReturnValue({
      submitArtwork,
      uploadProgress: 0,
      submissionPhase: "idle",
      submissionError: undefined,
      isSubmitting: false,
    } as any);

    render(<MemesArtSubmissionContainer onClose={onClose} wave={wave} />);

    await user.click(screen.getByTestId("additional-submit"));

    expect(submitArtwork).toHaveBeenCalledWith(
      expect.objectContaining({
        isAdditionalActionPromised: true,
        operationalData: expect.objectContaining({
          additional_action_plan: "A free exhibition if selected.",
        }),
        waveId: "w1",
        waveName: "The Memes",
        termsOfService: "t",
      }),
      "0x123",
      false,
      expect.any(Object)
    );
  });

  it.each([
    null,
    { waveId: "another-wave", terms: "t" },
    { waveId: "w1", terms: "Older terms" },
  ])(
    "does not submit without acceptance of the exact wave and terms: %j",
    async (acceptedAgreement) => {
      formState.currentStep = SubmissionStep.ADDITIONAL_INFO;
      formState.acceptedAgreement = acceptedAgreement;
      formState.existingMedia = {
        url: "https://example.com/art.png",
        mimeType: "image/png",
      };
      const submitArtwork = mockMutation().submitArtwork;
      render(<MemesArtSubmissionContainer onClose={onClose} wave={wave} />);
      await userEvent.click(screen.getByTestId("additional-submit"));
      expect(submitArtwork).not.toHaveBeenCalled();
      expect(mockAuth().setToast).toHaveBeenCalledWith({
        message:
          "Review and agree to the current submission terms before submitting. Your artwork draft has been kept.",
        type: "error",
      });
    }
  );

  it("does not start submission when the connected profile is not eligible", async () => {
    const user = userEvent.setup();
    const submitArtwork = jest.fn(async () => "result");
    formState.currentStep = SubmissionStep.ADDITIONAL_INFO;
    formState.existingMedia = {
      url: "https://example.com/art.png",
      mimeType: "image/png",
    };
    mockMutation.mockReturnValue({
      submitArtwork,
      uploadProgress: 0,
      submissionPhase: "idle",
      submissionError: undefined,
      isSubmitting: false,
    } as any);
    mockIdentity.mockReturnValue({
      status: "ineligible",
      profile: { id: "profile-b", handle: "bob" },
      address: "0x456",
      walletName: "MetaMask",
      canSubmit: false,
      connectWallet: jest.fn(),
      verifyProfile: jest.fn(),
      retryEligibility: jest.fn(),
    } as any);

    render(<MemesArtSubmissionContainer onClose={onClose} wave={wave} />);
    await user.click(screen.getByTestId("additional-submit"));

    expect(submitArtwork).not.toHaveBeenCalled();
  });

  it("shows resubmission acknowledgement before the prefilled form", () => {
    render(
      <MemesArtSubmissionContainer
        onClose={onClose}
        wave={wave}
        sourceDrop={
          {
            id: "source-1",
            title: "Source",
            metadata: [],
            parts: [{ content: "", media: [] }],
          } as any
        }
      />
    );

    expect(
      screen.getByRole("heading", { name: /this creates a new submission/i })
    ).toBeInTheDocument();
    expect(screen.queryByTestId("artwork")).not.toBeInTheDocument();
  });

  it("closes resubmission acknowledgement when canceled", async () => {
    const user = userEvent.setup();

    render(
      <MemesArtSubmissionContainer
        onClose={onClose}
        wave={wave}
        sourceDrop={
          {
            id: "source-1",
            title: "Source",
            metadata: [],
            parts: [{ content: "", media: [] }],
          } as any
        }
      />
    );

    await user.click(screen.getByRole("button", { name: /cancel/i }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("shows the prefilled form after accepting resubmission acknowledgement", async () => {
    const user = userEvent.setup();

    render(
      <MemesArtSubmissionContainer
        onClose={onClose}
        wave={wave}
        sourceDrop={
          {
            id: "source-1",
            title: "Source",
            metadata: [],
            parts: [{ content: "", media: [] }],
          } as any
        }
      />
    );

    await user.click(
      screen.getByRole("button", {
        name: /i understand, start resubmission/i,
      })
    );

    expect(screen.getByTestId("artwork")).toBeInTheDocument();
  });

  it("treats existing GLTF resubmissions as interactive media", async () => {
    const user = userEvent.setup();
    formState.currentStep = SubmissionStep.ADDITIONAL_INFO;
    formState.existingMedia = {
      url: "https://example.com/model.gltf",
      mimeType: "model/gltf+json",
    };
    formState.artworkUploaded = true;
    formState.artworkUrl = formState.existingMedia.url;

    render(
      <MemesArtSubmissionContainer
        onClose={onClose}
        wave={wave}
        sourceDrop={
          {
            id: "source-1",
            title: "Source",
            metadata: [],
            parts: [{ content: "", media: [] }],
          } as any
        }
      />
    );

    await user.click(
      screen.getByRole("button", {
        name: /i understand, start resubmission/i,
      })
    );

    expect(additionalInfoProps.requiresPreviewImage).toBe(true);
    expect(additionalInfoProps.requiresPromoVideoOption).toBe(true);
    expect(additionalInfoProps.previewRequiredMediaType).toBe("GLTF");
  });

  it("closes the source drop after deleting the original resubmission", async () => {
    const user = userEvent.setup();
    const onSourceDropDeleted = jest.fn();
    const submitArtwork = jest.fn(async () => ({
      id: "replacement-1",
      title: "Replacement",
      metadata: [],
    }));
    formState.currentStep = SubmissionStep.ADDITIONAL_INFO;
    formState.existingMedia = {
      url: "https://example.com/art.png",
      mimeType: "image/png",
    };
    formState.artworkUploaded = true;
    formState.artworkUrl = formState.existingMedia.url;
    mockMutation.mockReturnValue({
      submitArtwork,
      uploadProgress: 0,
      submissionPhase: "idle",
      submissionError: undefined,
      isSubmitting: false,
    } as any);

    render(
      <MemesArtSubmissionContainer
        onClose={onClose}
        wave={wave}
        sourceDrop={
          {
            id: "source-1",
            title: "Original",
            wave: { id: "w1" },
            metadata: [],
            parts: [
              {
                content: "",
                media: [
                  {
                    url: "https://example.com/art.png",
                    mime_type: "image/png",
                  },
                ],
              },
            ],
          } as any
        }
        onSourceDropDeleted={onSourceDropDeleted}
      />
    );

    await user.click(
      screen.getByRole("button", {
        name: /i understand, start resubmission/i,
      })
    );

    await user.click(screen.getByTestId("additional-submit"));
    await screen.findByTestId("delete-original");

    expect(deleteConfirmationProps.replacementDrop.id).toBe("replacement-1");

    await user.click(screen.getByTestId("delete-original"));

    await waitFor(() => {
      expect(mockCommonApiDelete).toHaveBeenCalledWith({
        endpoint: "drops/source-1",
      });
    });
    expect(onClose).toHaveBeenCalled();
    expect(onSourceDropDeleted).toHaveBeenCalledTimes(1);
  });
  it("offers nothing for the original while a new version on the 6529 Network isn't final", async () => {
    const user = userEvent.setup();
    const onSourceDropDeleted = jest.fn();
    jest
      .mocked(isChainSubmittedArtwork)
      .mockImplementation((artwork) => "chainEntry" in artwork);
    const submitArtwork = jest.fn(async () => ({
      chainEntry: { entryId: "0xentry" },
      title: "Replacement",
      metadata: [],
      pending: true,
    }));
    formState.currentStep = SubmissionStep.ADDITIONAL_INFO;
    formState.existingMedia = {
      url: "https://example.com/art.png",
      mimeType: "image/png",
    };
    formState.artworkUploaded = true;
    formState.artworkUrl = formState.existingMedia.url;
    mockMutation.mockReturnValue({
      submitArtwork,
      uploadProgress: 0,
      submissionPhase: "idle",
      submissionError: undefined,
      isSubmitting: false,
    } as any);
    try {
      render(
        <MemesArtSubmissionContainer
          onClose={onClose}
          wave={wave}
          sourceDrop={
            {
              id: "source-1",
              title: "Original",
              wave: { id: "w1" },
              metadata: [],
              parts: [
                {
                  content: "",
                  media: [
                    {
                      url: "https://example.com/art.png",
                      mime_type: "image/png",
                    },
                  ],
                },
              ],
            } as any
          }
          onSourceDropDeleted={onSourceDropDeleted}
        />
      );

      await user.click(
        screen.getByRole("button", {
          name: /i understand, start resubmission/i,
        })
      );
      await user.click(screen.getByTestId("additional-submit"));
      await screen.findByTestId("delete-original");

      expect(deleteConfirmationProps.action).toBe("pending");
      expect(deleteConfirmationProps.replacementDrop).toEqual({
        title: "Replacement",
        metadata: [],
      });

      await user.click(screen.getByTestId("delete-original"));
      expect(mockCommonApiDelete).not.toHaveBeenCalled();
      expect(onSourceDropDeleted).not.toHaveBeenCalled();
    } finally {
      jest.mocked(isChainSubmittedArtwork).mockReset();
    }
  });
  describe("the resubmission screen while a new version on the 6529 Network isn't final", () => {
    const TX = `0x${"7e".repeat(32)}`;
    const sourceDrop = {
      id: "source-1",
      title: "Original",
      wave: { id: "w1" },
      metadata: [],
      parts: [
        {
          content: "",
          media: [
            { url: "https://example.com/art.png", mime_type: "image/png" },
          ],
        },
      ],
    } as any;

    /** Resubmits; the new version comes back in a block, or in none. */
    const resubmit = async (pending: boolean) => {
      const user = userEvent.setup();
      jest
        .mocked(isChainSubmittedArtwork)
        .mockImplementation((artwork) => "chainEntry" in artwork);
      const submitArtwork = jest.fn(async () => ({
        chainEntry: { entryId: "0xentry", txId: TX },
        title: "Replacement",
        metadata: [],
        pending,
      }));
      formState.currentStep = SubmissionStep.ADDITIONAL_INFO;
      formState.existingMedia = {
        url: "https://example.com/art.png",
        mimeType: "image/png",
      };
      formState.artworkUploaded = true;
      formState.artworkUrl = formState.existingMedia.url;
      mockMutation.mockReturnValue({
        submitArtwork,
        uploadProgress: 0,
        submissionPhase: "idle",
        submissionError: undefined,
        isSubmitting: false,
      } as any);
      render(
        <MemesArtSubmissionContainer
          onClose={onClose}
          wave={wave}
          sourceDrop={sourceDrop}
          onSourceDropDeleted={jest.fn()}
        />
      );
      await user.click(
        screen.getByRole("button", {
          name: /i understand, start resubmission/i,
        })
      );
      await user.click(screen.getByTestId("additional-submit"));
      await screen.findByTestId("delete-original");
    };

    beforeEach(() => {
      mockChainEntriesActive = true;
      mockInBlockOutcome.mockReset().mockResolvedValue(null);
    });

    afterEach(() => {
      mockChainEntriesActive = false;
      jest.mocked(isChainSubmittedArtwork).mockReset();
    });

    it("says done while its block isn't final, then offers the withdrawal", async () => {
      let settle!: (phase: string | null) => void;
      mockInBlockOutcome.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            settle = resolve;
          })
      );
      await resubmit(false);
      expect(deleteConfirmationProps.action).toBe("in_block");
      await act(async () => settle("final"));
      await waitFor(() =>
        expect(deleteConfirmationProps.action).toBe("withdraw")
      );
    });

    it("says it didn't go in once a final block refused it", async () => {
      mockInBlockOutcome.mockResolvedValueOnce("failed");
      await resubmit(false);
      await waitFor(() =>
        expect(deleteConfirmationProps.action).toBe("failed")
      );
    });

    it("says it may still land when no block took it", async () => {
      await resubmit(true);
      expect(deleteConfirmationProps.action).toBe("pending");
      expect(mockInBlockOutcome).not.toHaveBeenCalled();
    });
  });

  describe("documentation", () => {
    const submitWith = async (artwork: unknown, withNotes = false) => {
      mockAuth.mockReturnValue({
        connectedProfile: { id: "profile-a", handle: "artist" },
        activeProfileProxy: null,
        requestAuth: jest.fn(async () => ({ success: true })),
        setToast: jest.fn(),
      } as any);
      formState.currentStep = SubmissionStep.ADDITIONAL_INFO;
      formState.selectedFile = new File(["x"], "art.png", {
        type: "image/png",
      });
      formState.artworkUploaded = true;
      mockMutation.mockReturnValue({
        submitArtwork: jest.fn(async () => artwork),
        uploadProgress: 0,
        submissionPhase: "idle",
        submissionError: undefined,
        isSubmitting: false,
      } as any);
      render(<MemesArtSubmissionContainer onClose={onClose} wave={wave} />);
      if (withNotes) {
        // The artist starts writing notes before submitting.
        act(() => mockDocumentationProps?.onStarted());
      }
      await act(async () => {
        await additionalInfoProps.onSubmit();
      });
    };
    const chainEntry = {
      chainEntry: { entryId: "0xentry" },
      title: "Card",
      metadata: [],
      pending: false,
    };
    const NOT_LINKED =
      "Your notes aren't linked to this entry. Find them under My artwork documentation.";

    afterEach(() => {
      jest.mocked(isChainSubmittedArtwork).mockReset();
    });

    it("links the documentation to the 6529.io drop", async () => {
      jest
        .mocked(isChainSubmittedArtwork)
        .mockImplementation((artwork) => "chainEntry" in artwork);
      await submitWith({ id: "drop-1", title: "Card", metadata: [] }, true);
      expect(mockDocumentationDropSubmitted).toHaveBeenCalledWith("drop-1");
      expect(mockAuth().setToast).not.toHaveBeenCalled();
    });

    it("asks no link for an entry on the 6529 Network, which 6529.io doesn't hold yet", async () => {
      jest
        .mocked(isChainSubmittedArtwork)
        .mockImplementation((artwork) => "chainEntry" in artwork);
      await submitWith(chainEntry);
      expect(mockDocumentationDropSubmitted).not.toHaveBeenCalled();
      expect(mockAuth().setToast).not.toHaveBeenCalled();
    });

    it("tells the artist their notes aren't linked to an entry on the 6529 Network", async () => {
      jest
        .mocked(isChainSubmittedArtwork)
        .mockImplementation((artwork) => "chainEntry" in artwork);
      await submitWith(chainEntry, true);
      expect(mockDocumentationDropSubmitted).not.toHaveBeenCalled();
      expect(mockAuth().setToast).toHaveBeenCalledWith({
        message: NOT_LINKED,
        type: "info",
        autoClose: 10_000,
      });
    });
  });
  describe("editing an entry in its first 15 minutes", () => {
    const sourceDrop = () =>
      ({
        id: "source-1",
        title: "Source",
        metadata: [],
        parts: [{ content: "", media: [] }],
        created_at: Date.now() - 3 * 60_000,
      }) as any;
    const context = (
      voters: number,
      submittedAt = Date.now() - 3 * 60_000
    ) => ({
      competition: { id: "competition-1" },
      entry: {
        id: "entry-1",
        drop_id: "source-1",
        status: "ACTIVE",
        submitted_at: submittedAt,
      },
      vote_summary: { raters_count: voters },
    });
    const setupEdit = (
      outcome: Record<string, unknown> = {},
      onNetwork = false
    ) => {
      const submitArtwork = jest.fn(async () => "result");
      mockMutation.mockReturnValue({
        submitArtwork,
        uploadProgress: 0,
        submissionPhase: "idle",
        submissionError: undefined,
        submissionErrorCode: null,
        isSubmitting: false,
        ...outcome,
      } as any);
      formState.currentStep = SubmissionStep.ADDITIONAL_INFO;
      formState.existingMedia = {
        url: "https://example.com/art.png",
        mimeType: "image/png",
      };
      const form = (
        <MemesArtSubmissionContainer
          onClose={onClose}
          wave={wave}
          sourceDrop={sourceDrop()}
          editing
        />
      );
      render(
        onNetwork ? (
          <ChainEntryEditOpenedOn.Provider
            value={{ dropId: "source-1", entryId: `0x${"ab".repeat(32)}` }}
          >
            {form}
          </ChainEntryEditOpenedOn.Provider>
        ) : (
          form
        )
      );
      return submitArtwork;
    };

    it("opens the prefilled form directly, with the time left and Save Changes", () => {
      setupEdit();
      expect(
        screen.queryByRole("heading", {
          name: /this creates a new submission/i,
        })
      ).not.toBeInTheDocument();
      expect(screen.getByText("Edit Submission")).toBeInTheDocument();
      expect(screen.getByText(/12 minutes left/)).toBeInTheDocument();
      expect(additionalInfoProps.submitLabel).toBe("Save Changes");
      expect(mockIdentity).toHaveBeenCalledWith(wave, { editing: true });
    });

    it("says a withdrawn submission was withdrawn", async () => {
      const withdrawn = context(0);
      mockFetchDropCompetitionContext.mockResolvedValue({
        ...withdrawn,
        entry: { ...withdrawn.entry, status: "WITHDRAWN" },
      });
      const submitArtwork = setupEdit();
      await act(async () => {
        await additionalInfoProps.onSubmit();
      });
      expect(submitArtwork).not.toHaveBeenCalled();
      expect(screen.getByRole("alert")).toHaveTextContent(
        "This submission was withdrawn, so it can't be edited."
      );
    });

    it("says the wallet changed in identity words and saves nothing", async () => {
      mockFetchDropCompetitionContext.mockResolvedValue(context(0));
      const submitArtwork = setupEdit();
      const wallet = jest.requireMock("@/services/auth/auth.utils")
        .getWalletAddress as jest.Mock;
      wallet.mockReturnValue("0x999");
      try {
        await act(async () => {
          await additionalInfoProps.onSubmit();
        });
      } finally {
        wallet.mockReturnValue("0x123");
      }
      expect(submitArtwork).not.toHaveBeenCalled();
      expect(mockAuth().setToast).toHaveBeenCalledWith({
        message:
          "The active wallet changed. Check that you're using the right identity, then try again.",
        type: "error",
      });
    });

    it("saves straight away when the entry has no votes", async () => {
      mockFetchDropCompetitionContext.mockResolvedValue(context(0));
      const submitArtwork = setupEdit();
      await act(async () => {
        await additionalInfoProps.onSubmit();
      });
      await waitFor(() => expect(submitArtwork).toHaveBeenCalledTimes(1));
      expect(mockFetchDropCompetitionContext).toHaveBeenCalledWith(
        "w1",
        "source-1"
      );
      expect(submitArtwork).toHaveBeenCalledWith(
        expect.objectContaining({
          editTarget: { entryId: "entry-1", dropId: "source-1" },
        }),
        "0x123",
        false,
        expect.anything()
      );
    });

    it("says the edit resets the votes, with the count, before signing", async () => {
      const user = userEvent.setup();
      mockFetchDropCompetitionContext.mockResolvedValue(context(3));
      const submitArtwork = setupEdit();
      await act(async () => {
        await additionalInfoProps.onSubmit();
      });
      expect(
        await screen.findByRole("heading", { name: "Save your changes?" })
      ).toBeInTheDocument();
      expect(
        screen.getByRole("alertdialog", { name: "Save your changes?" })
      ).toHaveAccessibleDescription(
        "Editing resets the votes this entry has received. Votes from 3 voters will be removed. They can vote again on the edited version."
      );
      expect(
        screen.getByText("Editing resets the votes this entry has received.")
      ).toBeInTheDocument();
      expect(
        screen.getByText(
          "Votes from 3 voters will be removed. They can vote again on the edited version."
        )
      ).toBeInTheDocument();
      expect(submitArtwork).not.toHaveBeenCalled();
      await user.click(
        screen.getByRole("button", { name: "Save and Reset Votes" })
      );
      await waitFor(() =>
        expect(submitArtwork).toHaveBeenCalledWith(
          expect.objectContaining({
            editTarget: { entryId: "entry-1", dropId: "source-1" },
          }),
          "0x123",
          false,
          expect.anything()
        )
      );
    });

    it("says an edit on the 6529 Network costs a fee, in the note and the vote reset dialog", async () => {
      mockFetchDropCompetitionContext.mockResolvedValue(context(2));
      const submitArtwork = setupEdit({}, true);
      const note = additionalInfoProps.editCopy.signingNote;
      expect(note.notice).toBe("Wallet signature · Fee in $fake6529");
      expect(note.review).toContain("the edit costs a fee in $fake6529");
      expect(note.review).not.toContain("this entry's ID");
      await act(async () => {
        await additionalInfoProps.onSubmit();
      });
      expect(
        await screen.findByText(
          "Next, your wallet asks you to sign. The edit costs a fee in $fake6529."
        )
      ).toBeInTheDocument();
      expect(screen.queryByText(/costs no gas/)).not.toBeInTheDocument();
      expect(submitArtwork).not.toHaveBeenCalled();
    });

    it("keeps the no-gas lines for an edit 6529.io saves", async () => {
      mockFetchDropCompetitionContext.mockResolvedValue(context(2));
      setupEdit();
      const note = additionalInfoProps.editCopy.signingNote;
      expect(note.review).toContain("this entry's ID");
      expect(note.review).toContain("costs no gas");
      expect(note.review).not.toContain("$fake6529");
      expect(note.notice).toBeUndefined();
      await act(async () => {
        await additionalInfoProps.onSubmit();
      });
      expect(
        await screen.findByText(
          "Next, your wallet asks you to sign. It costs no gas."
        )
      ).toBeInTheDocument();
    });

    it("returns to the form when the artist keeps editing", async () => {
      const user = userEvent.setup();
      mockFetchDropCompetitionContext.mockResolvedValue(context(1));
      const submitArtwork = setupEdit();
      const save = screen.getByTestId("additional-submit");
      save.focus();
      await act(async () => {
        await additionalInfoProps.onSubmit();
      });
      expect(
        await screen.findByText(
          "The vote from 1 voter will be removed. They can vote again on the edited version."
        )
      ).toBeInTheDocument();
      expect(save).not.toBeVisible();
      await user.click(screen.getByRole("button", { name: "Keep Editing" }));
      expect(screen.getByTestId("additional-submit")).toBeVisible();
      await waitFor(() => expect(save).toHaveFocus());
      expect(submitArtwork).not.toHaveBeenCalled();
    });

    it("offers no Save once the window has closed while the form is open", () => {
      formState.currentStep = SubmissionStep.ADDITIONAL_INFO;
      render(
        <MemesArtSubmissionContainer
          onClose={onClose}
          wave={wave}
          sourceDrop={{ ...sourceDrop(), created_at: Date.now() - 16 * 60_000 }}
          editing
        />
      );
      expect(additionalInfoProps.identity.canSubmit).toBe(false);
      expect(
        screen.getAllByText(
          "The 15-minute edit window has closed. Your submission was not changed."
        ).length
      ).toBeGreaterThan(0);
    });

    it("never sends an edit without its entry as a new submission", async () => {
      const submitArtwork = setupEdit();
      let result: unknown = "not run";
      await act(async () => {
        result = await mockEditSubmit.current?.();
      });
      expect(result).toBeNull();
      expect(submitArtwork).not.toHaveBeenCalled();
    });

    it("refuses at confirm once the window has passed, before any upload or signature", async () => {
      const user = userEvent.setup();
      mockFetchDropCompetitionContext.mockResolvedValue(
        context(3, Date.now() - 15 * 60_000 + 2_000)
      );
      const submitArtwork = setupEdit();
      await act(async () => {
        await additionalInfoProps.onSubmit();
      });
      await screen.findByRole("heading", { name: "Save your changes?" });
      const later = Date.now() + 5_000;
      const clock = jest.spyOn(Date, "now").mockReturnValue(later);
      try {
        await user.click(
          screen.getByRole("button", { name: "Save and Reset Votes" })
        );
      } finally {
        clock.mockRestore();
      }
      expect(submitArtwork).not.toHaveBeenCalled();
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Submissions can be edited only in the first 15 minutes after submitting."
      );
    });

    it("keeps a failed save's reason in the form and offers no Save a new try can't fix", () => {
      setupEdit({
        submissionPhase: "error",
        submissionError:
          "This decision isn't taking entries, so this submission can't be edited.",
        submissionErrorCode: "COMPETITION_NOT_ACCEPTING",
      });
      expect(screen.getByRole("alert")).toHaveTextContent(
        "This decision isn't taking entries, so this submission can't be edited."
      );
      expect(additionalInfoProps.editCopy.actionLabels.closed).toBe(
        "Editing Closed"
      );
      // No signing note either: the form can't save.
      expect(additionalInfoProps.identity.canSubmit).toBe(false);
    });

    it("says the window closed when the server's clock says so", () => {
      setupEdit({
        submissionPhase: "error",
        submissionError: "Closed",
        submissionErrorCode: "COMPETITION_ENTRY_EDIT_WINDOW_CLOSED",
      });
      expect(
        screen.getAllByText(
          "The 15-minute edit window has closed. Your submission was not changed."
        ).length
      ).toBeGreaterThan(0);
    });

    it("says a declined signature saved nothing, and Save stays offered", () => {
      setupEdit({
        submissionPhase: "idle",
        submissionError: "Signature declined. Nothing was saved.",
        submissionErrorCode: "SIGNATURE_DECLINED",
      });
      expect(
        screen.getByText("Signature declined. Nothing was saved.")
      ).toBeInTheDocument();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(additionalInfoProps.editCopy.actionLabels.closed).toBeUndefined();
    });

    it("shows an edit's wallet failure once, in its own form message", () => {
      setupEdit({
        submissionPhase: "error",
        submissionError:
          "Your wallet couldn't sign the edit. Nothing was saved.",
        submissionErrorCode: null,
        signingOutcome: "failed",
      });
      // No second, new-submission footer message in the edit form.
      expect(additionalInfoProps.signingOutcome).toBeNull();
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Your wallet couldn't sign the edit. Nothing was saved."
      );
      expect(additionalInfoProps.editCopy.actionLabels.closed).toBeUndefined();
    });

    it("offers no collaborator picker in an edit: collaborators can't change", () => {
      formState.currentStep = SubmissionStep.ARTWORK;
      render(
        <MemesArtSubmissionContainer
          onClose={onClose}
          wave={wave}
          sourceDrop={sourceDrop()}
          editing
        />
      );
      expect(artworkProps.onCollaboratorsChange).toBeUndefined();
    });

    describe("the terms agreed to when submitting", () => {
      const editedDrop = () => ({
        ...sourceDrop(),
        wave: { id: "w1" },
        parts: [
          {
            content: "",
            media: [
              { url: "https://example.com/art.png", mime_type: "image/png" },
            ],
          },
        ],
      });

      it("opens on the artwork with a note, and shows the terms on request", async () => {
        const user = userEvent.setup();
        renderWithForm(
          <MemesArtSubmissionContainer
            onClose={onClose}
            wave={TERMS_WAVE}
            sourceDrop={editedDrop()}
            editing
          />
        );
        expect(mockForm).toHaveBeenCalledWith(
          TERMS,
          expect.anything(),
          undefined,
          TERMS
        );
        expect(screen.queryByTestId("agreement")).not.toBeInTheDocument();
        expect(screen.getByTestId("artwork")).toBeInTheDocument();
        expect(screen.getByText(AGREED_NOTE)).toBeVisible();
        const terms = screen.getByText(TERMS.terms);
        expect(terms).not.toBeVisible();
        await user.click(screen.getByText("View the terms"));
        expect(terms).toBeVisible();
      });

      it("signs the saved edit with the wave's terms", async () => {
        mockFetchDropCompetitionContext.mockResolvedValue(context(0));
        const submitArtwork = jest.fn(async () => "result");
        mockMutation.mockReturnValue({
          ...mockMutation(),
          submitArtwork,
          submissionErrorCode: null,
        } as any);
        renderWithForm(
          <MemesArtSubmissionContainer
            onClose={onClose}
            wave={TERMS_WAVE}
            sourceDrop={editedDrop()}
            editing
          />
        );
        act(() => artworkProps.onSubmit());
        await act(async () => {
          await additionalInfoProps.onSubmit();
        });
        await waitFor(() =>
          expect(submitArtwork).toHaveBeenCalledWith(
            expect.objectContaining({
              waveId: "w1",
              termsOfService: TERMS.terms,
              editTarget: { entryId: "entry-1", dropId: "source-1" },
            }),
            "0x123",
            false,
            expect.anything()
          )
        );
      });

      it("returns to the terms when they change during the edit, keeping the changes", () => {
        const drop = editedDrop();
        const { rerender } = renderWithForm(
          <MemesArtSubmissionContainer
            onClose={onClose}
            wave={TERMS_WAVE}
            sourceDrop={drop}
            editing
          />
        );
        act(() => artworkProps.setTraits({ title: "Edited title" }));
        rerender(
          <MemesArtSubmissionContainer
            onClose={onClose}
            wave={{ ...TERMS_WAVE, participation: { terms: "Updated terms" } }}
            sourceDrop={drop}
            editing
          />
        );
        expect(screen.getByTestId("agreement")).toHaveTextContent(
          "Updated terms"
        );
        expect(agreementProps.agreements).toBe(false);
        expect(agreementProps.reviewRequired).toBe(true);

        act(() => agreementProps.setAgreements(true));
        act(() => agreementProps.onContinue());
        expect(artworkProps.traits.title).toBe("Edited title");
        // The artist agreed to these terms just now, not when submitting.
        expect(screen.queryByText(AGREED_NOTE)).not.toBeInTheDocument();
      });
    });

    it("answers Escape in the vote reset dialog as Keep Editing, not by closing the form", async () => {
      mockFetchDropCompetitionContext.mockResolvedValue(context(2));
      const submitArtwork = setupEdit();
      await act(async () => {
        await additionalInfoProps.onSubmit();
      });
      const dialog = await screen.findByRole("alertdialog", {
        name: "Save your changes?",
      });
      const outer = jest.fn();
      document.addEventListener("keydown", outer);
      const escape = new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
        cancelable: true,
      });
      act(() => {
        dialog.dispatchEvent(escape);
      });
      document.removeEventListener("keydown", outer);
      expect(escape.defaultPrevented).toBe(true);
      expect(outer).not.toHaveBeenCalled();
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
      expect(screen.getByTestId("additional-submit")).toBeVisible();
      expect(onClose).not.toHaveBeenCalled();
      expect(submitArtwork).not.toHaveBeenCalled();
    });

    it("answers Android Back in the vote reset dialog as Keep Editing, not by closing the form", async () => {
      mockFetchDropCompetitionContext.mockResolvedValue(context(2));
      const submitArtwork = setupEdit();
      await act(async () => {
        await additionalInfoProps.onSubmit();
      });
      const dialog = await screen.findByRole("alertdialog", {
        name: "Save your changes?",
      });
      const layer = [...mockBackLayers]
        .reverse()
        .find((item) => item.element.current === dialog);
      expect(layer).toBeDefined();
      act(() => layer!.onBack());
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
      expect(screen.getByTestId("additional-submit")).toBeVisible();
      expect(onClose).not.toHaveBeenCalled();
      expect(submitArtwork).not.toHaveBeenCalled();
    });

    it("refuses to sign once the 15-minute window has closed", async () => {
      const setToast = jest.fn();
      mockAuth.mockReturnValue({
        connectedProfile: null,
        requestAuth: jest.fn(async () => ({ success: true })),
        setToast,
      } as any);
      mockFetchDropCompetitionContext.mockResolvedValue(
        context(0, Date.now() - 15 * 60_000)
      );
      const submitArtwork = setupEdit();
      await act(async () => {
        await additionalInfoProps.onSubmit();
      });
      expect(setToast).toHaveBeenCalledWith({
        type: "error",
        title: "Couldn't save your changes.",
        description:
          "Submissions can be edited only in the first 15 minutes after submitting. Your submission was not changed.",
      });
      expect(submitArtwork).not.toHaveBeenCalled();
      // The refusal also stays in the form, not only in the toast.
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Submissions can be edited only in the first 15 minutes after submitting."
      );
    });
  });
});
