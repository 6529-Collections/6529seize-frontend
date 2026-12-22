import { RouteLanguageContext } from "@/components/i18n/RouteLanguageContext";
import type { MessageLocale } from "@/i18n/locales";
import { AuthContext } from "@/components/auth/Auth";
import { ChainEntryEditOpenedOn } from "@/components/chain-waves/ChainEntryEditOpenedOn";
import {
  useArtworkSubmissionMutation,
  type SubmittedArtwork,
} from "@/components/waves/memes/submission/hooks/useArtworkSubmissionMutation";
import type { ApiCompetition } from "@/generated/models/ApiCompetition";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import type { TraitsData } from "@/components/waves/memes/submission/types/TraitsData";
import { commonApiPost } from "@/services/api/common-api";
import { getWalletAddress } from "@/services/auth/auth.utils";
import { CompetitionEntryReadBackError } from "@/hooks/competitions/competitionEntryReadBackError";
import { getAuthStateFingerprint } from "@/services/auth/auth-token-fingerprint";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  render,
  renderHook,
  waitFor,
  within,
} from "@testing-library/react";
import { AppToastContent } from "@/components/utils/toast/AppToast";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import { isChainIdentityActive } from "@/lib/chain-identity/active";
import { chainGateway } from "@/lib/chain-identity/gateway";
import { identityOfWallet } from "@/lib/chain-waves/signing";
import type { ReactNode } from "react";
import { prepareProposalCard } from "@/components/waves/memes/submission/utils/prepareProposalCard";
import { createInitialState } from "@/components/waves/memes/submission/hooks/artworkSubmissionFormState";
import { ApiProposalFrameResponseMimeTypeEnum } from "@/generated/models/ApiProposalFrameResponse";
import { ApiMediaUploadPurpose } from "@/generated/models/ApiMediaUploadPurpose";
import { multiPartUpload } from "@/components/waves/create-wave/services/multiPartUpload";
import { WalletSigningError } from "@/helpers/wallet-error.helpers";

jest.mock(
  "@/components/waves/memes/submission/utils/prepareProposalCard",
  () => ({ prepareProposalCard: jest.fn() })
);
jest.mock("@/components/waves/create-wave/services/multiPartUpload", () => ({
  multiPartUpload: jest.fn(),
}));

jest.mock("@/lib/chain-identity/active", () => ({
  ...jest.requireActual("@/lib/chain-identity/active"),
  isChainIdentityActive: jest.fn(() => false),
}));
jest.mock("@/services/api/common-api", () => ({
  commonApiPost: jest.fn(),
  getStructuredApiErrorCode: jest.requireActual("@/services/api/common-api")
    .getStructuredApiErrorCode,
  getStructuredApiErrorStatus: jest.requireActual("@/services/api/common-api")
    .getStructuredApiErrorStatus,
}));
const mockChainEntrySubmit = jest.fn();
const mockChainEntryEdit = jest.fn();
let mockChainEntriesActive = false;
// Rule version 17 on the chain: entries there can be edited there.
let mockChainEditsOn = false;
jest.mock("@/components/chain-waves/useChainEntryWriters", () => ({
  useChainEntrySubmit: () =>
    mockChainEntriesActive ? mockChainEntrySubmit : null,
  useChainEntryEdit: () =>
    mockChainEntriesActive && mockChainEditsOn ? mockChainEntryEdit : null,
  invalidateChainEntryQueries: jest.fn().mockResolvedValue(undefined),
}));
const mockEditRoute = jest.fn();
jest.mock("@/components/chain-waves/chainEntryEditRoute", () => ({
  chainEntryEditRoute: (...args: unknown[]) => mockEditRoute(...args),
}));
const mockHeldEntryIn = jest.fn((..._args: unknown[]): unknown => null);
jest.mock("@/lib/chain-waves/heldWrites", () => ({
  heldEntryIn: (...args: unknown[]) => mockHeldEntryIn(...args),
}));
jest.mock("@/services/auth/auth.utils", () => ({
  getAuthJwt: jest.fn(() => "test-jwt"),
  getWalletAddress: jest.fn(() => "0xabc"),
}));

const mockCommonApiPost = commonApiPost as jest.MockedFunction<
  typeof commonApiPost
>;

const expectedAuthStateFingerprint = getAuthStateFingerprint({
  walletAddress: "0xabc",
  jwt: "test-jwt",
});

const submissionData = {
  externalMedia: {
    url: "ipfs://bafy-art",
    mimeType: "image/png",
  },
  traits: {
    title: "Artwork",
    description: "Description",
    artist: "Alice",
    seizeArtistProfile: "alice",
  } as TraitsData,
  isAdditionalActionPromised: false,
  waveId: "wave-1",
  waveName: "The Memes Main Stage",
  termsOfService: "Terms",
};

const createDeferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((promiseResolve) => {
    resolve = promiseResolve;
  });
  return { promise, resolve };
};

