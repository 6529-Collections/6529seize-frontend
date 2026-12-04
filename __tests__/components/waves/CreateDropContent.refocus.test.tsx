import React from "react";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import CreateDropContent from "@/components/waves/CreateDropContent";
import { ReactQueryWrapperContext } from "@/components/react-query-wrapper/ReactQueryWrapper";
import { ApiDropType } from "@/generated/models/ApiDropType";
import { ApiWaveType } from "@/generated/models/ApiWaveType";
import { WaveSubmissionExperience } from "@/helpers/waves/wave-submission-experience.helpers";
import { SignedWriteCancelledError } from "@/lib/device-signing/signing-decision";
import {
  ActiveDropAction,
  type ActiveDropState,
} from "@/types/dropInteractionTypes";

const mockInputFocus = jest.fn();
const mockInputBlur = jest.fn();
const mockInputClear = jest.fn();
const mockInputSetMarkdown = jest.fn();
const mockRequestAuth = jest.fn(async () => ({ success: true }));
const mockSetToast = jest.fn();
const mockSetDrop = jest.fn();
const mockSetIsStormMode = jest.fn();
const mockOnDropModeChange = jest.fn();
const mockAddOptimisticDrop = jest.fn();
let mockIsApp = false;
let mockIsMobile = false;

jest.mock("next/dynamic", () => () => () => null);

jest.mock("framer-motion", () => {
  const ReactLib = require("react");
  const MotionDiv = ReactLib.forwardRef(function Div(
    {
      children,
      ...props
    }: React.HTMLAttributes<HTMLDivElement> & {
      readonly children: React.ReactNode;
      readonly initial?: unknown;
      readonly animate?: unknown;
      readonly exit?: unknown;
      readonly transition?: unknown;
    },
    ref: React.Ref<HTMLDivElement>
  ) {
    const htmlProps = { ...props } as Record<string, unknown>;
    delete htmlProps.initial;
    delete htmlProps.animate;
    delete htmlProps.exit;
    delete htmlProps.transition;

    return ReactLib.createElement("div", { ...htmlProps, ref }, children);
  });

  return {
    __esModule: true,
    AnimatePresence: ({ children }: { children: React.ReactNode }) =>
      ReactLib.createElement(ReactLib.Fragment, null, children),
    LazyMotion: ({ children }: { children: React.ReactNode }) =>
      ReactLib.createElement(ReactLib.Fragment, null, children),
    domAnimation: {},
    m: {
      div: MotionDiv,
    },
    useIsPresent: () => true,
    useReducedMotion: () => false,
  };
});

jest.mock("@/contexts/EditingDropContext", () => ({
  useEditingDrop: jest.fn(() => ({
    editingDropId: null,
    setEditingDropId: jest.fn(),
  })),
}));

jest.mock("@/hooks/useDeviceInfo", () => ({
  __esModule: true,
  default: jest.fn(() => ({
    isApp: mockIsApp,
    isMobileDevice: mockIsMobile,
    hasTouchScreen: mockIsMobile,
  })),
}));

