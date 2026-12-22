import React from "react";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useKeyPressEvent } from "react-use";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { DropMutationBody } from "@/components/waves/create-drop-content/drop-submission.types";
import { ApiCompetition } from "@/generated/models/ApiCompetition";
import { ApiDrop } from "@/generated/models/ApiDrop";
import type { ApiCreateDropRequest } from "@/generated/models/ApiCreateDropRequest";
import CreateDrop from "@/components/waves/CreateDrop";
import { DropMode } from "@/components/waves/dropComposer.types";
import { createMockAuthContext } from "@/__tests__/utils/testContexts";
import { AuthContext } from "@/components/auth/Auth";
import {
  QueryKey,
  ReactQueryWrapperContext,
} from "@/components/react-query-wrapper/ReactQueryWrapper";
import { setLanguagePreference } from "@/hooks/useLanguagePreference";
import { useWave } from "@/hooks/useWave";
import { commonApiPost } from "@/services/api/common-api";
import {
  DropClientDeliveryState,
  DropSize,
} from "@/helpers/waves/drop.helpers";
import { fetchWaveMetadata } from "@/services/api/waves-v2-api";
import * as deviceSigning from "@/lib/device-signing/sign-write";
import { DeviceEventKind } from "@/lib/device-signing/interim-event";
import { ChainEntryPendingError } from "@/lib/chain-waves/entryWriters";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import {
  AppToastContent,
  type AppToastInput,
} from "@/components/utils/toast/AppToast";

const mockReportDropSubmissionFailure = jest.fn();
jest.mock("@/utils/monitoring/dropSubmissionMonitoring", () => ({
  reportDropSubmissionFailure: (error: unknown) =>
    mockReportDropSubmissionFailure(error),
}));

const mockSetQueryData = jest.fn();
const mockInvalidateQueries = jest.fn(() => Promise.resolve());
const mockProcessDropRemoved = jest.fn();
const mockSenderOnError = jest.fn();
const mockRemoveTemporaryThreadReply = jest.fn();
jest.mock("@/components/waves/drops/reply-threads/pending-replies", () => ({
  ...jest.requireActual(
    "@/components/waves/drops/reply-threads/pending-replies"
  ),
  removeTemporaryThreadReply: (...args: unknown[]) =>
    mockRemoveTemporaryThreadReply(...args),
}));
const mockRefreshWaveMessages = jest.fn();
const mockProcessIncomingDrop = jest.fn();
const mockApplyOptimisticDropUpdate = jest.fn();
const mockSubmitCompetitionEntry = jest.fn();
const mockUseCompetitionEntrySubmit = jest.fn(
  (_competition: ApiCompetition | null) => mockSubmitCompetitionEntry
);
let mockUseRealMutation = false;

jest.mock("@/hooks/competitions/useCompetitionEntrySubmit", () => ({
  useCompetitionEntrySubmit: (competition: ApiCompetition | null) =>
    mockUseCompetitionEntrySubmit(competition),
}));

jest.mock("@tanstack/react-query", () => {
  const actual = jest.requireActual<typeof import("@tanstack/react-query")>(
    "@tanstack/react-query"
  );
  return {
    ...actual,
    useQueryClient: () => ({
      setQueryData: mockSetQueryData,
      invalidateQueries: mockInvalidateQueries,
    }),
    useMutation: (options: any) => {
      if (mockUseRealMutation) return actual.useMutation(options);
      return {
        mutateAsync: jest.fn(async (variables: any) => {
          try {
            const result = await options.mutationFn(variables);
            options.onSuccess?.(result, variables, undefined);
            return result;
          } catch (error) {
            options.onError?.(error, variables, undefined);
            throw error;
          }
        }),
      };
    },
  };
});
const mockChainEntrySubmit = jest.fn();
const mockInvalidateChainEntryQueries = jest.fn(() => Promise.resolve());
let mockChainEntriesActive = false;
jest.mock("@/components/chain-waves/useChainEntryWriters", () => ({
  useChainEntrySubmit: () =>
    mockChainEntriesActive ? mockChainEntrySubmit : null,
  invalidateChainEntryQueries: (...args: unknown[]) =>
    mockInvalidateChainEntryQueries(...(args as [])),
}));
const mockWhenIndexHasRead = jest.fn();
const mockHeldEntry = jest.fn((_waveId: unknown): unknown => null);
jest.mock("@/components/chain-waves/useHeldChainEntry", () => ({
  useHeldChainEntry: (waveId: unknown) => mockHeldEntry(waveId),
}));
jest.mock("@/components/chain-waves/useChainViewer", () => ({
  useChainViewer: () => "0xaaaa",
}));
let mockFollowed: unknown[] = [];
jest.mock("@/lib/chain-waves/inBlockWatch", () => ({
  followedInBlock: () => mockFollowed,
  resumeInBlock: jest.fn(),
}));
jest.mock("@/lib/chain-waves/optimistic", () => ({
  ...jest.requireActual("@/lib/chain-waves/optimistic"),
  whenIndexHasRead: (txId: unknown, onPhase: unknown) =>
    mockWhenIndexHasRead(txId, onPhase),
}));
jest.mock("@/hooks/useWave", () => ({ useWave: jest.fn() }));
jest.mock("@/lib/chain-identity/active", () => ({
  ...jest.requireActual("@/lib/chain-identity/active"),
  isChainIdentityActive: jest.fn(() => false),
}));
jest.mock("@/hooks/useWavesMovePhase", () => ({
  useWavesWritesPaused: jest.fn(() => false),
  useWaveMovedToChain: jest.fn(() => false),
  useChainPollsActive: jest.fn(() => false),
}));
jest.mock("@/services/api/common-api", () => ({
  commonApiPost: jest.fn(),
  getStructuredApiErrorCode: (error: unknown) => {
    const code = (
      error as {
        readonly response?: { readonly body?: { readonly code?: unknown } };
      }
    ).response?.body?.code;
    return typeof code === "string" ? code : undefined;
  },
  getStructuredApiErrorStatus: (error: unknown) =>
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    typeof error.status === "number"
      ? error.status
      : undefined,
}));
jest.mock("@/services/api/waves-v2-api", () => ({
  fetchWaveMetadata: jest.fn(),
}));
jest.mock("@/contexts/wave/MyStreamContext", () => ({
  useMyStreamActions: () => ({
    applyOptimisticDropUpdate: mockApplyOptimisticDropUpdate,
    processDropRemoved: mockProcessDropRemoved,
    processIncomingDrop: mockProcessIncomingDrop,
    refreshWaveMessages: mockRefreshWaveMessages,
  }),
}));
jest.mock("@/components/waves/CreateDropStormParts", () => () => (
  <div data-testid="storm" />
));
const PREFILL_URL =
  "https://opensea.io/item/ethereum/0x1234567890abcdef1234567890abcdef12345678/123";
/** What submitDrop answered the composer's optimistic drop, in order. */
const mockComposerAnswers: Array<boolean | Promise<boolean>> = [];

jest.mock("@/components/waves/CreateDropContent", () => (props: any) => (
  <div>
    <div data-testid="submission-experience">{props.submissionExperience}</div>
    <div data-testid="slow-mode-blocked">
      {String(props.isChatBlockedBySlowMode)}
    </div>
    <div data-testid="is-drop-mode">{String(props.isDropMode)}</div>
    <button
      onClick={() =>
        props.submitDrop({
          drop: {
            wave_id: props.wave.id,
            drop_type: props.isDropMode ? "PARTICIPATORY" : "CHAT",
            title: null,
            parts: [
              {
                content: props.isDropMode
                  ? "Participation drop"
                  : "Chat message",
                media: [],
                quoted_drop: null,
              },
            ],
            referenced_nfts: [],
            mentioned_users: [],
            mentioned_waves: [],
            metadata: [],
            signature: null,
            is_safe_signature: false,
            signer_address: "",
          },
          dropId: null,
        } as DropMutationBody)
      }
    >
      submit current mode
    </button>
    <button
      onClick={() =>
        props.submitDrop({
          drop: {
            wave_id: props.wave.id,
            drop_type: "CHAT",
            title: null,
            parts: [{ content: "Pick one", media: [], quoted_drop: null }],
            poll: { options: ["A", "B"] },
            referenced_nfts: [],
            mentioned_users: [],
            mentioned_waves: [],
            metadata: [],
            signature: null,
            is_safe_signature: false,
            signer_address: "",
          },
          dropId: null,
        } as unknown as DropMutationBody)
      }
    >
      submit chat poll
    </button>
    <button
      onClick={() =>
        mockComposerAnswers.push(
          props.submitDrop({
            drop: {
              wave_id: props.wave.id,
              drop_type: props.isDropMode ? "PARTICIPATORY" : "CHAT",
              parts: [
                {
                  content: "Moderation test message",
                  media: [],
                  quoted_drop: null,
                },
              ],
            },
            dropId: "temp-rejected-drop",
            keepsDraftWhenRefused: true,
          } as unknown as DropMutationBody)
        )
      }
    >
      submit optimistic drop
    </button>
    <button
      onClick={() =>
        props.onSwitchToDropModeWithUrl(
          "https://opensea.io/item/ethereum/0x1234567890abcdef1234567890abcdef12345678/123"
        )
      }
    >
      switch to drop
    </button>
    <button onClick={() => props.onDropModeChange(false)}>
      switch to chat
    </button>
  </div>
));
jest.mock("@/components/waves/CreateCurationDropContent", () => ({
  __esModule: true,
  default: (props: any) => (
    <div>
      <button
        onClick={() =>
          props.submitDrop({
            drop: { wave_id: props.wave.id, drop_type: "PARTICIPATORY" },
            dropId: null,
          } as DropMutationBody)
        }
      >
        submit curation
      </button>
      <button
        onClick={() =>
          props.submitDrop({
            drop: { wave_id: props.wave.id, drop_type: "PARTICIPATORY" },
            dropId: "optimistic-curation",
            onError: mockSenderOnError,
          })
        }
      >
        submit shown curation
      </button>
      <button
        onClick={() =>
          props.submitDrop({
            drop: {
              wave_id: props.wave.id,
              drop_type: "PARTICIPATORY",
              reply_to: { drop_id: "parent-1", drop_part_id: 1 },
            },
            dropId: "optimistic-reply",
            onError: mockSenderOnError,
          })
        }
      >
        submit shown curation reply
      </button>
      <div data-testid="initial-url">{props.initialUrl ?? ""}</div>
    </div>
  ),
}));
jest.mock("@/components/waves/quorum/QuorumProposalDropModal", () => ({
  __esModule: true,
  default: (props: any) =>
    props.isOpen ? (
      <div data-testid="quorum-modal">
        <button onClick={props.onClose}>close quorum</button>
        <button
          onClick={() =>
            props.submitDrop({
              drop: {
                wave_id: props.wave.id,
                drop_type: "PARTICIPATORY",
                title: null,
                parts: [
                  {
                    content: "Participation drop",
                    media: [],
                    quoted_drop: null,
                  },
                ],
                referenced_nfts: [],
                mentioned_users: [],
                mentioned_waves: [],
                metadata: [],
                signature: null,
                is_safe_signature: false,
                signer_address: "",
              },
              dropId: null,
            } as DropMutationBody)
          }
        >
          submit quorum
        </button>
      </div>
    ) : null,
}));

const useWaveMock = useWave as jest.MockedFunction<typeof useWave>;
const commonApiPostMock = commonApiPost as jest.Mock;
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
// How long to wait for a send that is retried after the 1 s retry delay.
const RETRY_WAIT_MS = 3_000;
const sentClientDropIds = (): Array<string | undefined> =>
  commonApiPostMock.mock.calls.map(
    ([{ body }]: [{ body: ApiCreateDropRequest }]) => body.client_drop_id
  );
const fetchWaveMetadataMock = jest.mocked(fetchWaveMetadata);

const wave = {
  id: "1",
  author: { handle: "creator" },
  wave: { authenticated_user_eligible_for_admin: false },
  chat: { authenticated_user_eligible: true },
  participation: { authenticated_user_eligible: true },
  metrics: {
    your_drops_count: 0,
    your_participation_drops_count: 0,
  },
} as any;

type PendingPost = {
  readonly body: { readonly wave_id: string; readonly drop_type?: string };
  readonly resolve: (drop: unknown) => void;
  readonly reject: (error: unknown) => void;
};

const mockPendingPosts = () => {
  const posts: PendingPost[] = [];
  commonApiPostMock.mockImplementation(
    ({ body }: { body: PendingPost["body"] }) =>
      new Promise((resolve, reject) => {
        posts.push({ body, resolve, reject });
      })
  );
  return posts;
};