const defaultCompetition = {
  id: "original-primary",
  wave_id: "wave-1",
  config_version: 3,
} as ApiCompetition;
const setupHook = (
  competition: ApiCompetition | null = defaultCompetition,
  // The entry version an entry's panel filled an edit form from.
  openedOn: {
    readonly dropId: string;
    readonly entryId: `0x${string}`;
  } | null = null,
  locale: MessageLocale = "en-US"
) => {
  const requestAuth = jest.fn(async () => ({ success: true }));
  const setToast = jest.fn();
  const queryClient = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  });
  const wrapper = ({ children }: { readonly children: ReactNode }) => (
    <RouteLanguageContext.Provider value={locale}>
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={{ requestAuth, setToast } as any}>
          <ChainEntryEditOpenedOn.Provider value={openedOn}>
            {children}
          </ChainEntryEditOpenedOn.Provider>
        </AuthContext.Provider>
      </QueryClientProvider>
    </RouteLanguageContext.Provider>
  );
  const hook = renderHook(() => useArtworkSubmissionMutation(competition), {
    wrapper,
  });
  return { ...hook, requestAuth, setToast };
};

const submitOptions = {
  expectedAuthStateFingerprint,
  identityChangedMessage: "Wallet changed",
};

describe("useArtworkSubmissionMutation", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockNativeEntry.mockReset().mockResolvedValue({ id: "native-artwork" });
  });

  it("translates a missing artwork title without requesting a signature", async () => {
    const { result, requestAuth, setToast } = setupHook(null, null, "fr-FR");
    const data = {
      ...submissionData,
      traits: { ...submissionData.traits, title: "" },
    };
    await act(async () => {
      await result.current.submitArtwork(data, "0xabc", false, submitOptions);
    });
    expect(setToast).toHaveBeenCalledWith({
      message: "Ajoutez un titre à votre œuvre.",
      type: "error",
    });
    expect(requestAuth).not.toHaveBeenCalled();
    expect(mockNativeEntry).not.toHaveBeenCalled();
  });

  it("translates a sign-in refusal in the form and toast but keeps the original error for callbacks", async () => {
    const { result, requestAuth, setToast } = setupHook(null, null, "fr-FR");
    requestAuth.mockResolvedValueOnce({ success: false });
    const onError = jest.fn();
    const onPhaseChange = jest.fn();
    await act(async () => {
      await result.current.submitArtwork(submissionData, "0xabc", false, {
        ...submitOptions,
        onError,
        onPhaseChange,
      });
    });
    expect(result.current.submissionError).toBe("Authentification requise");
    expect(setToast).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "error",
        details: "Authentification requise",
      })
    );
    expect(onPhaseChange).toHaveBeenLastCalledWith(
      "error",
      "Authentication required"
    );
    expect(onError).toHaveBeenCalledWith(new Error("Authentication required"));
    expect(mockCommonApiPost).not.toHaveBeenCalled();
    expect(mockNativeEntry).not.toHaveBeenCalled();
  });

  it("locks duplicate attempts and stays loading through the native signed command", async () => {
    const post = createDeferred<ApiDrop>();
    mockNativeEntry.mockReturnValue(post.promise);
    const { result, requestAuth } = setupHook();

    let firstSubmission!: Promise<SubmittedArtwork | null>;
    let duplicateSubmission!: Promise<SubmittedArtwork | null>;
    act(() => {
      firstSubmission = result.current.submitArtwork(
        submissionData,
        "0xabc",
        false,
        submitOptions
      );
      duplicateSubmission = result.current.submitArtwork(
        submissionData,
        "0xabc",
        false,
        submitOptions
      );
    });

    await waitFor(() => {
      expect(result.current.isSubmitting).toBe(true);
      expect(result.current.submissionPhase).toBe("processing");
    });
    await expect(duplicateSubmission).resolves.toBeNull();

    expect(requestAuth).toHaveBeenCalledWith({
      expectedAuthStateFingerprint,
    });

    await act(async () => {
      post.resolve({ id: "drop-1" } as ApiDrop);
      await firstSubmission;
    });
    expect(result.current.submissionPhase).toBe("success");
    expect(result.current.isSubmitting).toBe(false);
    expect(mockNativeEntry).toHaveBeenCalledTimes(1);
    expect(mockCommonApiPost).not.toHaveBeenCalled();
    expect(prepareProposalCard).not.toHaveBeenCalled();
  });

  it("keeps initial collaborators in the native submission payload", async () => {
    const { result } = setupHook();
    await act(async () => {
      await result.current.submitArtwork(
        {
          ...submissionData,
          collaborators: [
            { id: "B", handle: "artistB", display: "artistB", pfp: null },
          ],
        },
        "0xabc",
        false,
        submitOptions
      );
    });
    expect(mockNativeEntry).toHaveBeenCalledWith(
      expect.objectContaining({
        collaborator_ids: ["B"],
        signature: null,
      })
    );
    expect(mockCommonApiPost).not.toHaveBeenCalled();
  });

  it("unlocks retry and returns to idle when signing is canceled", async () => {
    mockNativeEntry.mockRejectedValue(
      Object.assign(new Error("Canceled"), { code: 4001 })
    );
    const { result } = setupHook();

    await act(async () => {
      await result.current.submitArtwork(
        submissionData,
        "0xabc",
        false,
        submitOptions
      );
    });

    expect(result.current.submissionPhase).toBe("idle");
    expect(result.current.isSubmitting).toBe(false);

    await act(async () => {
      await result.current.submitArtwork(
        submissionData,
        "0xabc",
        false,
        submitOptions
      );
    });
    expect(mockNativeEntry).toHaveBeenCalledTimes(2);
    expect(mockCommonApiPost).not.toHaveBeenCalled();
  });

  it("says signing was cancelled, without a toast", async () => {
    mockNativeEntry.mockRejectedValue(
      Object.assign(new Error("Canceled"), { code: 4001 })
    );
    const { result, setToast } = setupHook();

    await act(async () => {
      await result.current.submitArtwork(
        submissionData,
        "0xabc",
        false,
        submitOptions
      );
    });

    expect(result.current.signingOutcome).toBe("cancelled");
    expect(result.current.submissionPhase).toBe("idle");
    expect(setToast).not.toHaveBeenCalled();
  });

  it("reports a failed signature in the form, with no toast and no wallet text", async () => {
    mockNativeEntry.mockRejectedValue(
      new WalletSigningError(
        Object.assign(
          new Error("Internal JSON-RPC error. Version: viem@2.52.2"),
          { code: -32603 }
        )
      )
    );
    const { result, setToast } = setupHook();

    await act(async () => {
      await result.current.submitArtwork(
        submissionData,
        "0xabc",
        false,
        submitOptions
      );
    });

    expect(result.current.signingOutcome).toBe("failed");
    expect(result.current.submissionPhase).toBe("error");
    expect(result.current.isSubmitting).toBe(false);
    expect(setToast).not.toHaveBeenCalled();
    expect(result.current.submissionError).not.toMatch(/JSON-RPC|viem/);

    // A new attempt clears the previous outcome.
    mockNativeEntry.mockResolvedValue({ id: "native-artwork" });
    await act(async () => {
      await result.current.submitArtwork(
        submissionData,
        "0xabc",
        false,
        submitOptions
      );
    });
    expect(result.current.signingOutcome).toBeNull();
  });

  it("signs and submits the published HTML, framed still, and original editing metadata", async () => {
    mockNativeEntry.mockResolvedValue({ id: "drop-framed" });
    const operationalData = createInitialState({}).operationalData;
    operationalData.additional_media.preview_image =
      "https://example.com/framed.png";
    const metadata = {
      version: 1 as const,
      layout: "portrait" as const,
      media_url: submissionData.externalMedia.url,
      mime_type: "image/png",
      preview_image: "",
    };
    jest.mocked(prepareProposalCard).mockResolvedValue({
      media: {
        url: "ipfs://bafyframe/index.html",
        mime_type: ApiProposalFrameResponseMimeTypeEnum.TextHtml,
      },
      operationalData,
      metadata,
    });
    const { result } = setupHook();
    await act(async () => {
      await result.current.submitArtwork(
        { ...submissionData, operationalData, proposalFrame: "portrait" },
        "0xabc",
        false,
        submitOptions
      );
    });
    expect(mockNativeEntry).toHaveBeenCalledWith(
      expect.objectContaining({
        parts: expect.arrayContaining([
          expect.objectContaining({
            media: [
              { url: "ipfs://bafyframe/index.html", mime_type: "text/html" },
            ],
          }),
        ]),
        metadata: expect.arrayContaining([
          {
            data_key: "proposal_frame",
            data_value: JSON.stringify(metadata),
          },
        ]),
      })
    );
    expect(mockCommonApiPost).not.toHaveBeenCalled();
  });

  it("does not request a signature or submit a drop if frame publication fails", async () => {
    jest
      .mocked(prepareProposalCard)
      .mockRejectedValue(new Error("Frame publication failed"));
    const { result, setToast } = setupHook();
    await act(async () => {
      await result.current.submitArtwork(
        { ...submissionData, proposalFrame: "portrait" },
        "0xabc",
        false,
        submitOptions
      );
    });
    expect(mockNativeEntry).not.toHaveBeenCalled();
    expect(mockCommonApiPost).not.toHaveBeenCalled();
    expect(result.current.submissionError).toBe("Frame publication failed");
    expect(setToast).toHaveBeenCalledWith({
      type: "error",
      message: "Frame publication failed.",
    });
  });

  it("reports a failed file upload in French and preserves the callback error", async () => {
    const failure = new Error("Upload interrupted");
    jest.mocked(multiPartUpload).mockRejectedValueOnce(failure);
    const { result, requestAuth, setToast } = setupHook(
      defaultCompetition,
      null,
      "fr-FR"
    );
    const imageFile = new File(["art"], "artwork.png", { type: "image/png" });
    const onPhaseChange = jest.fn();
    const onError = jest.fn();

    await act(async () => {
      await result.current.submitArtwork(
        { ...submissionData, externalMedia: undefined, imageFile },
        "0xabc",
        false,
        { ...submitOptions, onPhaseChange, onError }
      );
    });

    expect(onPhaseChange).toHaveBeenCalledWith("uploading", undefined);
    expect(onPhaseChange).toHaveBeenCalledWith(
      "error",
      "Error uploading file: Upload interrupted"
    );
    expect(onError).toHaveBeenCalledWith(failure);
    expect(setToast).toHaveBeenCalledWith({
      type: "error",
      message: "Erreur lors de l’envoi du fichier : Upload interrupted",
    });
    expect(requestAuth).not.toHaveBeenCalled();
    expect(mockCommonApiPost).not.toHaveBeenCalled();
    expect(mockNativeEntry).not.toHaveBeenCalled();
  });

  it("uploads the artwork file as a decision entry, keeping the original", async () => {
    const uploaded = {
      url: "https://cdn.example/artwork.png",
      mime_type: "image/png",
    };
    jest.mocked(multiPartUpload).mockResolvedValue(uploaded);
    const imageFile = new File(["art"], "artwork.png", { type: "image/png" });
    const { result } = setupHook();
    await act(async () => {
      await result.current.submitArtwork(
        { ...submissionData, externalMedia: undefined, imageFile },
        "0xabc",
        false,
        submitOptions
      );
    });
    expect(multiPartUpload).toHaveBeenCalledWith(
      expect.objectContaining({
        file: imageFile,
        path: "drop",
        purpose: ApiMediaUploadPurpose.DecisionEntry,
      })
    );
    expect(mockNativeEntry).toHaveBeenCalledWith(
      expect.objectContaining({
        parts: expect.arrayContaining([
          expect.objectContaining({ media: [uploaded] }),
        ]),
      })
    );
  });
});