jest.mock("@/components/waves/CreateDropReplyingWrapper", () => () => (
  <div data-testid="reply-wrapper" />
));
// Whether this device can sign the post where it must; ready by default.
const mockReadyToSend = jest.fn(async () => true);
jest.mock(
  "@/components/waves/create-drop-content/device-signing-ready",
  () => ({
    isReadyToSendSigned: () => mockReadyToSend(),
  })
);
jest.mock("@/components/waves/CreateDropActions", () => () => (
  <div data-testid="actions" />
));
jest.mock("@/components/waves/CreateDropInput", () => {
  const ReactLib = require("react");
  return {
    __esModule: true,
    default: ReactLib.forwardRef((props: any, ref: any) => {
      ReactLib.useImperativeHandle(ref, () => ({
        clearEditorState: mockInputClear,
        setMarkdown: mockInputSetMarkdown,
        expandMentionAliases: async () => ({
          completed: true,
          editorState: undefined,
        }),
        focus: mockInputFocus,
        blur: mockInputBlur,
      }));
      return (
        <div
          data-testid="input"
          data-mode={props.isDropMode ? "drop" : "chat"}
          onKeyDown={(event) => {
            if (event.key === "Enter") void props.onDrop();
          }}
        />
      );
    }),
  };
});
jest.mock(
  "@/components/waves/create-drop-content/exportComposerMarkdown",
  () => ({
    exportComposerMarkdown: jest.fn(() => ""),
  })
);
jest.mock("@/components/waves/CreateDropContentRequirements", () => () => (
  <div data-testid="requirements" />
));
jest.mock("@/components/waves/CreateDropMetadata", () => () => (
  <div data-testid="metadata" />
));
jest.mock("@/components/waves/CreateDropContentFiles", () => ({
  CreateDropContentFiles: () => <div data-testid="files" />,
}));
jest.mock("@/components/waves/SlowModeChatNotice", () => () => (
  <div data-testid="slow-mode-notice" />
));
jest.mock("@/components/waves/CreateDropSubmit", () => ({
  CreateDropSubmit: (props: any) => (
    <button
      type="button"
      disabled={!props.canSubmit || props.submitting}
      title={props.disabledTooltip ?? undefined}
      onClick={() => void props.onDrop()}
    >
      submit
    </button>
  ),
}));
jest.mock("@/components/waves/CreateDropIdentityField", () => () => (
  <div data-testid="identity-field" />
));
jest.mock("@/components/waves/CreateDropIdentityPickerContent", () => () => (
  <div data-testid="identity-picker-content" />
));
jest.mock("@/components/waves/CreateDropIdentityPickerModal", () => () => null);

jest.mock("@/components/waves/utils/getOptimisticDrop", () => ({
  getOptimisticDrop: jest.fn(() => null),
}));

jest.mock("@/components/waves/hooks/useDropMetadata", () => ({
  generateMetadataId: jest.fn(() => "metadata-id"),
  useDropMetadata: jest.fn(() => ({
    metadata: [],
    setMetadata: jest.fn(),
    initialMetadata: [],
  })),
}));

jest.mock("@/components/auth/Auth", () => ({
  useAuth: jest.fn(() => ({
    requestAuth: mockRequestAuth,
    setToast: mockSetToast,
    connectedProfile: null,
  })),
}));

jest.mock("@/contexts/wave/MyStreamContext", () => ({
  useMyStreamActions: jest.fn(() => ({
    processIncomingDrop: jest.fn(),
  })),
}));

jest.mock("@/components/waves/hooks/useLatestEditableChatDropTarget", () => ({
  useLatestEditableChatDropTarget: jest.fn(() => null),
}));

jest.mock("@/hooks/drops/useDropSignature", () => ({
  useDropSignature: jest.fn(() => ({
    signDrop: jest.fn(),
  })),
}));

jest.mock("@/services/websocket", () => ({
  useWebSocket: jest.fn(() => ({
    send: jest.fn(),
  })),
}));

jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: jest.fn(() => ({
    isSafeWallet: false,
    address: null,
  })),
}));

const wave = {
  id: "wave-1",
  author: { handle: "creator" },
  wave: {
    type: ApiWaveType.Rank,
    authenticated_user_eligible_for_admin: false,
  },
  chat: {
    enabled: true,
  },
  participation: {
    required_metadata: [],
    required_media: [],
    signature_required: false,
    terms: null,
  },
} as any;

const createStoredDrop = () =>
  ({
    title: null,
    parts: [
      {
        content: "queued part",
        quoted_drop: null,
        media: [],
      },
    ],
    mentioned_users: [],
    mentioned_waves: [],
    referenced_nfts: [],
    metadata: [],
    signature: null,
  }) as any;