describe("CreateDrop", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockComposerAnswers.length = 0;
    mockUseRealMutation = false;
    mockUseCompetitionEntrySubmit.mockImplementation(
      () => mockSubmitCompetitionEntry
    );
    mockApplyOptimisticDropUpdate.mockReturnValue(null);
    useWaveMock.mockReturnValue({
      isMemesWave: false,
      isCurationWave: false,
    } as any);
    commonApiPostMock.mockResolvedValue({ id: "server-drop", wave_id: "1" });
    mockSubmitCompetitionEntry.mockResolvedValue({
      id: "native-drop",
      wave_id: "1",
    });
    fetchWaveMetadataMock.mockResolvedValue([]);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("preserves reply targets for a dialog-handled Escape and cancels on an ordinary Escape", () => {
    const onCancelReplyQuote = jest.fn();
    render(
      <CreateDrop
        activeDrop={null}
        onCancelReplyQuote={onCancelReplyQuote}
        onDropAddedToQueue={jest.fn()}
        wave={wave}
        dropId={null}
        fixedDropMode={DropMode.CHAT}
        privileges={{ chatRestriction: null, submissionRestriction: null }}
      />
    );
    const onEscape = jest
      .mocked(useKeyPressEvent)
      .mock.calls.find(([key]) => key === "Escape")?.[1];
    // The hook invokes the callback later with the original, now-handled event.
    const handledEvent = new KeyboardEvent("keydown", {
      key: "Escape",
      cancelable: true,
    });
    handledEvent.preventDefault();
    act(() => onEscape?.(handledEvent));
    expect(onCancelReplyQuote).not.toHaveBeenCalled();
    act(() => onEscape?.(new KeyboardEvent("keydown", { key: "Escape" })));
    expect(onCancelReplyQuote).toHaveBeenCalledTimes(1);
  });

  it("localizes an ineligible drop attempt without switching out of chat", async () => {
    const setToast = jest.fn();
    const queue = jest.fn();
    render(
      <AuthContext.Provider value={createMockAuthContext({ setToast })}>
        <CreateDrop
          activeDrop={null}
          onCancelReplyQuote={jest.fn()}
          onDropAddedToQueue={queue}
          wave={{
            ...wave,
            participation: { authenticated_user_eligible: false },
          }}
          dropId={null}
          fixedDropMode={DropMode.BOTH}
          privileges={{ chatRestriction: null, submissionRestriction: null }}
        />
      </AuthContext.Provider>
    );
    try {
      act(() => setLanguagePreference("de-DE"));
      fireEvent.click(screen.getByRole("button", { name: "switch to drop" }));
      await waitFor(() =>
        expect(setToast).toHaveBeenCalledWith({
          type: "error",
          message:
            "Du bist nicht berechtigt, in dieser Wave einen Drop einzureichen",
        })
      );
      expect(screen.getByTestId("is-drop-mode")).toHaveTextContent("false");
      expect(queue).not.toHaveBeenCalled();
      expect(commonApiPostMock).not.toHaveBeenCalled();
    } finally {
      act(() => setLanguagePreference(null));
    }
  });

  it("processes queued drop and calls mutation", async () => {
    const onDropAdded = jest.fn();
    const waitAndInvalidateDrops = jest.fn();
    render(
      <AuthContext.Provider value={{ setToast: jest.fn() } as any}>
        <ReactQueryWrapperContext.Provider value={{ waitAndInvalidateDrops }}>
          <CreateDrop
            activeDrop={null}
            onCancelReplyQuote={() => {}}
            onDropAddedToQueue={onDropAdded}
            wave={wave}
            dropId={null}
            fixedDropMode={"BOTH" as any}
            privileges={{} as any}
          />
        </ReactQueryWrapperContext.Provider>
      </AuthContext.Provider>
    );

    await userEvent.click(screen.getByText("submit current mode"));

    await waitFor(() => expect(onDropAdded).toHaveBeenCalled());
    await waitFor(() => expect(waitAndInvalidateDrops).toHaveBeenCalled());
    await waitFor(() => expect(commonApiPostMock).toHaveBeenCalled());
  });

  it.each([DropMode.CHAT, DropMode.PARTICIPATION])(
    "routes %s submissions from a projected competition to the correct adapter",
    async (mode) => {
      const deviceSignature = {
        grant_id: "device-grant",
        seq: 7,
        claimed_time: 123456,
        signature: "device-signature",
      };
      const signDeviceWrite = jest
        .spyOn(deviceSigning, "sendDeviceSignedWrite")
        .mockImplementation((_write, send) => send(deviceSignature));
      const competition = Object.assign(new ApiCompetition(), {
        id: "selected",
        wave_id: wave.id,
      });
      render(
        <CreateDrop
          activeDrop={null}
          onCancelReplyQuote={jest.fn()}
          onDropAddedToQueue={jest.fn()}
          wave={{ ...wave, competition }}
          dropId={null}
          fixedDropMode={mode}
          privileges={{ chatRestriction: null, submissionRestriction: null }}
        />
      );

      await userEvent.click(screen.getByText("submit current mode"));
      await waitFor(() => expect(mockProcessIncomingDrop).toHaveBeenCalled());
      expect(mockUseCompetitionEntrySubmit).toHaveBeenCalledWith(competition);
      if (mode === DropMode.CHAT) {
        expect(commonApiPostMock).toHaveBeenCalledWith(
          expect.objectContaining({
            endpoint: "drops",
            errorMode: "structured",
            body: expect.objectContaining({
              wave_id: wave.id,
              drop_type: "CHAT",
              device_signature: deviceSignature,
            }),
          })
        );
        expect(signDeviceWrite).toHaveBeenCalledWith(
          expect.objectContaining({
            kind: DeviceEventKind.POST,
            wave: wave.id,
            refs: [],
            body: expect.objectContaining({
              drop_type: "CHAT",
              wave_id: wave.id,
            }),
          }),
          expect.any(Function)
        );
        expect(mockSubmitCompetitionEntry).not.toHaveBeenCalled();
      } else {
        expect(mockSubmitCompetitionEntry).toHaveBeenCalledWith(
          expect.objectContaining({
            wave_id: wave.id,
            drop_type: "PARTICIPATORY",
          })
        );
        expect(commonApiPostMock).not.toHaveBeenCalled();
        expect(signDeviceWrite).not.toHaveBeenCalled();
      }
    }
  );

  it.each([
    ["sibling", 7],
    ["selected", 8],
  ])(
    "keeps queued native submissions bound before selecting %s version %s with the real mutation observer",
    async (id, version) => {
      mockUseRealMutation = true;
      const original = Object.assign(new ApiCompetition(), {
        id: "selected",
        wave_id: wave.id,
        config_version: 7,
      });
      const selected = Object.assign(new ApiCompetition(), {
        ...original,
        id,
        config_version: version,
      });
      const firstDrop = Object.assign(new ApiDrop(), { id: "first-native" });
      let releaseFirst!: (drop: ApiDrop) => void;
      const firstPending = new Promise<ApiDrop>((resolve) => {
        releaseFirst = resolve;
      });
      const submitOriginal = jest
        .fn<Promise<ApiDrop>, [ApiCreateDropRequest]>()
        .mockResolvedValue(
          Object.assign(new ApiDrop(), { id: "queued-native" })
        )
        .mockImplementationOnce(() => firstPending);
      const submitSelected = jest
        .fn<Promise<ApiDrop>, [ApiCreateDropRequest]>()
        .mockResolvedValue(
          Object.assign(new ApiDrop(), { id: "selected-native" })
        );
      mockUseCompetitionEntrySubmit.mockImplementation((competition) =>
        competition?.id === original.id &&
        competition.config_version === original.config_version
          ? submitOriginal
          : submitSelected
      );
      const client = new QueryClient({
        defaultOptions: { mutations: { retry: false } },
      });
      const onQueued = jest.fn();
      const onDrained = jest.fn();
      const composer = (competition: ApiCompetition) => (
        <QueryClientProvider client={client}>
          <ReactQueryWrapperContext.Consumer>
            {(context) => (
              <ReactQueryWrapperContext.Provider
                value={{ ...context, waitAndInvalidateDrops: jest.fn() }}
              >
                <CreateDrop
                  activeDrop={null}
                  onCancelReplyQuote={jest.fn()}
                  onDropAddedToQueue={onQueued}
                  onAllDropsAdded={onDrained}
                  wave={{ ...wave, competition }}
                  dropId={null}
                  fixedDropMode={DropMode.PARTICIPATION}
                  privileges={{
                    chatRestriction: null,
                    submissionRestriction: null,
                  }}
                />
              </ReactQueryWrapperContext.Provider>
            )}
          </ReactQueryWrapperContext.Consumer>
        </QueryClientProvider>
      );
      const view = render(composer(original));
      try {
        await userEvent.click(screen.getByText("submit current mode"));
        await waitFor(() => expect(submitOriginal).toHaveBeenCalledTimes(1));
        await userEvent.click(screen.getByText("submit current mode"));
        expect(onQueued).toHaveBeenCalledTimes(2);
        expect(submitOriginal).toHaveBeenCalledTimes(1);
        expect(onDrained).not.toHaveBeenCalled();
        view.rerender(composer(selected));
        expect(mockUseCompetitionEntrySubmit).toHaveBeenLastCalledWith(
          selected
        );
        await act(async () => {
          releaseFirst(firstDrop);
          await firstPending;
        });
        await waitFor(() => expect(onDrained).toHaveBeenCalledTimes(1));
        expect(submitOriginal).toHaveBeenCalledTimes(2);
        expect(submitSelected).not.toHaveBeenCalled();
        expect(commonApiPostMock).not.toHaveBeenCalled();
        await userEvent.click(screen.getByText("submit current mode"));
        await waitFor(() => expect(onDrained).toHaveBeenCalledTimes(2));
        expect(submitOriginal).toHaveBeenCalledTimes(2);
        expect(submitSelected).toHaveBeenCalledTimes(1);
        expect(submitSelected).toHaveBeenCalledWith(
          expect.objectContaining({
            wave_id: wave.id,
            drop_type: "PARTICIPATORY",
          })
        );
        expect(commonApiPostMock).not.toHaveBeenCalled();
      } finally {
        releaseFirst(firstDrop);
        view.unmount();
        client.clear();
      }
    }
  );

  it("retries a failed send once with the same id, then reports it and keeps the error toast", async () => {
    const error = new TypeError("Failed to fetch");
    commonApiPostMock.mockRejectedValue(error);
    const setToast = jest.fn();
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    render(
      <AuthContext.Provider
        value={{ setToast } as React.ContextType<typeof AuthContext>}
      >
        <CreateDrop
          activeDrop={null}
          onCancelReplyQuote={() => {}}
          onDropAddedToQueue={jest.fn()}
          wave={wave}
          dropId={null}
          fixedDropMode={DropMode.CHAT}
          privileges={{ chatRestriction: null, submissionRestriction: null }}
        />
      </AuthContext.Provider>
    );
    await userEvent.click(screen.getByText("submit current mode"));
    await waitFor(
      () => expect(mockReportDropSubmissionFailure).toHaveBeenCalledTimes(1),
      { timeout: RETRY_WAIT_MS }
    );
    expect(mockReportDropSubmissionFailure).toHaveBeenCalledWith(error);
    expect(setToast).toHaveBeenCalledWith(
      expect.objectContaining({ type: "error" })
    );
    expect(commonApiPostMock).toHaveBeenCalledTimes(2);
    const [first, retry] = sentClientDropIds();
    expect(first).toMatch(UUID);
    expect(retry).toBe(first);
  });

  it("answers a timed-out send with the drop its retry returns, once", async () => {
    const setToast = jest.fn();
    const timeout = { status: 504, headers: new Headers() };
    commonApiPostMock
      .mockRejectedValueOnce(timeout)
      .mockImplementationOnce(({ body }: { body: ApiCreateDropRequest }) =>
        Promise.resolve({
          id: "server-drop",
          wave_id: "1",
          client_drop_id: body.client_drop_id,
        })
      );
    render(
      <AuthContext.Provider
        value={{ setToast } as unknown as React.ContextType<typeof AuthContext>}
      >
        <CreateDrop
          activeDrop={null}
          onCancelReplyQuote={() => {}}
          onDropAddedToQueue={jest.fn()}
          wave={wave}
          dropId={null}
          fixedDropMode={DropMode.CHAT}
          privileges={{ chatRestriction: null, submissionRestriction: null }}
        />
      </AuthContext.Provider>
    );

    await userEvent.click(screen.getByText("submit current mode"));

    await waitFor(() => expect(mockProcessIncomingDrop).toHaveBeenCalled(), {
      timeout: RETRY_WAIT_MS,
    });
    expect(commonApiPostMock).toHaveBeenCalledTimes(2);
    const [first, retry] = sentClientDropIds();
    expect(first).toMatch(UUID);
    expect(retry).toBe(first);
    expect(mockProcessIncomingDrop).toHaveBeenCalledTimes(1);
    expect(mockProcessIncomingDrop).toHaveBeenCalledWith(
      expect.objectContaining({ id: "server-drop", client_drop_id: first }),
      "DROP_INSERT",
      { pendingDropId: null }
    );
    expect(mockReportDropSubmissionFailure).not.toHaveBeenCalled();
    expect(setToast).not.toHaveBeenCalled();
  });

  it("hands a successful send to the stream without removing its pending row", async () => {
    render(
      <CreateDrop
        activeDrop={null}
        onCancelReplyQuote={jest.fn()}
        onDropAddedToQueue={jest.fn()}
        wave={wave}
        dropId={null}
        fixedDropMode={DropMode.CHAT}
        privileges={{ chatRestriction: null, submissionRestriction: null }}
      />
    );
    await userEvent.click(screen.getByText("submit optimistic drop"));
    await waitFor(() =>
      expect(mockProcessIncomingDrop).toHaveBeenCalledWith(
        expect.objectContaining({ id: "server-drop" }),
        "DROP_INSERT",
        { pendingDropId: "temp-rejected-drop" }
      )
    );
    expect(mockProcessDropRemoved).not.toHaveBeenCalled();
  });

  it("shows a drop the API saved but could not return, without retrying", async () => {
    const setToast = jest.fn();
    commonApiPostMock.mockRejectedValue({
      status: 409,
      response: { body: { code: "DROP_SAVED_REFRESH" } },
    });
    render(
      <AuthContext.Provider
        value={{ setToast } as unknown as React.ContextType<typeof AuthContext>}
      >
        <CreateDrop
          activeDrop={null}
          onCancelReplyQuote={() => {}}
          onDropAddedToQueue={jest.fn()}
          wave={wave}
          dropId={null}
          fixedDropMode={DropMode.CHAT}
          privileges={{ chatRestriction: null, submissionRestriction: null }}
        />
      </AuthContext.Provider>
    );

    await userEvent.click(screen.getByText("submit optimistic drop"));

    await waitFor(() =>
      expect(mockRefreshWaveMessages).toHaveBeenCalledWith("1")
    );
    expect(commonApiPostMock).toHaveBeenCalledTimes(1);
    expect(mockProcessDropRemoved).toHaveBeenCalledWith(
      "1",
      "temp-rejected-drop"
    );
    expect(setToast).toHaveBeenCalledTimes(1);
    expect(setToast).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "success",
        title: "Your drop was posted.",
      })
    );
    expect(mockReportDropSubmissionFailure).not.toHaveBeenCalled();
  });

  it.each([
    { code: "DROP_SAVED_REFRESH" },
    {
      code: "DROP_SAVED_REFRESH",
      drop_id: "50f55522-8702-4bda-b64a-0d4c05644129",
      wave_id: "1",
    },
  ])(
    "counts a saved drop as sent and still reports all drops added (%#)",
    async (body) => {
      const posts = mockPendingPosts();
      const onAllDropsAdded = jest.fn();
      const onSavedDropWithoutReadback = jest.fn();
      const onServerDropCreated = jest.fn();
      render(
        <AuthContext.Provider value={{ setToast: jest.fn() } as any}>
          <ReactQueryWrapperContext.Provider
            value={{ waitAndInvalidateDrops: jest.fn() } as any}
          >
            <CreateDrop
              activeDrop={null}
              onCancelReplyQuote={() => {}}
              onDropAddedToQueue={jest.fn()}
              onAllDropsAdded={onAllDropsAdded}
              onSavedDropWithoutReadback={onSavedDropWithoutReadback}
              onServerDropCreated={onServerDropCreated}
              wave={wave}
              dropId={null}
              fixedDropMode={DropMode.CHAT}
              privileges={{
                chatRestriction: null,
                submissionRestriction: null,
              }}
            />
          </ReactQueryWrapperContext.Provider>
        </AuthContext.Provider>
      );

      // Two drops queue up; the first is saved but not read back.
      await userEvent.click(screen.getByText("submit optimistic drop"));
      await userEvent.click(screen.getByText("submit current mode"));
      await waitFor(() => expect(posts).toHaveLength(1));
      const saved = { status: 409, response: { body } };
      posts[0]?.reject(saved);
      await waitFor(() => expect(posts).toHaveLength(2));
      expect(onAllDropsAdded).not.toHaveBeenCalled();
      posts[1]?.resolve({ id: "server-drop", wave_id: "1" });

      await waitFor(() => expect(onAllDropsAdded).toHaveBeenCalledTimes(1));
      expect(onSavedDropWithoutReadback).toHaveBeenCalledTimes(1);
      expect(onSavedDropWithoutReadback).toHaveBeenCalledWith(saved);
      expect(onServerDropCreated).toHaveBeenCalledTimes(1);
      expect(onServerDropCreated).toHaveBeenCalledWith({
        id: "server-drop",
        wave_id: "1",
      });
      expect(mockRefreshWaveMessages).toHaveBeenCalledWith("1");
      expect(mockReportDropSubmissionFailure).not.toHaveBeenCalled();
    }
  );

  it("does not retry a client_drop_id the API reports as reused", async () => {
    const setToast = jest.fn();
    const onDropQueueFailed = jest.fn();
    const reused = {
      status: 409,
      response: { body: { code: "CLIENT_DROP_ID_REUSED" } },
    };
    commonApiPostMock.mockRejectedValue(reused);
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    render(
      <AuthContext.Provider
        value={{ setToast } as unknown as React.ContextType<typeof AuthContext>}
      >
        <CreateDrop
          activeDrop={null}
          onCancelReplyQuote={() => {}}
          onDropAddedToQueue={jest.fn()}
          onDropQueueFailed={onDropQueueFailed}
          wave={wave}
          dropId={null}
          fixedDropMode={DropMode.CHAT}
          privileges={{ chatRestriction: null, submissionRestriction: null }}
        />
      </AuthContext.Provider>
    );

    await userEvent.click(screen.getByText("submit current mode"));

    await waitFor(() =>
      expect(mockReportDropSubmissionFailure).toHaveBeenCalledWith(reused)
    );
    await waitFor(() => expect(onDropQueueFailed).toHaveBeenCalledTimes(1));
    expect(commonApiPostMock).toHaveBeenCalledTimes(1);
    expect(mockRefreshWaveMessages).not.toHaveBeenCalled();
    expect(setToast).toHaveBeenCalledWith(
      expect.objectContaining({ type: "error" })
    );
  });

  it("keeps a moderation-rejected optimistic drop until the wave is left", async () => {
    const setToast = jest.fn();
    let locallyUpdatedDrop: Record<string, unknown> | undefined;
    mockApplyOptimisticDropUpdate.mockImplementation(({ update }) => {
      locallyUpdatedDrop = update({
        id: "temp-rejected-drop",
        type: DropSize.FULL,
      });
      return { rollback: jest.fn() };
    });
    commonApiPostMock.mockRejectedValue({
      status: 422,
      response: {
        body: {
          code: "CONTENT_MODERATION_REJECTED",
          message: "Blocked by safety check",
        },
      },
    });
    const consoleErrorSpy = jest
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    const { unmount } = render(
      <AuthContext.Provider value={{ setToast } as any}>
        <ReactQueryWrapperContext.Provider
          value={{ waitAndInvalidateDrops: jest.fn() } as any}
        >
          <CreateDrop
            activeDrop={null}
            onCancelReplyQuote={() => {}}
            onDropAddedToQueue={jest.fn()}
            wave={wave}
            dropId={null}
            fixedDropMode={"CHAT" as any}
            privileges={{ chatRestriction: null } as any}
          />
        </ReactQueryWrapperContext.Provider>
      </AuthContext.Provider>
    );

    await userEvent.click(screen.getByText("submit optimistic drop"));

    await waitFor(() => {
      expect(mockApplyOptimisticDropUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          waveId: "1",
          dropId: "temp-rejected-drop",
        })
      );
    });
    expect(locallyUpdatedDrop).toEqual(
      expect.objectContaining({
        clientDeliveryState: DropClientDeliveryState.MODERATION_REJECTED,
      })
    );
    expect(mockProcessDropRemoved).not.toHaveBeenCalled();
    expect(setToast).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "error",
        title: "Couldn't submit this drop.",
      })
    );

    unmount();

    expect(mockProcessDropRemoved).toHaveBeenCalledWith(
      "1",
      "temp-rejected-drop"
    );
    consoleErrorSpy.mockRestore();
  });

  it("accepts the next post after a moderation rejection", async () => {
    const setToast = jest.fn();
    commonApiPostMock
      .mockRejectedValueOnce({
        status: 422,
        response: {
          body: {
            code: "CONTENT_MODERATION_REJECTED",
            message: "Blocked by safety check",
          },
        },
      })
      .mockResolvedValueOnce({ id: "server-drop", wave_id: "1" });
    const consoleErrorSpy = jest
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    render(
      <AuthContext.Provider value={{ setToast } as any}>
        <ReactQueryWrapperContext.Provider
          value={{ waitAndInvalidateDrops: jest.fn() } as any}
        >
          <CreateDrop
            activeDrop={null}
            onCancelReplyQuote={() => {}}
            onDropAddedToQueue={jest.fn()}
            wave={{
              ...wave,
              metrics: { ...wave.metrics, your_drops_count: 1 },
            }}
            dropId={null}
            fixedDropMode={"CHAT" as any}
            privileges={{ chatRestriction: null } as any}
          />
        </ReactQueryWrapperContext.Provider>
      </AuthContext.Provider>
    );

    await userEvent.click(screen.getByText("submit optimistic drop"));
    await waitFor(() => expect(commonApiPostMock).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(setToast).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "error",
          title: "Couldn't submit this drop.",
        })
      )
    );

    await userEvent.click(screen.getByText("submit optimistic drop"));
    await waitFor(() => expect(commonApiPostMock).toHaveBeenCalledTimes(2));
    expect(commonApiPostMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        endpoint: "drops",
      })
    );
    consoleErrorSpy.mockRestore();
  });

  it("updates posting access immediately after a suspended-profile rejection", async () => {
    const setToast = jest.fn();
    commonApiPostMock.mockRejectedValue({
      status: 403,
      response: {
        body: {
          code: "PROFILE_SUSPENDED",
          message: "This profile is currently suspended from posting.",
        },
      },
    });
    const consoleErrorSpy = jest
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    render(
      <AuthContext.Provider
        value={
          {
            connectedProfile: { id: "profile-1", handle: "viewer" },
            setToast,
          } as any
        }
      >
        <ReactQueryWrapperContext.Provider
          value={{ waitAndInvalidateDrops: jest.fn() } as any}
        >
          <CreateDrop
            activeDrop={null}
            onCancelReplyQuote={() => {}}
            onDropAddedToQueue={jest.fn()}
            wave={{
              ...wave,
              metrics: { ...wave.metrics, your_drops_count: 1 },
            }}
            dropId={null}
            fixedDropMode={"CHAT" as any}
            privileges={{ chatRestriction: null } as any}
          />
        </ReactQueryWrapperContext.Provider>
      </AuthContext.Provider>
    );

    await userEvent.click(screen.getByText("submit current mode"));

    await waitFor(() =>
      expect(mockSetQueryData).toHaveBeenCalledWith(
        [
          QueryKey.CONTENT_MODERATION_REPORTS,
          "public-profile-status",
          "profile-1",
        ],
        { profile_id: "profile-1", status: "SUSPENDED" }
      )
    );
    expect(setToast).toHaveBeenCalledWith(
      expect.objectContaining({
        description: "Profile suspended",
        type: "error",
      })
    );
    consoleErrorSpy.mockRestore();
  });

  it("gates a first chat message on guidelines until the user agrees", async () => {
    fetchWaveMetadataMock.mockResolvedValue([
      {
        id: 1,
        data_key: "wave_display.rules.custom",
        data_value: "Be thoughtful and stay on topic.",
      },
    ]);
    // Sent-message memory lasts for the page session, so this test uses a
    // wave no earlier test posted in.
    const guidelinesWave = {
      ...wave,
      id: "guidelines-first-message",
      metrics: {
        your_drops_count: 0,
        your_participation_drops_count: 0,
      },
    } as any;

    render(
      <AuthContext.Provider
        value={
          {
            connectedProfile: { id: "profile-1" },
            setToast: jest.fn(),
          } as any
        }
      >
        <ReactQueryWrapperContext.Provider
          value={{ waitAndInvalidateDrops: jest.fn() } as any}
        >
          <CreateDrop
            activeDrop={null}
            onCancelReplyQuote={() => {}}
            onDropAddedToQueue={jest.fn()}
            wave={guidelinesWave}
            dropId={null}
            fixedDropMode={"CHAT" as any}
            privileges={{ chatRestriction: null } as any}
          />
        </ReactQueryWrapperContext.Provider>
      </AuthContext.Provider>
    );

    fireEvent.click(screen.getByText("submit current mode"));
    fireEvent.click(screen.getByText("submit current mode"));
    expect(
      await screen.findByRole("dialog", { name: "Wave guidelines" })
    ).toBeVisible();
    expect(commonApiPostMock).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Decline" }));
    expect(commonApiPostMock).not.toHaveBeenCalled();

    await userEvent.click(screen.getByText("submit current mode"));
    expect(
      await screen.findByRole("dialog", { name: "Wave guidelines" })
    ).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Agree" }));

    await waitFor(() => expect(commonApiPostMock).toHaveBeenCalledTimes(1));
    expect(
      screen.queryByRole("dialog", { name: "Wave guidelines" })
    ).not.toBeInTheDocument();

    await userEvent.click(screen.getByText("submit current mode"));
    await waitFor(() => expect(commonApiPostMock).toHaveBeenCalledTimes(2));
    expect(fetchWaveMetadataMock).toHaveBeenCalledTimes(2);
  });

  it("does not ask again after a first message when the composer remounts", async () => {
    fetchWaveMetadataMock.mockResolvedValue([
      {
        id: 1,
        data_key: "wave_display.rules.custom",
        data_value: "Be thoughtful and stay on topic.",
      },
    ]);
    // The cached wave keeps reporting no messages from the viewer until it is
    // refetched, so a remounted composer receives the same metrics.
    const staleWave = {
      ...wave,
      id: "guidelines-remount",
      metrics: {
        your_drops_count: 0,
        your_participation_drops_count: 0,
      },
    } as any;
    const renderComposer = () => (
      <AuthContext.Provider
        value={
          {
            connectedProfile: { id: "profile-remount" },
            setToast: jest.fn(),
          } as any
        }
      >
        <ReactQueryWrapperContext.Provider
          value={{ waitAndInvalidateDrops: jest.fn() } as any}
        >
          <CreateDrop
            activeDrop={null}
            onCancelReplyQuote={() => {}}
            onDropAddedToQueue={jest.fn()}
            wave={staleWave}
            dropId={null}
            fixedDropMode={"CHAT" as any}
            privileges={{ chatRestriction: null } as any}
          />
        </ReactQueryWrapperContext.Provider>
      </AuthContext.Provider>
    );

    const firstComposer = render(renderComposer());
    await userEvent.click(screen.getByText("submit current mode"));
    expect(
      await screen.findByRole("dialog", { name: "Wave guidelines" })
    ).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Agree" }));
    await waitFor(() => expect(commonApiPostMock).toHaveBeenCalledTimes(1));
    firstComposer.unmount();

    render(renderComposer());
    await userEvent.click(screen.getByText("submit current mode"));
    await waitFor(() => expect(commonApiPostMock).toHaveBeenCalledTimes(2));
    expect(
      screen.queryByRole("dialog", { name: "Wave guidelines" })
    ).not.toBeInTheDocument();
    expect(fetchWaveMetadataMock).toHaveBeenCalledTimes(1);
  });

  it("keeps a first message when current guidelines cannot be loaded", async () => {
    const setToast = jest.fn();
    fetchWaveMetadataMock.mockRejectedValue(new Error("network unavailable"));
    const loadErrorWave = { ...wave, id: "guidelines-load-error" } as any;

    render(
      <AuthContext.Provider
        value={
          {
            connectedProfile: { id: "profile-1" },
            setToast,
          } as any
        }
      >
        <ReactQueryWrapperContext.Provider
          value={{ waitAndInvalidateDrops: jest.fn() } as any}
        >
          <CreateDrop
            activeDrop={null}
            onCancelReplyQuote={() => {}}
            onDropAddedToQueue={jest.fn()}
            wave={loadErrorWave}
            dropId={null}
            fixedDropMode={"CHAT" as any}
            privileges={{ chatRestriction: null } as any}
          />
        </ReactQueryWrapperContext.Provider>
      </AuthContext.Provider>
    );

    await userEvent.click(screen.getByText("submit current mode"));

    await waitFor(() =>
      expect(setToast).toHaveBeenCalledWith({
        type: "error",
        title: "Couldn't load the wave guidelines.",
        description: "Please try again before sending your message.",
      })
    );
    expect(commonApiPostMock).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("asks again when slow mode rejects the enqueue after agreement", async () => {
    const dateNowSpy = jest.spyOn(Date, "now").mockReturnValue(10_000);
    const slowWave = {
      ...wave,
      chat: {
        ...wave.chat,
        slow_mode_cooldown_ms: 30_000,
      },
    };
    const renderComposer = (profileId: string, handle: string) => (
      <AuthContext.Provider
        value={
          {
            connectedProfile: { id: profileId, handle },
            setToast: jest.fn(),
          } as any
        }
      >
        <ReactQueryWrapperContext.Provider
          value={{ waitAndInvalidateDrops: jest.fn() } as any}
        >
          <CreateDrop
            activeDrop={null}
            onCancelReplyQuote={() => {}}
            onDropAddedToQueue={jest.fn()}
            wave={slowWave}
            dropId={null}
            fixedDropMode={"CHAT" as any}
            privileges={{ chatRestriction: null } as any}
          />
        </ReactQueryWrapperContext.Provider>
      </AuthContext.Provider>
    );

    const { rerender } = render(renderComposer("profile-a", "viewer-a"));
    await userEvent.click(screen.getByText("submit current mode"));
    await waitFor(() => expect(mockSetQueryData).toHaveBeenCalledTimes(1));

    fetchWaveMetadataMock.mockResolvedValue([
      {
        id: 1,
        data_key: "wave_display.rules.custom",
        data_value: "Be thoughtful and stay on topic.",
      },
    ]);
    rerender(renderComposer("profile-b", "viewer-b"));

    await userEvent.click(screen.getByText("submit current mode"));
    expect(
      await screen.findByRole("dialog", { name: "Wave guidelines" })
    ).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Agree" }));

    expect(commonApiPostMock).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByText("submit current mode"));
    expect(
      await screen.findByRole("dialog", { name: "Wave guidelines" })
    ).toBeVisible();
    expect(fetchWaveMetadataMock).toHaveBeenCalledTimes(3);
    dateNowSpy.mockRestore();
  });

  it("waits for onServerDropCreated before reporting all drops added", async () => {
    const waitAndInvalidateDrops = jest.fn();
    const onAllDropsAdded = jest.fn();
    let resolveServerDropCreated: (() => void) | null = null;
    const onServerDropCreated = jest.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveServerDropCreated = resolve;
        })
    );

    render(
      <AuthContext.Provider value={{ setToast: jest.fn() } as any}>
        <ReactQueryWrapperContext.Provider value={{ waitAndInvalidateDrops }}>
          <CreateDrop
            activeDrop={null}
            onCancelReplyQuote={() => {}}
            onDropAddedToQueue={jest.fn()}
            onAllDropsAdded={onAllDropsAdded}
            onServerDropCreated={onServerDropCreated}
            wave={wave}
            dropId={null}
            fixedDropMode={"BOTH" as any}
            privileges={{} as any}
          />
        </ReactQueryWrapperContext.Provider>
      </AuthContext.Provider>
    );

    await userEvent.click(screen.getByText("submit current mode"));

    await waitFor(() =>
      expect(onServerDropCreated).toHaveBeenCalledWith({
        id: "server-drop",
        wave_id: "1",
      })
    );
    expect(onAllDropsAdded).not.toHaveBeenCalled();

    await act(async () => {
      resolveServerDropCreated?.();
    });

    await waitFor(() => expect(onAllDropsAdded).toHaveBeenCalledTimes(1));
  });

  it("does not blur when a chat drop is queued", async () => {
    const blurSpy = jest.spyOn(HTMLElement.prototype, "blur");
    try {
      render(
        <AuthContext.Provider value={{ setToast: jest.fn() } as any}>
          <ReactQueryWrapperContext.Provider
            value={{ waitAndInvalidateDrops: jest.fn() } as any}
          >
            <CreateDrop
              activeDrop={null}
              onCancelReplyQuote={() => {}}
              onDropAddedToQueue={jest.fn()}
              wave={wave}
              dropId={null}
              fixedDropMode={"CHAT" as any}
              privileges={{ chatRestriction: null } as any}
            />
          </ReactQueryWrapperContext.Provider>
        </AuthContext.Provider>
      );

      fireEvent.click(screen.getByText("submit current mode"));

      await waitFor(() => expect(commonApiPostMock).toHaveBeenCalled());
      expect(blurSpy).not.toHaveBeenCalled();
    } finally {
      blurSpy.mockRestore();
    }
  });

  it("keeps blur behavior when a participatory drop is queued", async () => {
    const blurSpy = jest.spyOn(HTMLElement.prototype, "blur");
    try {
      render(
        <AuthContext.Provider value={{ setToast: jest.fn() } as any}>
          <ReactQueryWrapperContext.Provider
            value={{ waitAndInvalidateDrops: jest.fn() } as any}
          >
            <CreateDrop
              activeDrop={null}
              onCancelReplyQuote={() => {}}
              onDropAddedToQueue={jest.fn()}
              wave={wave}
              dropId={null}
              fixedDropMode={"PARTICIPATION" as any}
              privileges={{ chatRestriction: null } as any}
            />
          </ReactQueryWrapperContext.Provider>
        </AuthContext.Provider>
      );

      fireEvent.click(screen.getByText("submit current mode"));

      await waitFor(() => expect(commonApiPostMock).toHaveBeenCalled());
      expect(blurSpy).toHaveBeenCalled();
    } finally {
      blurSpy.mockRestore();
    }
  });

  it("refuses an entry while entries move to the 6529 Network", async () => {
    const wavesMove = jest.requireMock("@/hooks/useWavesMovePhase");
    wavesMove.useWavesWritesPaused.mockReturnValue(true);
    const setToast = jest.fn();
    try {
      render(
        <AuthContext.Provider value={{ setToast } as any}>
          <ReactQueryWrapperContext.Provider
            value={{ waitAndInvalidateDrops: jest.fn() } as any}
          >
            <CreateDrop
              activeDrop={null}
              onCancelReplyQuote={() => {}}
              onDropAddedToQueue={jest.fn()}
              wave={wave}
              dropId={null}
              fixedDropMode={"PARTICIPATION" as any}
              privileges={{ chatRestriction: null } as any}
            />
          </ReactQueryWrapperContext.Provider>
        </AuthContext.Provider>
      );

      fireEvent.click(screen.getByText("submit current mode"));

      await waitFor(() =>
        expect(setToast).toHaveBeenCalledWith({
          message: "Paused for the move to the 6529 Network.",
          type: "error",
        })
      );
      expect(commonApiPostMock).not.toHaveBeenCalled();
    } finally {
      wavesMove.useWavesWritesPaused.mockReturnValue(false);
    }
  });

  it("refuses a chat post with a poll while polls move to the 6529 Network", async () => {
    const wavesMove = jest.requireMock("@/hooks/useWavesMovePhase");
    wavesMove.useWavesWritesPaused.mockReturnValue(true);
    const setToast = jest.fn();
    try {
      render(
        <AuthContext.Provider value={{ setToast } as any}>
          <ReactQueryWrapperContext.Provider
            value={{ waitAndInvalidateDrops: jest.fn() } as any}
          >
            <CreateDrop
              activeDrop={null}
              onCancelReplyQuote={() => {}}
              onDropAddedToQueue={jest.fn()}
              wave={wave}
              dropId={null}
              fixedDropMode={"CHAT" as any}
              privileges={{ chatRestriction: null } as any}
            />
          </ReactQueryWrapperContext.Provider>
        </AuthContext.Provider>
      );

      fireEvent.click(screen.getByText("submit chat poll"));

      await waitFor(() =>
        expect(setToast).toHaveBeenCalledWith({
          message: "Paused for the move to the 6529 Network.",
          type: "error",
        })
      );
      expect(commonApiPostMock).not.toHaveBeenCalled();
    } finally {
      wavesMove.useWavesWritesPaused.mockReturnValue(false);
    }
  });

  it("keeps chat posts going while entries move to the 6529 Network", async () => {
    const wavesMove = jest.requireMock("@/hooks/useWavesMovePhase");
    wavesMove.useWavesWritesPaused.mockReturnValue(true);
    try {
      render(
        <AuthContext.Provider value={{ setToast: jest.fn() } as any}>
          <ReactQueryWrapperContext.Provider
            value={{ waitAndInvalidateDrops: jest.fn() } as any}
          >
            <CreateDrop
              activeDrop={null}
              onCancelReplyQuote={() => {}}
              onDropAddedToQueue={jest.fn()}
              wave={wave}
              dropId={null}
              fixedDropMode={"CHAT" as any}
              privileges={{ chatRestriction: null } as any}
            />
          </ReactQueryWrapperContext.Provider>
        </AuthContext.Provider>
      );

      fireEvent.click(screen.getByText("submit current mode"));

      await waitFor(() => expect(commonApiPostMock).toHaveBeenCalled());
      expect(commonApiPostMock.mock.calls[0][0].body.drop_type).toBe("CHAT");
    } finally {
      wavesMove.useWavesWritesPaused.mockReturnValue(false);
    }
  });

  it("takes back an entry a sender already showed when the move refuses it", async () => {
    jest.useFakeTimers();
    const wavesMove = jest.requireMock("@/hooks/useWavesMovePhase");
    wavesMove.useWavesWritesPaused.mockReturnValue(true);
    const setToast = jest.fn();
    useWaveMock.mockReturnValue({
      isMemesWave: false,
      isCurationWave: true,
    } as any);
    try {
      render(
        <AuthContext.Provider value={{ setToast } as any}>
          <ReactQueryWrapperContext.Provider
            value={{ waitAndInvalidateDrops: jest.fn() } as any}
          >
            <CreateDrop
              activeDrop={null}
              onCancelReplyQuote={() => {}}
              onDropAddedToQueue={jest.fn()}
              wave={wave}
              dropId={null}
              fixedDropMode={"PARTICIPATION" as any}
              privileges={{ chatRestriction: null } as any}
            />
          </ReactQueryWrapperContext.Provider>
        </AuthContext.Provider>
      );
      fireEvent.click(screen.getByText("submit shown curation"));
      act(() => {
        jest.runOnlyPendingTimers();
      });
      expect(mockProcessDropRemoved).toHaveBeenCalledWith(
        wave.id,
        "optimistic-curation"
      );
      expect(mockSenderOnError).toHaveBeenCalledTimes(1);
      expect(mockRemoveTemporaryThreadReply).not.toHaveBeenCalled();

      fireEvent.click(screen.getByText("submit shown curation reply"));
      act(() => {
        jest.runOnlyPendingTimers();
      });
      expect(mockRemoveTemporaryThreadReply).toHaveBeenCalledWith(
        expect.anything(),
        wave.id,
        "optimistic-reply"
      );
      expect(mockProcessDropRemoved).toHaveBeenCalledWith(
        wave.id,
        "optimistic-reply"
      );
      expect(setToast).toHaveBeenCalledWith({
        message: "Paused for the move to the 6529 Network.",
        type: "error",
      });
      expect(commonApiPostMock).not.toHaveBeenCalled();
    } finally {
      wavesMove.useWavesWritesPaused.mockReturnValue(false);
      jest.useRealTimers();
    }
  });

  it("opens a submitter's composer outside drop mode at the freeze, so no entry or proposal opens", async () => {
    const wavesMove = jest.requireMock("@/hooks/useWavesMovePhase");
    const setToast = jest.fn();
    const submitterWave = {
      ...wave,
      chat: { authenticated_user_eligible: false },
    };
    const tree = () => (
      <AuthContext.Provider value={{ setToast } as any}>
        <ReactQueryWrapperContext.Provider
          value={{ waitAndInvalidateDrops: jest.fn() } as any}
        >
          <CreateDrop
            activeDrop={null}
            onCancelReplyQuote={() => {}}
            onDropAddedToQueue={jest.fn()}
            wave={submitterWave}
            dropId={null}
            fixedDropMode={"BOTH" as any}
            privileges={{ chatRestriction: null } as any}
          />
        </ReactQueryWrapperContext.Provider>
      </AuthContext.Provider>
    );
    try {
      const { rerender } = render(tree());
      expect(screen.getByTestId("is-drop-mode")).toHaveTextContent("true");

      wavesMove.useWavesWritesPaused.mockReturnValue(true);
      rerender(tree());
      expect(screen.getByTestId("is-drop-mode")).toHaveTextContent("false");
    } finally {
      wavesMove.useWavesWritesPaused.mockReturnValue(false);
    }
  });

  describe("on the 6529 Network", () => {
    /** The toast as 6529.io shows it, through its own toast helpers. */
    const shownToast = (toast: AppToastInput) =>
      render(<AppToastContent toast={toast} />).container;
    const SANITIZED = /Network error|Wallet error|Please try again/;

    const renderComposer = (
      fixedDropMode: DropMode,
      setToast: jest.Mock = jest.fn(),
      onAllDropsAdded: jest.Mock = jest.fn()
    ) =>
      render(
        <AuthContext.Provider value={{ setToast } as any}>
          <ReactQueryWrapperContext.Provider
            value={{ waitAndInvalidateDrops: jest.fn() } as any}
          >
            <CreateDrop
              activeDrop={null}
              onCancelReplyQuote={() => {}}
              onDropAddedToQueue={jest.fn()}
              onAllDropsAdded={onAllDropsAdded}
              wave={{
                ...wave,
                participation: { ...wave.participation, terms: "Terms" },
              }}
              dropId={null}
              fixedDropMode={fixedDropMode}
              privileges={{ chatRestriction: null } as any}
            />
          </ReactQueryWrapperContext.Provider>
        </AuthContext.Provider>
      );

    beforeEach(() => {
      mockChainEntriesActive = true;
      mockChainEntrySubmit.mockResolvedValue({ entryId: "0xentry" });
      mockWhenIndexHasRead.mockReset().mockResolvedValue(null);
      mockHeldEntry.mockReset().mockReturnValue(null);
    });

    afterEach(() => {
      mockChainEntriesActive = false;
    });

    it("sends an entry there instead of to 6529.io, then drops the optimistic row", async () => {
      const setToast = jest.fn();
      const onAllDropsAdded = jest.fn();
      renderComposer(DropMode.PARTICIPATION, setToast, onAllDropsAdded);

      fireEvent.click(screen.getByText("submit optimistic drop"));

      await waitFor(() =>
        expect(setToast).toHaveBeenCalledWith({
          type: "success",
          title: "Done",
          description: "In a block. The network can still replace it.",
        })
      );
      expect(mockChainEntrySubmit).toHaveBeenCalledWith({
        request: expect.objectContaining({
          wave_id: "1",
          drop_type: "PARTICIPATORY",
        }),
        terms: "Terms",
        onStage: expect.any(Function),
      });
      expect(commonApiPostMock).not.toHaveBeenCalled();
      expect(mockSubmitCompetitionEntry).not.toHaveBeenCalled();
      expect(onAllDropsAdded).toHaveBeenCalled();
      await waitFor(() =>
        expect(mockProcessDropRemoved).toHaveBeenCalledWith(
          "1",
          "temp-rejected-drop"
        )
      );
      expect(mockInvalidateChainEntryQueries).toHaveBeenCalledWith(
        expect.anything(),
        "1"
      );
    });

    it("says why the 6529 Network didn't take an entry", async () => {
      const setToast = jest.fn();
      mockChainEntrySubmit.mockRejectedValue(
        new ChainOperationError(
          "rejected",
          "This decision isn't on the 6529 Network."
        )
      );
      renderComposer(DropMode.PARTICIPATION, setToast);

      fireEvent.click(screen.getByText("submit optimistic drop"));

      await waitFor(() =>
        expect(setToast).toHaveBeenCalledWith(
          expect.objectContaining({
            type: "error",
            title: "Couldn't send this entry to the 6529 Network.",
            description:
              "This decision isn't on the 6529 Network. Nothing was sent. Your entry is still here.",
          })
        )
      );
      const toast = shownToast(setToast.mock.calls[0][0]);
      expect(toast).toHaveTextContent(
        "This decision isn't on the 6529 Network."
      );
      expect(toast).not.toHaveTextContent(SANITIZED);
      await waitFor(() =>
        expect(mockProcessDropRemoved).toHaveBeenCalledWith(
          "1",
          "temp-rejected-drop"
        )
      );
      expect(commonApiPostMock).not.toHaveBeenCalled();
    });

    it("keeps chat on 6529.io", async () => {
      renderComposer(DropMode.CHAT);

      fireEvent.click(screen.getByText("submit current mode"));

      await waitFor(() => expect(commonApiPostMock).toHaveBeenCalled());
      expect(mockChainEntrySubmit).not.toHaveBeenCalled();
    });

    it("replaces the draft on inclusion and holds only the next signature until listing", async () => {
      const setToast = jest.fn();
      const TX = `0x${"7e".repeat(32)}`;
      let listed!: (phase: string | null) => void;
      mockWhenIndexHasRead.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            listed = resolve;
          })
      );
      mockChainEntrySubmit.mockResolvedValue({ entryId: "0xentry", txId: TX });
      const removed = () => mockProcessDropRemoved.mock.calls.length;
      const start = removed();
      renderComposer(DropMode.PARTICIPATION, setToast);

      fireEvent.click(screen.getByText("submit optimistic drop"));
      await waitFor(() =>
        expect(screen.getByRole("status")).toHaveTextContent(
          "Done. Final in a few minutes."
        )
      );
      expect(mockWhenIndexHasRead).toHaveBeenCalledWith(
        TX,
        expect.any(Function)
      );
      // Only the verified projection can supply an in-block submission.
      await waitFor(() => expect(removed()).toBe(start + 1));
      await waitFor(() =>
        expect(mockInvalidateQueries).toHaveBeenCalledWith({
          queryKey: [
            expect.anything(),
            { waveId: "1", context: "network-pending-entries" },
          ],
        })
      );
      // The line follows the entry back to waiting for a block, and on.
      const onPhase = mockWhenIndexHasRead.mock.calls[0][1] as (
        phase: string
      ) => void;
      act(() => onPhase("waiting"));
      expect(screen.getByRole("status")).toHaveTextContent(
        "Waiting for a block."
      );
      act(() => onPhase("in_block"));
      expect(screen.getByRole("status")).toHaveTextContent(
        "Done. Final in a few minutes."
      );
      // A second entry waits for the first.
      fireEvent.click(screen.getByText("submit optimistic drop"));
      await waitFor(() =>
        expect(setToast).toHaveBeenCalledWith({
          message:
            "Your last entry isn't final yet. Wait for it before you send another.",
          type: "error",
        })
      );
      expect(mockChainEntrySubmit).toHaveBeenCalledTimes(1);
      // Only the refused one's own row goes.
      await waitFor(() => expect(removed()).toBe(start + 2));

      await act(async () => listed("final"));
      await waitFor(() => expect(removed()).toBe(start + 2));
      expect(mockProcessDropRemoved).toHaveBeenLastCalledWith(
        "1",
        "temp-rejected-drop"
      );
      expect(screen.queryByRole("status")).not.toBeInTheDocument();
      expect(mockInvalidateChainEntryQueries).toHaveBeenCalledWith(
        expect.anything(),
        "1"
      );
    });

    it("stops saying done and holding when a block not final refuses the entry", async () => {
      const setToast = jest.fn();
      const TX = `0x${"7e".repeat(32)}`;
      mockWhenIndexHasRead.mockImplementationOnce(() => new Promise(() => {}));
      mockChainEntrySubmit.mockResolvedValue({ entryId: "0xentry", txId: TX });
      renderComposer(DropMode.PARTICIPATION, setToast);

      fireEvent.click(screen.getByText("submit optimistic drop"));
      await waitFor(() =>
        expect(screen.getByRole("status")).toHaveTextContent(
          "Done. Final in a few minutes."
        )
      );
      const onPhase = mockWhenIndexHasRead.mock.calls[0][1] as (
        phase: string,
        refused: boolean
      ) => void;
      act(() => onPhase("in_block", true));
      expect(
        screen.queryByText("Done. Final in a few minutes.")
      ).not.toBeInTheDocument();
      // Not held: another entry can go.
      fireEvent.click(screen.getByText("submit optimistic drop"));
      await waitFor(() =>
        expect(mockChainEntrySubmit).toHaveBeenCalledTimes(2)
      );
      expect(setToast).not.toHaveBeenCalledWith(
        expect.objectContaining({
          message:
            "Your last entry isn't final yet. Wait for it before you send another.",
        })
      );
      // The first entry's later moves no longer touch the composer.
      act(() => onPhase("waiting", false));
      expect(
        screen.queryByText("Waiting for a block.")
      ).not.toBeInTheDocument();
    });

    it("checks the hold again once the follower loads, before anything is sent", async () => {
      const setToast = jest.fn();
      // The composer hasn't heard of the held entry yet; the follower has.
      mockFollowed = [
        {
          txId: `0x${"7e".repeat(32)}`,
          primaryType: "SubmissionCreate",
          expiresAt: 0,
          height: 100,
          block: null,
          phase: "in_block",
          resultName: null,
          scope: "1",
          amount: null,
          wallet: "0xaaaa",
          seenAt: 0,
          misses: 0,
          lapses: 0,
        },
      ];
      try {
        renderComposer(DropMode.PARTICIPATION, setToast);
        fireEvent.click(screen.getByText("submit optimistic drop"));
        await waitFor(() =>
          expect(setToast).toHaveBeenCalledWith({
            message:
              "Your last entry isn't final yet. Wait for it before you send another.",
            type: "error",
          })
        );
        expect(mockChainEntrySubmit).not.toHaveBeenCalled();
      } finally {
        mockFollowed = [];
      }
    });

    it("holds a new entry while one sent elsewhere in this browser isn't final", async () => {
      const setToast = jest.fn();
      mockHeldEntry.mockImplementation((waveId) =>
        waveId === "1" ? { phase: "waiting" } : null
      );
      renderComposer(DropMode.PARTICIPATION, setToast);
      expect(screen.getByRole("status")).toHaveTextContent(
        "Waiting for a block."
      );
      fireEvent.click(screen.getByText("submit optimistic drop"));
      await waitFor(() =>
        expect(setToast).toHaveBeenCalledWith({
          message:
            "Your last entry isn't final yet. Wait for it before you send another.",
          type: "error",
        })
      );
      expect(mockChainEntrySubmit).not.toHaveBeenCalled();
    });

    it("sends one entry at a time and says where it stands", async () => {
      const setToast = jest.fn();
      let finish!: () => void;
      mockChainEntrySubmit.mockImplementation(
        () =>
          new Promise((resolve) => {
            finish = () => resolve({ entryId: "0xentry" });
          })
      );
      renderComposer(DropMode.PARTICIPATION, setToast);

      fireEvent.click(screen.getByText("submit optimistic drop"));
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
      // On its way: the composer may clear its draft now.
      await expect(mockComposerAnswers[0]).resolves.toBe(true);

      fireEvent.click(screen.getByText("submit optimistic drop"));
      await waitFor(() =>
        expect(setToast).toHaveBeenCalledWith({
          message:
            "Your entry is still on its way. Wait for it before you send another.",
          type: "error",
        })
      );
      expect(mockChainEntrySubmit).toHaveBeenCalledTimes(1);

      await act(async () => finish());
      await waitFor(() =>
        expect(screen.queryByRole("status")).not.toBeInTheDocument()
      );
      mockChainEntrySubmit.mockResolvedValue({ entryId: "0xentry2" });
      fireEvent.click(screen.getByText("submit optimistic drop"));
      await waitFor(() =>
        expect(mockChainEntrySubmit).toHaveBeenCalledTimes(2)
      );
    });

    it("says an entry that isn't final yet was sent, with no failure", async () => {
      const setToast = jest.fn();
      const onAllDropsAdded = jest.fn();
      const message =
        "Your entry was sent to the 6529 Network but isn't final yet.";
      mockChainEntrySubmit.mockRejectedValue(
        new ChainEntryPendingError(message, null)
      );
      renderComposer(DropMode.PARTICIPATION, setToast, onAllDropsAdded);

      fireEvent.click(screen.getByText("submit optimistic drop"));

      await waitFor(() =>
        expect(setToast).toHaveBeenCalledWith({ message, type: "warning" })
      );
      expect(setToast).not.toHaveBeenCalledWith(
        expect.objectContaining({ type: "error" })
      );
      expect(onAllDropsAdded).toHaveBeenCalled();
    });

    it("keeps the draft and shows nothing when the wallet prompt is declined", async () => {
      const setToast = jest.fn();
      mockChainEntrySubmit.mockImplementation(
        async ({ onStage }: { onStage: (stage: string) => void }) => {
          onStage("wallet");
          throw Object.assign(new Error("User rejected"), { code: 4001 });
        }
      );
      renderComposer(DropMode.PARTICIPATION, setToast);

      fireEvent.click(screen.getByText("submit optimistic drop"));

      // Nothing went out, so the composer keeps the entry.
      await expect(mockComposerAnswers[0]).resolves.toBe(false);
      await waitFor(() =>
        expect(mockProcessDropRemoved).toHaveBeenCalledWith(
          "1",
          "temp-rejected-drop"
        )
      );
      expect(setToast).not.toHaveBeenCalled();
    });

    it("keeps the draft and says nothing was sent when the network refuses before sending", async () => {
      const setToast = jest.fn();
      const { chainGateway } = jest.requireActual(
        "@/lib/chain-identity/gateway"
      );
      const { identityOfWallet } = jest.requireActual(
        "@/lib/chain-waves/signing"
      );
      // No identity, and no identity page to send the wallet to yet.
      const lookup = jest
        .spyOn(chainGateway, "getIdentityByWallet")
        .mockResolvedValue(null);
      mockChainEntrySubmit.mockImplementation(() =>
        identityOfWallet(`0x${"12".repeat(20)}`)
      );
      renderComposer(DropMode.PARTICIPATION, setToast);

      fireEvent.click(screen.getByText("submit optimistic drop"));

      await expect(mockComposerAnswers[0]).resolves.toBe(false);
      await waitFor(() =>
        expect(setToast).toHaveBeenCalledWith(
          expect.objectContaining({
            type: "error",
            title: "Couldn't send this entry to the 6529 Network.",
          })
        )
      );
      const toast = shownToast(setToast.mock.calls[0][0]);
      expect(toast).toHaveTextContent(
        "This wallet has no identity on the 6529 Network yet. Nothing was sent. Your entry is still here."
      );
      expect(toast).not.toHaveTextContent(SANITIZED);
      expect(
        within(toast).queryByRole("link", { name: "your identity page" })
      ).not.toBeInTheDocument();
      lookup.mockRestore();
    });

    it("points a wallet with no identity to the identity page once it takes changes", async () => {
      const setToast = jest.fn();
      const { isChainIdentityActive } = jest.requireMock(
        "@/lib/chain-identity/active"
      );
      const { chainGateway } = jest.requireActual(
        "@/lib/chain-identity/gateway"
      );
      const { identityOfWallet } = jest.requireActual(
        "@/lib/chain-waves/signing"
      );
      isChainIdentityActive.mockReturnValue(true);
      const lookup = jest
        .spyOn(chainGateway, "getIdentityByWallet")
        .mockResolvedValue(null);
      mockChainEntrySubmit.mockImplementation(() =>
        identityOfWallet(`0x${"12".repeat(20)}`)
      );
      try {
        renderComposer(DropMode.PARTICIPATION, setToast);

        fireEvent.click(screen.getByText("submit optimistic drop"));

        await expect(mockComposerAnswers[0]).resolves.toBe(false);
        await waitFor(() => expect(setToast).toHaveBeenCalled());
        const toast = shownToast(setToast.mock.calls[0][0]);
        expect(toast).toHaveTextContent(
          "This wallet has no identity on the 6529 Network yet. Create one on your identity page. Nothing was sent. Your entry is still here."
        );
        expect(
          within(toast).getByRole("link", { name: "your identity page" })
        ).toHaveAttribute("href", "/network/identity");
      } finally {
        isChainIdentityActive.mockReturnValue(false);
        lookup.mockRestore();
      }
    });

    it("says a block's refusal charged the fee, without claiming nothing was sent", async () => {
      const setToast = jest.fn();
      mockChainEntrySubmit.mockImplementation(
        async ({ onStage }: { onStage: (stage: string) => void }) => {
          onStage("sending");
          throw new ChainOperationError(
            "failed",
            "The 6529 Network refused this change: NOT_ELIGIBLE.",
            "NOT_ELIGIBLE"
          );
        }
      );
      renderComposer(DropMode.PARTICIPATION, setToast);

      fireEvent.click(screen.getByText("submit optimistic drop"));

      await expect(mockComposerAnswers[0]).resolves.toBe(true);
      await waitFor(() =>
        expect(setToast).toHaveBeenCalledWith(
          expect.objectContaining({
            type: "error",
            title: "Couldn't send this entry to the 6529 Network.",
          })
        )
      );
      expect(setToast.mock.calls[0][0].details).toBeUndefined();
      const toast = shownToast(setToast.mock.calls[0][0]);
      expect(toast).toHaveTextContent(
        "The change didn't go through, and its fee was still charged. You can't enter this decision."
      );
      expect(toast).not.toHaveTextContent("Nothing was sent");
      expect(toast).not.toHaveTextContent(SANITIZED);
    });

    it("says an entry a sender already cleared wasn't saved when its prompt is declined", async () => {
      const setToast = jest.fn();
      useWaveMock.mockReturnValue({
        isMemesWave: false,
        isCurationWave: true,
      } as any);
      mockChainEntrySubmit.mockRejectedValue(
        Object.assign(new Error("User rejected"), { code: 4001 })
      );
      renderComposer(DropMode.PARTICIPATION, setToast);

      fireEvent.click(screen.getByText("submit shown curation"));

      await waitFor(() =>
        expect(setToast).toHaveBeenCalledWith({
          message: "Nothing was sent. Your entry is not saved.",
          type: "warning",
        })
      );
      await waitFor(() =>
        expect(mockProcessDropRemoved).toHaveBeenCalledWith(
          "1",
          "optimistic-curation"
        )
      );
    });

    it("takes back a shown entry it refuses while another is on its way", async () => {
      jest.useFakeTimers();
      const setToast = jest.fn();
      useWaveMock.mockReturnValue({
        isMemesWave: false,
        isCurationWave: true,
      } as any);
      mockChainEntrySubmit.mockImplementation(() => new Promise(() => {}));
      try {
        renderComposer(DropMode.PARTICIPATION, setToast);
        fireEvent.click(screen.getByText("submit curation"));
        // It goes out once the composer has checked the hold again.
        await waitFor(() =>
          expect(mockChainEntrySubmit).toHaveBeenCalledTimes(1)
        );

        fireEvent.click(screen.getByText("submit shown curation reply"));
        act(() => {
          jest.runOnlyPendingTimers();
        });

        expect(mockChainEntrySubmit).toHaveBeenCalledTimes(1);
        expect(setToast).toHaveBeenCalledWith({
          message:
            "Your entry is still on its way. Wait for it before you send another.",
          type: "error",
        });
        expect(mockRemoveTemporaryThreadReply).toHaveBeenCalledWith(
          expect.anything(),
          wave.id,
          "optimistic-reply"
        );
        expect(mockProcessDropRemoved).toHaveBeenCalledWith(
          wave.id,
          "optimistic-reply"
        );
        expect(mockSenderOnError).toHaveBeenCalledTimes(1);
      } finally {
        jest.useRealTimers();
      }
    });

    it("keeps new polls paused until they open there", async () => {
      const wavesMove = jest.requireMock("@/hooks/useWavesMovePhase");
      wavesMove.useWavesWritesPaused.mockImplementation(
        // Every write but entries: new polls too.
        (kind?: string) => kind === undefined || kind === "newPolls"
      );
      const setToast = jest.fn();
      try {
        renderComposer(DropMode.CHAT, setToast);

        fireEvent.click(screen.getByText("submit chat poll"));

        await waitFor(() =>
          expect(setToast).toHaveBeenCalledWith({
            message: "Paused for the move to the 6529 Network.",
            type: "error",
          })
        );
        expect(commonApiPostMock).not.toHaveBeenCalled();
        expect(mockChainEntrySubmit).not.toHaveBeenCalled();
      } finally {
        wavesMove.useWavesWritesPaused.mockImplementation(() => false);
      }
    });

    it("sends an entry after the switch-on while new polls stay paused", async () => {
      const wavesMove = jest.requireMock("@/hooks/useWavesMovePhase");
      wavesMove.useWavesWritesPaused.mockImplementation(
        // Every write but entries: new polls too.
        (kind?: string) => kind === undefined || kind === "newPolls"
      );
      const setToast = jest.fn();
      try {
        renderComposer(DropMode.PARTICIPATION, setToast);

        fireEvent.click(screen.getByText("submit optimistic drop"));

        await waitFor(() =>
          expect(mockChainEntrySubmit).toHaveBeenCalledWith(
            expect.objectContaining({
              request: expect.objectContaining({
                drop_type: "PARTICIPATORY",
              }),
            })
          )
        );
        expect(setToast).not.toHaveBeenCalledWith({
          message: "Paused for the move to the 6529 Network.",
          type: "error",
        });
      } finally {
        wavesMove.useWavesWritesPaused.mockImplementation(() => false);
      }
    });
  });

  it("starts local slow mode cooldown after a chat drop", async () => {
    const dateNowSpy = jest.spyOn(Date, "now").mockReturnValue(10_000);
    const slowWave = {
      ...wave,
      chat: {
        ...wave.chat,
        slow_mode_cooldown_ms: 30_000,
      },
    };

    render(
      <AuthContext.Provider
        value={
          {
            setToast: jest.fn(),
            connectedProfile: { handle: "viewer" },
          } as any
        }
      >
        <ReactQueryWrapperContext.Provider
          value={{ waitAndInvalidateDrops: jest.fn() } as any}
        >
          <CreateDrop
            activeDrop={null}
            onCancelReplyQuote={() => {}}
            onDropAddedToQueue={jest.fn()}
            wave={slowWave}
            dropId={null}
            fixedDropMode={"CHAT" as any}
            privileges={{ chatRestriction: null } as any}
          />
        </ReactQueryWrapperContext.Provider>
      </AuthContext.Provider>
    );

    await userEvent.click(screen.getByText("submit current mode"));

    await waitFor(() => expect(mockSetQueryData).toHaveBeenCalled());
    const updateWave = mockSetQueryData.mock.calls[0][1] as (
      currentWave: typeof slowWave
    ) => typeof slowWave;
    expect(updateWave(slowWave).chat.next_drop_allowed).toBe(40_000);
    expect(mockInvalidateQueries).toHaveBeenCalledWith({
      queryKey: [QueryKey.WAVE, { wave_id: "1" }],
    });
    dateNowSpy.mockRestore();
  });

  it("queues only one slow-mode chat request while the first request is pending", async () => {
    let resolvePost: ((drop: unknown) => void) | null = null;
    commonApiPostMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolvePost = resolve;
        })
    );
    const onDropAdded = jest.fn();

    render(
      <AuthContext.Provider
        value={
          {
            setToast: jest.fn(),
            connectedProfile: { handle: "viewer" },
          } as any
        }
      >
        <ReactQueryWrapperContext.Provider
          value={{ waitAndInvalidateDrops: jest.fn() } as any}
        >
          <CreateDrop
            activeDrop={null}
            onCancelReplyQuote={() => {}}
            onDropAddedToQueue={onDropAdded}
            wave={{
              ...wave,
              chat: {
                ...wave.chat,
                slow_mode_cooldown_ms: 30_000,
              },
            }}
            dropId={null}
            fixedDropMode={"CHAT" as any}
            privileges={{ chatRestriction: null } as any}
          />
        </ReactQueryWrapperContext.Provider>
      </AuthContext.Provider>
    );

    await userEvent.click(screen.getByText("submit current mode"));
    await waitFor(() => expect(commonApiPostMock).toHaveBeenCalledTimes(1));

    await userEvent.click(screen.getByText("submit current mode"));

    expect(onDropAdded).toHaveBeenCalledTimes(1);
    expect(commonApiPostMock).toHaveBeenCalledTimes(1);

    resolvePost?.({ id: "server-drop", wave_id: "1" });
    await waitFor(() => expect(mockSetQueryData).toHaveBeenCalled());
  });

  it("allows a slow-mode chat submit in another wave while the first wave request is pending", async () => {
    const resolvePosts: Array<(drop: unknown) => void> = [];
    commonApiPostMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolvePosts.push(resolve);
        })
    );
    const onDropAdded = jest.fn();
    const slowWaveA = {
      ...wave,
      id: "1",
      chat: {
        ...wave.chat,
        slow_mode_cooldown_ms: 30_000,
      },
    };
    const slowWaveB = {
      ...wave,
      id: "2",
      chat: {
        ...wave.chat,
        slow_mode_cooldown_ms: 30_000,
      },
    };
    const renderComposer = (currentWave: typeof wave) => (
      <AuthContext.Provider
        value={
          {
            setToast: jest.fn(),
            connectedProfile: { handle: "viewer" },
          } as any
        }
      >
        <ReactQueryWrapperContext.Provider
          value={{ waitAndInvalidateDrops: jest.fn() } as any}
        >
          <CreateDrop
            activeDrop={null}
            onCancelReplyQuote={() => {}}
            onDropAddedToQueue={onDropAdded}
            wave={currentWave}
            dropId={null}
            fixedDropMode={"CHAT" as any}
            privileges={{ chatRestriction: null } as any}
          />
        </ReactQueryWrapperContext.Provider>
      </AuthContext.Provider>
    );

    const { rerender } = render(renderComposer(slowWaveA));

    await userEvent.click(screen.getByText("submit current mode"));
    await waitFor(() => expect(commonApiPostMock).toHaveBeenCalledTimes(1));

    rerender(renderComposer(slowWaveB));
    await userEvent.click(screen.getByText("submit current mode"));

    expect(onDropAdded).toHaveBeenCalledTimes(2);
    expect(commonApiPostMock).toHaveBeenCalledTimes(1);

    resolvePosts[0]?.({ id: "server-drop-a", wave_id: "1" });
    await waitFor(() => expect(commonApiPostMock).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(mockSetQueryData).toHaveBeenCalled());
    expect(mockSetQueryData.mock.calls[0][0]).toEqual([
      QueryKey.WAVE,
      { wave_id: "1" },
    ]);
    expect(mockInvalidateQueries).toHaveBeenCalledWith({
      queryKey: [QueryKey.WAVE, { wave_id: "1" }],
    });

    resolvePosts[1]?.({ id: "server-drop-b", wave_id: "2" });
    await waitFor(() => expect(mockSetQueryData).toHaveBeenCalledTimes(2));
    expect(mockSetQueryData.mock.calls[1][0]).toEqual([
      QueryKey.WAVE,
      { wave_id: "2" },
    ]);
    expect(mockInvalidateQueries).toHaveBeenCalledWith({
      queryKey: [QueryKey.WAVE, { wave_id: "2" }],
    });
  });

  it("allows a slow-mode chat submit in another wave after the first wave starts cooldown", async () => {
    const dateNowSpy = jest.spyOn(Date, "now").mockReturnValue(10_000);
    commonApiPostMock.mockImplementation(
      ({ body }: { body: { wave_id: string } }) =>
        Promise.resolve({
          id: `server-drop-${body.wave_id}`,
          wave_id: body.wave_id,
        })
    );
    const onDropAdded = jest.fn();
    const slowWaveA = {
      ...wave,
      id: "1",
      chat: {
        ...wave.chat,
        slow_mode_cooldown_ms: 30_000,
      },
    };
    const slowWaveB = {
      ...wave,
      id: "2",
      chat: {
        ...wave.chat,
        slow_mode_cooldown_ms: 30_000,
      },
    };
    const renderComposer = (currentWave: typeof wave) => (
      <AuthContext.Provider
        value={
          {
            setToast: jest.fn(),
            connectedProfile: { handle: "viewer" },
          } as any
        }
      >
        <ReactQueryWrapperContext.Provider
          value={{ waitAndInvalidateDrops: jest.fn() } as any}
        >
          <CreateDrop
            activeDrop={null}
            onCancelReplyQuote={() => {}}
            onDropAddedToQueue={onDropAdded}
            wave={currentWave}
            dropId={null}
            fixedDropMode={"CHAT" as any}
            privileges={{ chatRestriction: null } as any}
          />
        </ReactQueryWrapperContext.Provider>
      </AuthContext.Provider>
    );

    const { rerender } = render(renderComposer(slowWaveA));

    await userEvent.click(screen.getByText("submit current mode"));
    await waitFor(() => expect(mockSetQueryData).toHaveBeenCalled());
    expect(onDropAdded).toHaveBeenCalledTimes(1);

    rerender(renderComposer(slowWaveB));
    await userEvent.click(screen.getByText("submit current mode"));

    expect(onDropAdded).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(commonApiPostMock).toHaveBeenCalledTimes(2));
    dateNowSpy.mockRestore();
  });

  it("does not start slow mode cooldown for participatory drops", async () => {
    useWaveMock.mockReturnValue({
      isMemesWave: false,
      isCurationWave: true,
    } as any);

    render(
      <AuthContext.Provider
        value={
          {
            setToast: jest.fn(),
            connectedProfile: { handle: "viewer" },
          } as any
        }
      >
        <ReactQueryWrapperContext.Provider
          value={{ waitAndInvalidateDrops: jest.fn() } as any}
        >
          <CreateDrop
            activeDrop={null}
            onCancelReplyQuote={() => {}}
            onDropAddedToQueue={jest.fn()}
            wave={{
              ...wave,
              chat: {
                ...wave.chat,
                slow_mode_cooldown_ms: 30_000,
              },
            }}
            dropId={null}
            fixedDropMode={"PARTICIPATION" as any}
            privileges={{ chatRestriction: "SLOW_MODE" } as any}
          />
        </ReactQueryWrapperContext.Provider>
      </AuthContext.Provider>
    );

    await userEvent.click(screen.getByText("submit curation"));

    await waitFor(() => expect(commonApiPostMock).toHaveBeenCalled());
    expect(mockSetQueryData).not.toHaveBeenCalled();
  });

  it("keeps a queued slow-mode chat reservation after a participatory drop succeeds", async () => {
    const dateNowSpy = jest.spyOn(Date, "now").mockReturnValue(10_000);
    const posts = mockPendingPosts();
    const onDropAdded = jest.fn();
    const slowWave = {
      ...wave,
      chat: {
        ...wave.chat,
        slow_mode_cooldown_ms: 30_000,
      },
    };

    render(
      <AuthContext.Provider
        value={
          {
            setToast: jest.fn(),
            connectedProfile: { handle: "viewer" },
          } as any
        }
      >
        <ReactQueryWrapperContext.Provider
          value={{ waitAndInvalidateDrops: jest.fn() } as any}
        >
          <CreateDrop
            activeDrop={null}
            onCancelReplyQuote={() => {}}
            onDropAddedToQueue={onDropAdded}
            wave={slowWave}
            dropId={null}
            fixedDropMode={"BOTH" as any}
            privileges={{ chatRestriction: null } as any}
          />
        </ReactQueryWrapperContext.Provider>
      </AuthContext.Provider>
    );

    await userEvent.click(screen.getByText("switch to drop"));
    await waitFor(() =>
      expect(screen.getByTestId("is-drop-mode")).toHaveTextContent("true")
    );
    await userEvent.click(screen.getByText("submit current mode"));

    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]?.body.drop_type).toBe("PARTICIPATORY");

    await userEvent.click(screen.getByText("switch to chat"));
    await waitFor(() =>
      expect(screen.getByTestId("is-drop-mode")).toHaveTextContent("false")
    );
    await userEvent.click(screen.getByText("submit current mode"));

    expect(onDropAdded).toHaveBeenCalledTimes(2);
    expect(posts).toHaveLength(1);

    posts[0]?.resolve({ id: "server-participatory", wave_id: "1" });
    await waitFor(() => expect(posts).toHaveLength(2));
    expect(posts[1]?.body.drop_type).toBe("CHAT");
    expect(mockSetQueryData).not.toHaveBeenCalled();

    await userEvent.click(screen.getByText("submit current mode"));
    expect(onDropAdded).toHaveBeenCalledTimes(2);
    expect(posts).toHaveLength(2);

    posts[1]?.resolve({ id: "server-chat", wave_id: "1" });
    await waitFor(() => expect(mockSetQueryData).toHaveBeenCalledTimes(1));
    const updateWave = mockSetQueryData.mock.calls[0][1] as (
      currentWave: typeof slowWave
    ) => typeof slowWave;
    expect(updateWave(slowWave).chat.next_drop_allowed).toBe(40_000);
    dateNowSpy.mockRestore();
  });

  it("keeps a queued slow-mode chat reservation after a participatory drop fails", async () => {
    const dateNowSpy = jest.spyOn(Date, "now").mockReturnValue(10_000);
    const posts = mockPendingPosts();
    const onDropAdded = jest.fn();
    const slowWave = {
      ...wave,
      chat: {
        ...wave.chat,
        slow_mode_cooldown_ms: 30_000,
      },
    };

    render(
      <AuthContext.Provider
        value={
          {
            setToast: jest.fn(),
            connectedProfile: { handle: "viewer" },
          } as any
        }
      >
        <ReactQueryWrapperContext.Provider
          value={{ waitAndInvalidateDrops: jest.fn() } as any}
        >
          <CreateDrop
            activeDrop={null}
            onCancelReplyQuote={() => {}}
            onDropAddedToQueue={onDropAdded}
            wave={slowWave}
            dropId={null}
            fixedDropMode={"BOTH" as any}
            privileges={{ chatRestriction: null } as any}
          />
        </ReactQueryWrapperContext.Provider>
      </AuthContext.Provider>
    );

    await userEvent.click(screen.getByText("switch to drop"));
    await waitFor(() =>
      expect(screen.getByTestId("is-drop-mode")).toHaveTextContent("true")
    );
    await userEvent.click(screen.getByText("submit current mode"));

    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]?.body.drop_type).toBe("PARTICIPATORY");

    await userEvent.click(screen.getByText("switch to chat"));
    await waitFor(() =>
      expect(screen.getByTestId("is-drop-mode")).toHaveTextContent("false")
    );
    await userEvent.click(screen.getByText("submit current mode"));

    expect(onDropAdded).toHaveBeenCalledTimes(2);
    expect(posts).toHaveLength(1);

    // A rejection, not a lost response, so the queue moves on without a retry.
    posts[0]?.reject({ status: 400 });
    await waitFor(() => expect(posts).toHaveLength(2));
    expect(posts[1]?.body.drop_type).toBe("CHAT");
    expect(mockSetQueryData).not.toHaveBeenCalled();

    await userEvent.click(screen.getByText("submit current mode"));
    expect(onDropAdded).toHaveBeenCalledTimes(2);
    expect(posts).toHaveLength(2);

    posts[1]?.resolve({ id: "server-chat", wave_id: "1" });
    await waitFor(() => expect(mockSetQueryData).toHaveBeenCalledTimes(1));
    const updateWave = mockSetQueryData.mock.calls[0][1] as (
      currentWave: typeof slowWave
    ) => typeof slowWave;
    expect(updateWave(slowWave).chat.next_drop_allowed).toBe(40_000);
    dateNowSpy.mockRestore();
  });

  it("does not reuse chat slow-mode state for participatory drops", async () => {
    const dateNowSpy = jest.spyOn(Date, "now").mockReturnValue(10_000);
    useWaveMock.mockReturnValue({
      isMemesWave: false,
      isCurationWave: true,
    } as any);
    commonApiPostMock.mockImplementation(
      ({ body }: { body: { drop_type: string; wave_id: string } }) =>
        Promise.resolve({
          id: `server-drop-${body.drop_type}`,
          wave_id: body.wave_id,
        })
    );

    render(
      <AuthContext.Provider
        value={
          {
            setToast: jest.fn(),
            connectedProfile: { handle: "viewer" },
          } as any
        }
      >
        <ReactQueryWrapperContext.Provider
          value={{ waitAndInvalidateDrops: jest.fn() } as any}
        >
          <CreateDrop
            activeDrop={null}
            onCancelReplyQuote={() => {}}
            onDropAddedToQueue={jest.fn()}
            wave={{
              ...wave,
              chat: {
                ...wave.chat,
                slow_mode_cooldown_ms: 30_000,
              },
            }}
            dropId={null}
            fixedDropMode={"BOTH" as any}
            privileges={{ chatRestriction: null } as any}
          />
        </ReactQueryWrapperContext.Provider>
      </AuthContext.Provider>
    );

    await userEvent.click(screen.getByText("submit current mode"));
    await waitFor(() => expect(mockSetQueryData).toHaveBeenCalledTimes(1));

    await userEvent.click(screen.getByText("switch to drop"));
    await waitFor(() =>
      expect(screen.getByText("submit curation")).toBeInTheDocument()
    );
    await userEvent.click(screen.getByText("submit curation"));

    await waitFor(() => expect(commonApiPostMock).toHaveBeenCalledTimes(2));
    expect(mockSetQueryData).toHaveBeenCalledTimes(1);
    dateNowSpy.mockRestore();
  });

  it("keeps both-mode composer in chat mode during slow mode cooldown", () => {
    render(
      <AuthContext.Provider value={{ setToast: jest.fn() } as any}>
        <ReactQueryWrapperContext.Provider
          value={{ waitAndInvalidateDrops: jest.fn() } as any}
        >
          <CreateDrop
            activeDrop={null}
            onCancelReplyQuote={() => {}}
            onDropAddedToQueue={jest.fn()}
            wave={{
              ...wave,
              chat: { authenticated_user_eligible: false },
            }}
            dropId={null}
            fixedDropMode={"BOTH" as any}
            privileges={{ chatRestriction: "SLOW_MODE" } as any}
          />
        </ReactQueryWrapperContext.Provider>
      </AuthContext.Provider>
    );

    expect(screen.getByTestId("slow-mode-blocked")).toHaveTextContent("true");
    expect(screen.getByTestId("is-drop-mode")).toHaveTextContent("false");
  });

  it("shows success toast for leaderboard curation submissions", async () => {
    const setToast = jest.fn();
    const onAllDropsAdded = jest.fn();
    useWaveMock.mockReturnValue({
      isMemesWave: false,
      isCurationWave: true,
    } as any);

    render(
      <AuthContext.Provider value={{ setToast } as any}>
        <ReactQueryWrapperContext.Provider
          value={{ waitAndInvalidateDrops: jest.fn() } as any}
        >
          <CreateDrop
            activeDrop={null}
            onCancelReplyQuote={() => {}}
            onDropAddedToQueue={jest.fn()}
            wave={wave}
            dropId={null}
            fixedDropMode={"PARTICIPATION" as any}
            privileges={{} as any}
            curationComposerVariant="leaderboard"
            onAllDropsAdded={onAllDropsAdded}
          />
        </ReactQueryWrapperContext.Provider>
      </AuthContext.Provider>
    );

    await userEvent.click(screen.getByText("submit curation"));

    await waitFor(() => {
      expect(setToast).toHaveBeenCalledWith({
        title: "Drop submitted.",
        type: "success",
      });
    });

    await waitFor(() => expect(onAllDropsAdded).toHaveBeenCalledTimes(1));
  });

  it("does not show success toast for non-leaderboard curation submissions", async () => {
    const setToast = jest.fn();
    useWaveMock.mockReturnValue({
      isMemesWave: false,
      isCurationWave: true,
    } as any);

    render(
      <AuthContext.Provider value={{ setToast } as any}>
        <ReactQueryWrapperContext.Provider
          value={{ waitAndInvalidateDrops: jest.fn() } as any}
        >
          <CreateDrop
            activeDrop={null}
            onCancelReplyQuote={() => {}}
            onDropAddedToQueue={jest.fn()}
            wave={wave}
            dropId={null}
            fixedDropMode={"PARTICIPATION" as any}
            privileges={{} as any}
            curationComposerVariant="default"
          />
        </ReactQueryWrapperContext.Provider>
      </AuthContext.Provider>
    );

    await userEvent.click(screen.getByText("submit curation"));

    await waitFor(() => expect(commonApiPostMock).toHaveBeenCalled());
    expect(setToast).not.toHaveBeenCalledWith({
      title: "Drop submitted.",
      type: "success",
    });
  });

  it("can force the standard composer for curation waves", () => {
    useWaveMock.mockReturnValue({
      isMemesWave: false,
      isCurationWave: true,
    } as any);

    render(
      <AuthContext.Provider value={{ setToast: jest.fn() } as any}>
        <ReactQueryWrapperContext.Provider
          value={{ waitAndInvalidateDrops: jest.fn() } as any}
        >
          <CreateDrop
            activeDrop={null}
            onCancelReplyQuote={() => {}}
            onDropAddedToQueue={jest.fn()}
            wave={wave}
            dropId={null}
            fixedDropMode={"PARTICIPATION" as any}
            privileges={{} as any}
            forceStandardDropComposer={true}
          />
        </ReactQueryWrapperContext.Provider>
      </AuthContext.Provider>
    );

    expect(screen.getByText("submit current mode")).toBeInTheDocument();
    expect(screen.queryByText("submit curation")).not.toBeInTheDocument();
    expect(screen.getByTestId("submission-experience")).toHaveTextContent(
      "DEFAULT"
    );
  });

  it("switches to curation mode with a prefilled url seed", async () => {
    useWaveMock.mockReturnValue({
      isMemesWave: false,
      isCurationWave: true,
    } as any);

    render(
      <AuthContext.Provider value={{ setToast: jest.fn() } as any}>
        <ReactQueryWrapperContext.Provider
          value={{ waitAndInvalidateDrops: jest.fn() } as any}
        >
          <CreateDrop
            activeDrop={null}
            onCancelReplyQuote={() => {}}
            onDropAddedToQueue={jest.fn()}
            wave={wave}
            dropId={null}
            fixedDropMode={"BOTH" as any}
            privileges={{} as any}
          />
        </ReactQueryWrapperContext.Provider>
      </AuthContext.Provider>
    );

    await userEvent.click(screen.getByText("switch to drop"));

    await waitFor(() =>
      expect(screen.getByTestId("initial-url")).toHaveTextContent(PREFILL_URL)
    );
  });

  it("opens external curation submit flow from chat mode with the url seed", async () => {
    const onSubmitCurationUrl = jest.fn();
    useWaveMock.mockReturnValue({
      isMemesWave: false,
      isCurationWave: true,
    } as any);

    render(
      <AuthContext.Provider value={{ setToast: jest.fn() } as any}>
        <ReactQueryWrapperContext.Provider
          value={{ waitAndInvalidateDrops: jest.fn() } as any}
        >
          <CreateDrop
            activeDrop={null}
            onCancelReplyQuote={() => {}}
            onDropAddedToQueue={jest.fn()}
            wave={wave}
            dropId={null}
            fixedDropMode={"CHAT" as any}
            privileges={{} as any}
            onSubmitCurationUrl={onSubmitCurationUrl}
          />
        </ReactQueryWrapperContext.Provider>
      </AuthContext.Provider>
    );

    await userEvent.click(screen.getByText("switch to drop"));

    expect(onSubmitCurationUrl).toHaveBeenCalledWith(PREFILL_URL);
    expect(screen.queryByText("submit curation")).not.toBeInTheDocument();
  });

  it("does not open external curation submit flow from chat mode when blocked", async () => {
    const onSubmitCurationUrl = jest.fn();
    useWaveMock.mockReturnValue({
      isMemesWave: false,
      isCurationWave: true,
    } as any);

    render(
      <AuthContext.Provider value={{ setToast: jest.fn() } as any}>
        <ReactQueryWrapperContext.Provider
          value={{ waitAndInvalidateDrops: jest.fn() } as any}
        >
          <CreateDrop
            activeDrop={null}
            onCancelReplyQuote={() => {}}
            onDropAddedToQueue={jest.fn()}
            wave={wave}
            dropId={null}
            fixedDropMode={"CHAT" as any}
            privileges={{} as any}
            onSubmitCurationUrl={onSubmitCurationUrl}
            canSubmitCurationUrl={false}
            curationUrlSubmitRestrictionMessage="Submissions are locked."
          />
        </ReactQueryWrapperContext.Provider>
      </AuthContext.Provider>
    );

    await userEvent.click(screen.getByText("switch to drop"));

    expect(onSubmitCurationUrl).not.toHaveBeenCalled();
    expect(screen.queryByText("submit curation")).not.toBeInTheDocument();
  });

  it("resets to default mode when wave scope changes", async () => {
    useWaveMock.mockReturnValue({
      isMemesWave: false,
      isCurationWave: true,
    } as any);
    const nextWave = { ...wave, id: "2" };

    const { rerender } = render(
      <AuthContext.Provider value={{ setToast: jest.fn() } as any}>
        <ReactQueryWrapperContext.Provider
          value={{ waitAndInvalidateDrops: jest.fn() } as any}
        >
          <CreateDrop
            activeDrop={null}
            onCancelReplyQuote={() => {}}
            onDropAddedToQueue={jest.fn()}
            wave={wave}
            dropId={null}
            fixedDropMode={"BOTH" as any}
            privileges={{} as any}
          />
        </ReactQueryWrapperContext.Provider>
      </AuthContext.Provider>
    );

    await userEvent.click(screen.getByText("switch to drop"));
    await waitFor(() =>
      expect(screen.getByText("submit curation")).toBeInTheDocument()
    );

    rerender(
      <AuthContext.Provider value={{ setToast: jest.fn() } as any}>
        <ReactQueryWrapperContext.Provider
          value={{ waitAndInvalidateDrops: jest.fn() } as any}
        >
          <CreateDrop
            activeDrop={null}
            onCancelReplyQuote={() => {}}
            onDropAddedToQueue={jest.fn()}
            wave={nextWave}
            dropId={null}
            fixedDropMode={"BOTH" as any}
            privileges={{} as any}
          />
        </ReactQueryWrapperContext.Provider>
      </AuthContext.Provider>
    );

    await waitFor(() =>
      expect(screen.getByText("switch to drop")).toBeInTheDocument()
    );
  });

  it("passes identity experience through the generic composer path", () => {
    render(
      <AuthContext.Provider value={{ setToast: jest.fn() } as any}>
        <ReactQueryWrapperContext.Provider
          value={{ waitAndInvalidateDrops: jest.fn() } as any}
        >
          <CreateDrop
            activeDrop={null}
            onCancelReplyQuote={() => {}}
            onDropAddedToQueue={jest.fn()}
            wave={{
              ...wave,
              participation: {
                ...wave.participation,
                submission_strategy: {
                  type: "IDENTITY",
                  config: {
                    who_can_be_submitted: "EVERYONE",
                    duplicates: "NEVER_ALLOW",
                  },
                },
              },
            }}
            dropId={null}
            fixedDropMode={"PARTICIPATION" as any}
            privileges={{} as any}
          />
        </ReactQueryWrapperContext.Provider>
      </AuthContext.Provider>
    );

    expect(screen.getByTestId("submission-experience")).toHaveTextContent(
      "IDENTITY"
    );
  });

  it("opens quorum proposal modal through the custom proposal experience", () => {
    useWaveMock.mockReturnValue({
      isMemesWave: false,
      isCurationWave: false,
      isQuorumWave: true,
    } as any);

    render(
      <AuthContext.Provider value={{ setToast: jest.fn() } as any}>
        <ReactQueryWrapperContext.Provider
          value={{ waitAndInvalidateDrops: jest.fn() } as any}
        >
          <CreateDrop
            activeDrop={null}
            onCancelReplyQuote={() => {}}
            onDropAddedToQueue={jest.fn()}
            wave={wave}
            dropId={null}
            fixedDropMode={"PARTICIPATION" as any}
            privileges={{} as any}
          />
        </ReactQueryWrapperContext.Provider>
      </AuthContext.Provider>
    );

    expect(screen.getByTestId("quorum-modal")).toBeInTheDocument();
    expect(
      screen.queryByTestId("submission-experience")
    ).not.toBeInTheDocument();
  });
});