const mockNativeEntry = jest.fn();
jest.mock("@/hooks/competitions/useCompetitionEntrySubmit", () => ({
  useCompetitionEntrySubmit: (competition: ApiCompetition | null) =>
    competition
      ? mockNativeEntry
      : () => {
          throw new Error("Competition entry scope is required");
        },
}));

it("rejects an explicit missing scope without posting a legacy drop", async () => {
  mockNativeEntry.mockClear();
  const { result } = setupHook(null);
  await act(async () => {
    await result.current.submitArtwork(
      submissionData,
      "0xabc",
      false,
      submitOptions
    );
  });
  expect(mockNativeEntry).not.toHaveBeenCalled();
  expect(mockCommonApiPost).not.toHaveBeenCalled();
  expect(result.current.submissionError).toBe(
    "Competition entry scope is required"
  );
});

describe("useArtworkSubmissionMutation on the 6529 Network", () => {
  const receipt = { entryId: "0xentry", txId: "0xtx" };

  beforeEach(() => {
    mockChainEntriesActive = true;
    mockChainEntrySubmit.mockReset().mockResolvedValue(receipt);
    mockNativeEntry.mockClear();
    mockHeldEntryIn.mockReset().mockReturnValue(null);
  });

  afterEach(() => {
    mockChainEntriesActive = false;
  });

  it("sends the artwork there with no 6529.io sign-in or drop", async () => {
    const { result, requestAuth, setToast } = setupHook();
    let submitted: unknown;
    await act(async () => {
      submitted = await result.current.submitArtwork(
        submissionData,
        "0xabc",
        false,
        submitOptions
      );
    });

    expect(mockChainEntrySubmit).toHaveBeenCalledWith({
      request: expect.objectContaining({
        wave_id: "wave-1",
        title: "Artwork",
        signer_address: "0xabc",
      }),
      terms: null,
      onStage: expect.any(Function),
    });
    expect(submitted).toEqual({
      chainEntry: receipt,
      title: "Artwork",
      metadata: expect.arrayContaining([
        { data_key: "title", data_value: "Artwork" },
      ]),
      pending: false,
    });
    expect(requestAuth).not.toHaveBeenCalled();
    expect(mockNativeEntry).not.toHaveBeenCalled();
    expect(mockCommonApiPost).not.toHaveBeenCalled();
    expect(result.current.submissionPhase).toBe("success");
    expect(setToast).toHaveBeenCalledWith({
      title: "Done",
      description: "In a block. The network can still replace it.",
      type: "success",
    });
  });

  it("holds a new artwork while an entry in the wave isn't final", async () => {
    mockHeldEntryIn.mockImplementation((_records, waveId) =>
      waveId === "wave-1" ? { phase: "in_block" } : null
    );
    const { result, setToast } = setupHook();
    await act(async () => {
      await result.current.submitArtwork(
        submissionData,
        "0xabc",
        false,
        submitOptions
      );
    });
    expect(mockChainEntrySubmit).not.toHaveBeenCalled();
    // Only the signing wallet's entries hold it.
    expect(mockHeldEntryIn).toHaveBeenCalledWith(
      expect.anything(),
      "wave-1",
      "0xabc"
    );
    expect(result.current.submissionPhase).toBe("error");
    expect(setToast).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "error",
        description:
          "Your last entry isn't final yet. Wait for it before you send another.",
      })
    );
  });

  it("counts an artwork in no block yet as sent and offers no retry", async () => {
    const { ChainEntryPendingError } = jest.requireActual(
      "@/lib/chain-waves/entryWriters"
    );
    mockChainEntrySubmit.mockRejectedValue(
      new ChainEntryPendingError("not final yet", receipt)
    );
    const { result, setToast } = setupHook();
    let submitted: unknown;
    await act(async () => {
      submitted = await result.current.submitArtwork(
        submissionData,
        "0xabc",
        false,
        submitOptions
      );
    });
    expect(submitted).toMatchObject({ chainEntry: receipt, pending: true });
    expect(result.current.submissionPhase).toBe("success");
    expect(setToast).toHaveBeenCalledWith({
      message:
        "Your artwork was sent to the 6529 Network but isn't in a block yet. It may still land, so check in a few minutes before you send it again.",
      type: "warning",
    });
    expect(setToast).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: "error" })
    );
  });

  it("treats a wallet failure at the signing stage as a failed signature", async () => {
    mockChainEntrySubmit.mockImplementation(
      async ({ onStage }: { onStage: (stage: string) => void }) => {
        onStage("wallet");
        throw Object.assign(new Error("Internal JSON-RPC error."), {
          code: -32603,
        });
      }
    );
    const { result, setToast } = setupHook();
    await act(async () => {
      await result.current.submitArtwork(
        submissionData,
        "0xabc",
        false,
        submitOptions
      );
    });
    expect(result.current.signingOutcome).toBe("failed");
    expect(setToast).not.toHaveBeenCalled();
  });

  it("returns to idle when the wallet declines", async () => {
    mockChainEntrySubmit.mockRejectedValue(
      Object.assign(new Error("Canceled"), { code: 4001 })
    );
    const { result, setToast } = setupHook();
    await act(async () => {
      await result.current.submitArtwork(
        submissionData,
        "0xabc",
        false,
        submitOptions
      );
    });
    expect(result.current.submissionPhase).toBe("idle");
    expect(mockNativeEntry).not.toHaveBeenCalled();
    expect(setToast).not.toHaveBeenCalled();
  });

  it.each([
    [
      "a refusal before anything was sent",
      new ChainOperationError(
        "rejected",
        "This wallet has no identity on the 6529 Network yet."
      ),
      "This wallet has no identity on the 6529 Network yet.",
    ],
    [
      "a block's refusal",
      new ChainOperationError(
        "failed",
        "The 6529 Network refused this change: ENTRY_LIMIT.",
        "ENTRY_LIMIT"
      ),
      "The change didn't go through, and its fee was still charged. You already have as many entries in this decision as it allows.",
    ],
  ])(
    "shows the network's reason for %s, not 6529.io's connection error",
    async (_case, error, reason) => {
      mockChainEntrySubmit.mockRejectedValue(error);
      const { result, setToast } = setupHook();
      await act(async () => {
        await result.current.submitArtwork(
          submissionData,
          "0xabc",
          false,
          submitOptions
        );
      });
      // The form's error line.
      expect(result.current.submissionPhase).toBe("error");
      expect(result.current.submissionError).toBe(reason);
      // The toast, as 6529.io shows it through its own toast helpers.
      expect(setToast).toHaveBeenCalledTimes(1);
      expect(setToast.mock.calls[0][0].details).toBeUndefined();
      const toast = render(
        <AppToastContent toast={setToast.mock.calls[0][0]} />
      ).container;
      expect(toast).toHaveTextContent("Couldn't submit this artwork.");
      expect(toast).toHaveTextContent(reason);
      expect(toast).not.toHaveTextContent(
        /Network error|Wallet error|Please try again/
      );
    }
  );

  it("points a wallet with no identity to the identity page once it takes changes", async () => {
    jest.mocked(isChainIdentityActive).mockReturnValue(true);
    const lookup = jest
      .spyOn(chainGateway, "getIdentityByWallet")
      .mockResolvedValue(null);
    mockChainEntrySubmit.mockImplementation(() =>
      identityOfWallet(`0x${"12".repeat(20)}`)
    );
    try {
      const { result, setToast } = setupHook();
      await act(async () => {
        await result.current.submitArtwork(
          submissionData,
          "0xabc",
          false,
          submitOptions
        );
      });
      expect(result.current.submissionError).toBe(
        "This wallet has no identity on the 6529 Network yet."
      );
      const toast = render(
        <AppToastContent toast={setToast.mock.calls[0][0]} />
      ).container;
      expect(toast).toHaveTextContent(
        "This wallet has no identity on the 6529 Network yet. Create one on your identity page."
      );
      expect(
        within(toast).getByRole("link", { name: "your identity page" })
      ).toHaveAttribute("href", "/network/identity");
    } finally {
      jest.mocked(isChainIdentityActive).mockReturnValue(false);
      lookup.mockRestore();
    }
  });
});