const renderSubject = ({
  isDropMode = false,
  isChatBlockedBySlowMode = false,
  drop = createStoredDrop(),
  waveOverride = wave,
  submitDrop = jest.fn(() => true),
  activeDrop = null,
  onCancelReplyQuote = jest.fn(),
}: {
  readonly isDropMode?: boolean;
  readonly isChatBlockedBySlowMode?: boolean;
  readonly drop?: any;
  readonly waveOverride?: any;
  readonly submitDrop?: jest.Mock;
  readonly activeDrop?: ActiveDropState | null;
  readonly onCancelReplyQuote?: jest.Mock;
} = {}) => {
  render(
    <ReactQueryWrapperContext.Provider
      value={{ addOptimisticDrop: mockAddOptimisticDrop } as any}
    >
      <CreateDropContent
        activeDrop={activeDrop}
        onCancelReplyQuote={onCancelReplyQuote}
        wave={waveOverride}
        drop={drop}
        isStormMode={false}
        isDropMode={isDropMode}
        dropId={null}
        setDrop={mockSetDrop}
        setIsStormMode={mockSetIsStormMode}
        onDropModeChange={mockOnDropModeChange}
        onSwitchToDropModeWithUrl={jest.fn()}
        submitDrop={submitDrop}
        dropModeToggleExitLabel={null}
        canExitDropMode={true}
        isChatBlockedBySlowMode={isChatBlockedBySlowMode}
        submissionExperience={WaveSubmissionExperience.DEFAULT}
      />
    </ReactQueryWrapperContext.Provider>
  );

  return { submitDrop };
};