describe("editing an entry", () => {
  const editTarget = { entryId: "entry-1", dropId: "drop-1" };
  beforeEach(() => {
    jest.clearAllMocks();
    mockChainEntriesActive = false;
    mockNativeEntry.mockReset().mockResolvedValue({ id: "drop-1" });
  });

  it("replaces the entry's content without collaborator invitations and says it saved", async () => {
    const { result, setToast } = setupHook();
    await act(async () => {
      await result.current.submitArtwork(
        {
          ...submissionData,
          collaborators: [
            { id: "B", handle: "artistB", display: "artistB", pfp: null },
          ],
          editTarget,
        },
        "0xabc",
        false,
        submitOptions
      );
    });
    expect(mockNativeEntry).toHaveBeenCalledWith(
      expect.not.objectContaining({ collaborator_ids: expect.anything() }),
      editTarget,
      {
        onSigning: expect.any(Function),
        onSigned: expect.any(Function),
      }
    );
    expect(setToast).toHaveBeenCalledWith({
      message: "Changes saved.",
      type: "success",
    });
  });

  it("explains the backend's refusal after the window closed", async () => {
    mockNativeEntry.mockRejectedValue({
      response: {
        body: JSON.stringify({
          error: "Refused",
          code: "COMPETITION_ENTRY_EDIT_WINDOW_CLOSED",
        }),
      },
    });
    const { result, setToast } = setupHook();
    await act(async () => {
      await result.current.submitArtwork(
        { ...submissionData, editTarget },
        "0xabc",
        false,
        submitOptions
      );
    });
    expect(setToast).toHaveBeenCalledWith({
      type: "error",
      title: "Couldn't save your changes.",
      description:
        "Submissions can be edited only in the first 15 minutes after submitting. Your submission was not changed.",
    }); // The form's own error line says the same, not the server's text.
    expect(result.current.submissionError).toBe(
      "Submissions can be edited only in the first 15 minutes after submitting. Your submission was not changed."
    );
  });

  it("sends no edit of an entry in a wave that moved to the 6529 Network", async () => {
    mockChainEntriesActive = true;
    const { result, setToast } = setupHook();
    await act(async () => {
      await result.current.submitArtwork(
        { ...submissionData, editTarget },
        "0xabc",
        false,
        submitOptions
      );
    });
    expect(mockChainEntrySubmit).not.toHaveBeenCalled();
    expect(mockNativeEntry).not.toHaveBeenCalled();
    expect(setToast).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Couldn't save your changes." })
    );
    expect(result.current.submissionError).toBe(
      "This wave moved to the 6529 Network, so its submissions can't be edited here."
    );
    expect(result.current.submissionErrorCode).toBe(
      "COMPETITION_ENTRY_EDIT_WAVE_MOVED"
    );
    mockChainEntriesActive = false;
  });

  it("says waiting for the wallet while it signs, then saving", async () => {
    const phases: string[] = [];
    mockNativeEntry.mockImplementation(
      async (
        _data: unknown,
        _target: unknown,
        signing: { onSigning: () => void; onSigned: () => void }
      ) => {
        signing.onSigning();
        signing.onSigned();
        return { id: "drop-1" };
      }
    );
    const { result } = setupHook();
    await act(async () => {
      await result.current.submitArtwork(
        { ...submissionData, editTarget },
        "0xabc",
        false,
        {
          ...submitOptions,
          onPhaseChange: (phase: string) => phases.push(phase),
        }
      );
    });
    expect(phases).toEqual(["processing", "signing", "processing", "success"]);
  });

  it("says a declined signature saved nothing, without a toast", async () => {
    mockNativeEntry.mockRejectedValue(
      Object.assign(new Error("User rejected"), { code: 4001 })
    );
    const onError = jest.fn();
    const { result, setToast } = setupHook();
    await act(async () => {
      await result.current.submitArtwork(
        { ...submissionData, editTarget },
        "0xabc",
        false,
        { ...submitOptions, onError }
      );
    });
    expect(result.current.submissionPhase).toBe("idle");
    expect(result.current.submissionError).toBe(
      "Signature declined. Nothing was saved."
    );
    expect(result.current.submissionErrorCode).toBe("SIGNATURE_DECLINED");
    expect(result.current.signingOutcome).toBe("cancelled");
    expect(onError).not.toHaveBeenCalled();
    expect(setToast).not.toHaveBeenCalled();
  });

  it("says in the edit's words that the wallet couldn't sign, without a toast", async () => {
    mockNativeEntry.mockRejectedValue(
      new WalletSigningError(new Error("device locked"))
    );
    const onError = jest.fn();
    const { result, setToast } = setupHook();
    await act(async () => {
      await result.current.submitArtwork(
        { ...submissionData, editTarget },
        "0xabc",
        false,
        { ...submitOptions, onError }
      );
    });
    expect(result.current.submissionPhase).toBe("error");
    // Not overwritten by the "may not have been saved" fallback.
    expect(result.current.submissionError).toBe(
      "Your wallet couldn't sign the edit. Nothing was saved."
    );
    expect(result.current.submissionErrorCode).toBeNull();
    expect(result.current.signingOutcome).toBe("failed");
    expect(setToast).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it("says nothing was saved for a refusal without a known code", async () => {
    mockNativeEntry.mockRejectedValue({
      status: 400,
      response: { body: JSON.stringify({ error: "Bad media" }) },
    });
    const { result } = setupHook();
    await act(async () => {
      await result.current.submitArtwork(
        { ...submissionData, editTarget },
        "0xabc",
        false,
        submitOptions
      );
    });
    expect(result.current.submissionError).toBe(
      "Your changes weren't saved. Check the form and try again."
    );
  });

  it("never says nothing was saved when the accepted edit couldn't be read back", async () => {
    mockNativeEntry.mockRejectedValue(
      new CompetitionEntryReadBackError({ status: 404 })
    );
    const { result } = setupHook();
    await act(async () => {
      await result.current.submitArtwork(
        { ...submissionData, editTarget },
        "0xabc",
        false,
        submitOptions
      );
    });
    expect(result.current.submissionError).toBe(
      "Your changes may not have been saved. Select Save Changes to try again."
    );
  });

  it("shows the localized wallet change in the form, not the internal error", async () => {
    const { result, requestAuth } = setupHook();
    // The wallet changes while the sign-in check runs.
    requestAuth.mockImplementationOnce(async () => {
      jest.mocked(getWalletAddress).mockReturnValue("0xdef");
      return { success: true };
    });
    try {
      await act(async () => {
        await result.current.submitArtwork(
          { ...submissionData, editTarget },
          "0xabc",
          false,
          submitOptions
        );
      });
      expect(mockNativeEntry).not.toHaveBeenCalled();
      expect(result.current.submissionError).toBe("Wallet changed");
    } finally {
      jest.mocked(getWalletAddress).mockReturnValue("0xabc");
    }
  });

  it("shows no server text for an unexpected failure", async () => {
    mockNativeEntry.mockRejectedValue({
      response: { body: JSON.stringify({ error: "Internal server error" }) },
    });
    const { result, setToast } = setupHook();
    await act(async () => {
      await result.current.submitArtwork(
        { ...submissionData, editTarget },
        "0xabc",
        false,
        submitOptions
      );
    });
    const message =
      "Your changes may not have been saved. Select Save Changes to try again.";
    expect(result.current.submissionError).toBe(message);
    expect(setToast).toHaveBeenCalledWith({
      type: "error",
      title: "Couldn't save your changes.",
      description: message,
    });
  });
});

describe("editing an entry on the 6529 Network", () => {
  const editTarget = { entryId: "entry-1", dropId: "0xdrop" };
  const receipt = {
    entryId: "0xedited",
    txId: "0xtx",
    replacedEntryId: "0xdrop",
  };
  // The entry's panel opened the form on the drop's latest version.
  const setupEdit = () =>
    setupHook(defaultCompetition, { dropId: "0xdrop", entryId: "0xlatest" });

  beforeEach(() => {
    jest.clearAllMocks();
    mockChainEntriesActive = true;
    mockChainEditsOn = true;
    mockChainEntryEdit.mockReset().mockResolvedValue(receipt);
    mockEditRoute.mockReset().mockResolvedValue("chain");
    mockNativeEntry.mockReset();
    mockHeldEntryIn.mockReset().mockReturnValue(null);
  });

  afterEach(() => {
    mockChainEntriesActive = false;
    mockChainEditsOn = false;
  });

  it("an edit of the title alone sends the media unchanged, with no new upload", async () => {
    const { result } = setupEdit();
    await act(async () => {
      await result.current.submitArtwork(
        {
          ...submissionData,
          // The entry's artwork as the edit form keeps it: no new file.
          externalMedia: undefined,
          existingMedia: { url: "ipfs://bafy-kept", mimeType: "image/png" },
          traits: { ...submissionData.traits, title: "A new title" },
          editTarget,
        },
        "0xabc",
        false,
        submitOptions
      );
    });
    expect(mockEditRoute).toHaveBeenCalledWith(
      expect.anything(),
      "0xdrop",
      "0xabc",
      undefined,
      "en-US"
    );
    expect(mockChainEntryEdit).toHaveBeenCalledTimes(1);
    const input = mockChainEntryEdit.mock.calls[0][0];
    expect(input.dropId).toBe("0xdrop");
    // The version the form was filled from goes with the edit.
    expect(input.openedOn).toBe("0xlatest");
    expect(input.request.title).toBe("A new title");
    expect(input.request.parts[0].media).toEqual([
      { url: "ipfs://bafy-kept", mime_type: "image/png" },
    ]);
    expect(multiPartUpload).not.toHaveBeenCalled();
    expect(mockChainEntrySubmit).not.toHaveBeenCalled();
    expect(mockNativeEntry).not.toHaveBeenCalled();
    expect(mockCommonApiPost).not.toHaveBeenCalled();
    expect(result.current.submissionPhase).toBe("success");
  });

  it("uploads no new file for an edit the route check refuses", async () => {
    mockEditRoute.mockResolvedValue("imported");
    const { result } = setupEdit();
    await act(async () => {
      await result.current.submitArtwork(
        {
          ...submissionData,
          externalMedia: undefined,
          imageFile: new File(["art"], "art.png", { type: "image/png" }),
          editTarget,
        },
        "0xabc",
        false,
        submitOptions
      );
    });
    expect(mockEditRoute).toHaveBeenCalled();
    expect(multiPartUpload).not.toHaveBeenCalled();
    expect(mockChainEntryEdit).not.toHaveBeenCalled();
    expect(result.current.submissionErrorCode).toBe(
      "COMPETITION_ENTRY_EDIT_WAVE_MOVED"
    );
  });

  it("edits nothing from a form the entry's panel didn't open, and says where the entry is edited", async () => {
    // No version the form was filled from.
    const { result } = setupHook();
    await act(async () => {
      await result.current.submitArtwork(
        {
          ...submissionData,
          externalMedia: undefined,
          imageFile: new File(["art"], "art.png", { type: "image/png" }),
          editTarget,
        },
        "0xabc",
        false,
        submitOptions
      );
    });
    expect(multiPartUpload).not.toHaveBeenCalled();
    expect(mockChainEntryEdit).not.toHaveBeenCalled();
    // An entry on the 6529 Network: the wave didn't move away from it.
    expect(result.current.submissionErrorCode).toBeNull();
    expect(result.current.submissionError).toBe(
      "To edit this entry, open it and use its Edit button. Nothing was uploaded or signed."
    );
  });

  it("keeps the wave-moved refusal for an entry brought over from 6529.io", async () => {
    mockEditRoute.mockResolvedValue("imported");
    const { result } = setupEdit();
    await act(async () => {
      await result.current.submitArtwork(
        { ...submissionData, editTarget },
        "0xabc",
        false,
        submitOptions
      );
    });
    expect(mockChainEntryEdit).not.toHaveBeenCalled();
    expect(result.current.submissionErrorCode).toBe(
      "COMPETITION_ENTRY_EDIT_WAVE_MOVED"
    );
  });

  it("keeps the wave-moved refusal while entries don't go to the 6529 Network, reading nothing", async () => {
    // No chain edit writer: the 6529 Network takes no waves writes now.
    mockChainEditsOn = false;
    const { result } = setupEdit();
    await act(async () => {
      await result.current.submitArtwork(
        { ...submissionData, editTarget },
        "0xabc",
        false,
        submitOptions
      );
    });
    expect(mockEditRoute).not.toHaveBeenCalled();
    expect(mockChainEntryEdit).not.toHaveBeenCalled();
    expect(result.current.submissionErrorCode).toBe(
      "COMPETITION_ENTRY_EDIT_WAVE_MOVED"
    );
  });

  it("before rule version 17, says the 6529 Network takes no edits yet, sending nothing", async () => {
    // The route check reads the rule version: below 17 it refuses, in the
    // words of that refusal.
    mockEditRoute.mockRejectedValue(
      new ChainOperationError(
        "rejected",
        "The 6529 Network doesn't take entry edits yet. Try again once it does.",
        "UNKNOWN_VERSION"
      )
    );
    const { result } = setupEdit();
    await act(async () => {
      await result.current.submitArtwork(
        { ...submissionData, editTarget },
        "0xabc",
        false,
        submitOptions
      );
    });
    expect(mockChainEntryEdit).not.toHaveBeenCalled();
    expect(result.current.submissionError).toBe(
      "The 6529 Network doesn't take entry edits yet. Try again once it does."
    );
  });

  it("says the chain's reason when its entry can't be edited now, sending nothing", async () => {
    mockEditRoute.mockRejectedValue(
      new ChainOperationError(
        "rejected",
        "The 15 minutes to edit this entry are over, so it can't be edited any more.",
        "EDIT_WINDOW_CLOSED"
      )
    );
    const { result } = setupEdit();
    await act(async () => {
      await result.current.submitArtwork(
        { ...submissionData, editTarget },
        "0xabc",
        false,
        submitOptions
      );
    });
    expect(mockChainEntryEdit).not.toHaveBeenCalled();
    expect(result.current.submissionError).toBe(
      "The 15 minutes to edit this entry are over, so it can't be edited any more."
    );
  });
});