describe("CreateDropContent submission focus", () => {
  const originalRequestAnimationFrame = (
    globalThis as typeof globalThis & {
      requestAnimationFrame?: typeof requestAnimationFrame;
    }
  ).requestAnimationFrame;
  const originalCancelAnimationFrame = (
    globalThis as typeof globalThis & {
      cancelAnimationFrame?: typeof cancelAnimationFrame;
    }
  ).cancelAnimationFrame;

  beforeEach(() => {
    jest.clearAllMocks();
    mockRequestAuth.mockReset().mockResolvedValue({ success: true });
    mockIsApp = false;
    mockIsMobile = false;
    globalThis.requestAnimationFrame = ((callback: FrameRequestCallback) => {
      callback(0);
      return 1;
    }) as typeof globalThis.requestAnimationFrame;
    globalThis.cancelAnimationFrame = jest.fn();
  });

  afterEach(() => {
    if (originalRequestAnimationFrame) {
      globalThis.requestAnimationFrame = originalRequestAnimationFrame;
    } else {
      delete (globalThis as any).requestAnimationFrame;
    }

    if (originalCancelAnimationFrame) {
      globalThis.cancelAnimationFrame = originalCancelAnimationFrame;
    } else {
      delete (globalThis as any).cancelAnimationFrame;
    }
  });

  it.each(["desktop", "mobile browser", "native app"])(
    "clears an accepted chat and dismisses only mobile input on %s",
    async (platform) => {
      mockIsApp = platform === "native app";
      mockIsMobile = platform === "mobile browser";
      const { submitDrop } = renderSubject({ isDropMode: false });
      const submitButton = screen.getByRole("button", { name: "submit" });

      await userEvent.click(submitButton);

      await waitFor(() => expect(submitDrop).toHaveBeenCalledTimes(1));
      expect(submitDrop.mock.calls[0]?.[0].drop.drop_type).toBe(
        ApiDropType.Chat
      );
      await waitFor(() => expect(submitButton).toBeEnabled());
      expect(mockInputClear).toHaveBeenCalled();
      expect(mockSetDrop).toHaveBeenCalledWith(null);
      expect(mockInputFocus).not.toHaveBeenCalled();
      expect(mockInputBlur).toHaveBeenCalledTimes(
        platform === "desktop" ? 0 : 1
      );
    }
  );

  it.each(["desktop", "mobile browser", "native app"])(
    "restores only desktop focus after an accepted keyboard submit on %s",
    async (platform) => {
      mockIsApp = platform === "native app";
      mockIsMobile = platform === "mobile browser";
      const { submitDrop } = renderSubject();

      fireEvent.keyDown(screen.getByTestId("input"), { key: "Enter" });

      await waitFor(() => expect(submitDrop).toHaveBeenCalledTimes(1));
      await waitFor(() =>
        expect(screen.getByRole("button", { name: "submit" })).toBeEnabled()
      );
      expect(mockInputFocus).toHaveBeenCalledTimes(
        platform === "desktop" ? 1 : 0
      );
      expect(mockInputBlur).toHaveBeenCalledTimes(
        platform === "desktop" ? 0 : 1
      );
      expect(mockInputClear).toHaveBeenCalled();
    }
  );

  it.each(["refused", "failed"])(
    "does not schedule keyboard refocus when a send is %s",
    async (failure) => {
      const submitDrop = jest.fn(async () => {
        if (failure === "failed") throw new Error("Send failed");
        return false;
      });
      renderSubject({ submitDrop });

      fireEvent.keyDown(screen.getByTestId("input"), { key: "Enter" });

      await waitFor(() => expect(submitDrop).toHaveBeenCalledTimes(1));
      await waitFor(() =>
        expect(screen.getByRole("button", { name: "submit" })).toBeEnabled()
      );
      expect(mockInputFocus).not.toHaveBeenCalled();
      expect(mockInputClear).not.toHaveBeenCalled();
    }
  );

  it("holds the draft until the send is answered, and keeps it when refused", async () => {
    let answer: ((accepted: boolean) => void) | undefined;
    const submitDrop = jest.fn(
      () =>
        new Promise<boolean>((resolve) => {
          answer = resolve;
        })
    );
    renderSubject({ submitDrop });
    const button = screen.getByRole("button", { name: "submit" });

    await userEvent.click(button);

    await waitFor(() => expect(submitDrop).toHaveBeenCalledTimes(1));
    expect(submitDrop).toHaveBeenCalledWith(
      expect.objectContaining({ keepsDraftWhenRefused: true })
    );
    // An entry for the 6529 Network waits here while the wallet prompt is open.
    expect(button).toBeDisabled();
    expect(mockInputClear).not.toHaveBeenCalled();

    await act(async () => answer?.(false));

    await waitFor(() => expect(button).toBeEnabled());
    expect(mockInputClear).not.toHaveBeenCalled();
    expect(mockSetDrop).not.toHaveBeenCalledWith(null);
  });

  it("prevents a second submit while authentication is pending", async () => {
    mockIsApp = true;
    let finishAuth: ((result: { success: boolean }) => void) | undefined;
    mockRequestAuth.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishAuth = resolve;
        })
    );
    const { submitDrop } = renderSubject();
    const input = screen.getByTestId("input");
    const button = screen.getByRole("button", { name: "submit" });
    await userEvent.click(button);
    expect(button).toBeDisabled();
    await userEvent.click(button);
    expect(mockRequestAuth).toHaveBeenCalledTimes(1);
    expect(mockInputClear).not.toHaveBeenCalled();
    expect(mockInputBlur).not.toHaveBeenCalled();
    expect(screen.getByTestId("input")).toBe(input);
    await act(async () => finishAuth?.({ success: true }));
    await waitFor(() => expect(submitDrop).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(button).toBeEnabled());
    expect(mockInputClear).toHaveBeenCalled();
    expect(mockInputFocus).not.toHaveBeenCalled();
    expect(mockInputBlur).toHaveBeenCalledTimes(1);
  });

  it.each(["refused", "failed"])(
    "keeps the mobile draft and focus when submission is %s",
    async (failure) => {
      mockIsApp = true;
      const submitDrop = jest.fn(async () => {
        if (failure === "failed") throw new Error("Send failed");
        return false;
      });
      renderSubject({ submitDrop });
      const input = screen.getByTestId("input");
      const button = screen.getByRole("button", { name: "submit" });
      await userEvent.click(button);
      await waitFor(() => expect(button).toBeEnabled());
      expect(screen.getByTestId("input")).toBe(input);
      expect(mockInputClear).not.toHaveBeenCalled();
      expect(mockInputFocus).not.toHaveBeenCalled();
      expect(mockInputBlur).not.toHaveBeenCalled();
    }
  );

  describe.each([
    { surface: "web", isApp: false, isMobile: false },
    { surface: "mobile browser", isApp: false, isMobile: true },
    { surface: "native app", isApp: true, isMobile: false },
  ])("authentication recovery in $surface", ({ isApp, isMobile }) => {
    it.each([
      {
        failure: "rejects with Safari's Load failed error",
        authenticate: async () => {
          throw new TypeError("Load failed");
        },
        expectedToasts: [
          [
            {
              type: "error",
              title: "Couldn't submit this drop.",
              description: "Please try again.",
              details: "Load failed.",
            },
          ],
        ],
      },
      {
        failure: "returns an unsuccessful result",
        authenticate: async () => ({ success: false }),
        expectedToasts: [],
      },
    ])(
      "preserves the draft and allows retry when authentication $failure",
      async ({ authenticate, expectedToasts }) => {
        mockIsApp = isApp;
        mockIsMobile = isMobile;
        mockRequestAuth.mockImplementationOnce(authenticate);
        const { submitDrop } = renderSubject();
        const submitButton = screen.getByRole("button", { name: "submit" });

        await userEvent.click(submitButton);

        await waitFor(() => expect(submitButton).toBeEnabled());
        expect(mockRequestAuth).toHaveBeenCalledTimes(1);
        expect(submitDrop).not.toHaveBeenCalled();
        expect(mockInputClear).not.toHaveBeenCalled();
        expect(mockSetDrop).not.toHaveBeenCalled();
        expect(mockInputFocus).not.toHaveBeenCalled();
        expect(mockInputBlur).not.toHaveBeenCalled();
        expect(mockSetToast.mock.calls).toEqual(expectedToasts);

        await userEvent.click(submitButton);

        await waitFor(() => expect(submitDrop).toHaveBeenCalledTimes(1));
        expect(mockRequestAuth).toHaveBeenCalledTimes(2);
        expect(submitDrop).toHaveBeenCalledWith(
          expect.objectContaining({
            drop: expect.objectContaining({
              drop_type: ApiDropType.Chat,
              parts: [expect.objectContaining({ content: "queued part" })],
            }),
          })
        );
        await waitFor(() => expect(submitButton).toBeEnabled());
        expect(mockInputClear).toHaveBeenCalled();
        expect(mockInputFocus).not.toHaveBeenCalled();
        expect(mockInputBlur).toHaveBeenCalledTimes(isApp || isMobile ? 1 : 0);
      }
    );
  });

  it("does not submit, reset, or focus while slow-mode chat is blocked", async () => {
    const { submitDrop } = renderSubject({
      isDropMode: false,
      isChatBlockedBySlowMode: true,
    });

    await userEvent.click(screen.getByText("submit"));

    expect(mockRequestAuth).not.toHaveBeenCalled();
    expect(submitDrop).not.toHaveBeenCalled();
    expect(mockInputClear).not.toHaveBeenCalled();
    expect(mockInputFocus).not.toHaveBeenCalled();
  });

  it("disables chat submit with tooltip while link restriction is active", async () => {
    const submitDrop = jest.fn(() => true);
    renderSubject({
      isDropMode: false,
      submitDrop,
      waveOverride: {
        ...wave,
        chat: {
          ...wave.chat,
          links_disabled: true,
        },
      },
      drop: {
        ...createStoredDrop(),
        parts: [
          {
            content: "https://example.com/article",
            quoted_drop: null,
            media: [],
          },
        ],
      },
    });

    const submitButton = screen.getByText("submit");

    expect(
      screen.getByText("Links are not allowed in this wave")
    ).toBeInTheDocument();
    expect(submitButton).toBeDisabled();
    expect(submitButton).toHaveAttribute(
      "title",
      "Links are not allowed in this wave"
    );

    await userEvent.click(submitButton);

    expect(mockRequestAuth).not.toHaveBeenCalled();
    expect(submitDrop).not.toHaveBeenCalled();
  });

  it("disables chat submit for non-allowed direct media links", async () => {
    const submitDrop = jest.fn(() => true);
    renderSubject({
      isDropMode: false,
      submitDrop,
      waveOverride: {
        ...wave,
        chat: {
          ...wave.chat,
          links_disabled: true,
        },
      },
      drop: {
        ...createStoredDrop(),
        parts: [
          {
            content: "https://example.com/image.jpg",
            quoted_drop: null,
            media: [],
          },
        ],
      },
    });

    const submitButton = screen.getByText("submit");

    expect(
      screen.getByText("Links are not allowed in this wave")
    ).toBeInTheDocument();
    expect(submitButton).toBeDisabled();

    await userEvent.click(submitButton);

    expect(mockRequestAuth).not.toHaveBeenCalled();
    expect(submitDrop).not.toHaveBeenCalled();
  });

  it("does not disable chat submit for allowed CloudFront links", async () => {
    const submitDrop = jest.fn(() => true);
    renderSubject({
      isDropMode: false,
      submitDrop,
      waveOverride: {
        ...wave,
        chat: {
          ...wave.chat,
          links_disabled: true,
        },
      },
      drop: {
        ...createStoredDrop(),
        parts: [
          {
            content: "https://d3lqz0a4bldqgf.cloudfront.net/drops/asset.mp4",
            quoted_drop: null,
            media: [],
          },
        ],
      },
    });

    const submitButton = screen.getByText("submit");

    expect(
      screen.queryByText("Links are not allowed in this wave")
    ).not.toBeInTheDocument();
    expect(submitButton).not.toBeDisabled();

    await userEvent.click(submitButton);

    await waitFor(() => expect(submitDrop).toHaveBeenCalledTimes(1));
    expect(submitDrop.mock.calls[0]?.[0].drop.drop_type).toBe(ApiDropType.Chat);
  });

  it("does not disable chat submit for allowed Tenor links", async () => {
    const submitDrop = jest.fn(() => true);
    renderSubject({
      isDropMode: false,
      submitDrop,
      waveOverride: {
        ...wave,
        chat: {
          ...wave.chat,
          links_disabled: true,
        },
      },
      drop: {
        ...createStoredDrop(),
        parts: [
          {
            content: "https://media.tenor.com/abc/tenor.mp4",
            quoted_drop: null,
            media: [],
          },
        ],
      },
    });

    const submitButton = screen.getByText("submit");

    expect(
      screen.queryByText("Links are not allowed in this wave")
    ).not.toBeInTheDocument();
    expect(submitButton).not.toBeDisabled();

    await userEvent.click(submitButton);

    await waitFor(() => expect(submitDrop).toHaveBeenCalledTimes(1));
    expect(submitDrop.mock.calls[0]?.[0].drop.drop_type).toBe(ApiDropType.Chat);
  });

  it("does not block participatory submit with a link", async () => {
    const submitDrop = jest.fn(() => true);
    renderSubject({
      isDropMode: true,
      submitDrop,
      waveOverride: {
        ...wave,
        chat: {
          ...wave.chat,
          links_disabled: true,
        },
      },
      drop: {
        ...createStoredDrop(),
        parts: [
          {
            content: "https://example.com/article",
            quoted_drop: null,
            media: [],
          },
        ],
      },
    });

    await userEvent.click(screen.getByText("submit"));

    expect(
      screen.queryByText("Links are not allowed in this wave")
    ).not.toBeInTheDocument();
    await waitFor(() => expect(submitDrop).toHaveBeenCalledTimes(1));
    expect(submitDrop.mock.calls[0]?.[0].drop.drop_type).toBe(
      ApiDropType.Participatory
    );
  });

  it("does not refocus after an accepted participatory submit", async () => {
    const { submitDrop } = renderSubject({ isDropMode: true });

    await userEvent.click(screen.getByText("submit"));

    await waitFor(() => expect(submitDrop).toHaveBeenCalledTimes(1));
    expect(submitDrop.mock.calls[0]?.[0].drop.drop_type).toBe(
      ApiDropType.Participatory
    );
    await waitFor(() => expect(mockInputClear).toHaveBeenCalled());
    expect(mockInputFocus).not.toHaveBeenCalled();
  });

  const replyTarget = {
    action: ActiveDropAction.REPLY,
    drop: { id: "parent-drop", wave: { id: "wave-1" }, parts: [] },
    partId: 1,
  } as unknown as ActiveDropState;

  it("keeps the draft and its reply when the user won't turn on signed posts before sending", async () => {
    mockReadyToSend.mockResolvedValueOnce(false);
    const onCancelReplyQuote = jest.fn();
    const { submitDrop } = renderSubject({
      activeDrop: replyTarget,
      onCancelReplyQuote,
    });

    await userEvent.click(screen.getByRole("button", { name: "submit" }));

    await waitFor(() => expect(mockReadyToSend).toHaveBeenCalled());
    expect(submitDrop).not.toHaveBeenCalled();
    expect(mockInputClear).not.toHaveBeenCalled();
    expect(mockSetDrop).not.toHaveBeenCalled();
    // The reply stays: nothing cancels it.
    expect(onCancelReplyQuote).not.toHaveBeenCalled();
  });

  it("brings the draft and its reply back when a send is cancelled at a signing prompt", async () => {
    const submitDrop = jest.fn(() => true);
    const onRestoreReplyTarget = jest.fn();
    // The parent's draft state, which the composer clears and restores.
    function Subject() {
      const [drop, setDrop] =
        React.useState<React.ComponentProps<typeof CreateDropContent>["drop"]>(
          createStoredDrop()
        );
      return (
        <ReactQueryWrapperContext.Provider
          value={{ addOptimisticDrop: mockAddOptimisticDrop } as any}
        >
          <CreateDropContent
            activeDrop={replyTarget}
            onCancelReplyQuote={jest.fn()}
            onRestoreReplyTarget={onRestoreReplyTarget}
            wave={wave}
            drop={drop}
            isStormMode={false}
            isDropMode={false}
            dropId={null}
            setDrop={setDrop}
            setIsStormMode={mockSetIsStormMode}
            onDropModeChange={mockOnDropModeChange}
            onSwitchToDropModeWithUrl={jest.fn()}
            submitDrop={submitDrop}
            dropModeToggleExitLabel={null}
            canExitDropMode={true}
            isChatBlockedBySlowMode={false}
            submissionExperience={WaveSubmissionExperience.DEFAULT}
          />
        </ReactQueryWrapperContext.Provider>
      );
    }
    render(<Subject />);
    const submitButton = screen.getByRole("button", { name: "submit" });
    await userEvent.click(submitButton);
    await waitFor(() => expect(mockInputClear).toHaveBeenCalled());

    const body = (submitDrop.mock.calls[0] as any[])[0];
    let handled: unknown;
    act(() => {
      handled = body.onError(new SignedWriteCancelledError());
    });

    // The post wasn't sent; the composer has it again and no error shows.
    expect(handled).toBe(true);
    expect(mockInputSetMarkdown).toHaveBeenCalledWith("queued part");
    expect(onRestoreReplyTarget).toHaveBeenCalledWith(replyTarget);
    expect(mockSetToast).not.toHaveBeenCalled();
  });
});
