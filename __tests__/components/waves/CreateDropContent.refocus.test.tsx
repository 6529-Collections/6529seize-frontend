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
import type { DropMutationBody } from "@/components/waves/create-drop-content/drop-submission.types";
import { ApiDropType } from "@/generated/models/ApiDropType";
import { ApiWaveType } from "@/generated/models/ApiWaveType";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import { WaveSubmissionExperience } from "@/helpers/waves/wave-submission-experience.helpers";
import {
  ActiveDropAction,
  type ActiveDropState,
} from "@/types/dropInteractionTypes";

const mockInputFocus = jest.fn();
const mockInputBlur = jest.fn();
const mockInputClear = jest.fn();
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
        expandMentionAliases: async () => ({
          completed: true,
          editorState: undefined,
        }),
        focus: mockInputFocus,
        blur: mockInputBlur,
        setMarkdown: jest.fn(),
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

const mockSignDrop = jest.fn(async () => ({
  success: true,
  signature: "0xabc",
}));
jest.mock("@/hooks/drops/useDropSignature", () => ({
  useDropSignature: jest.fn(() => ({
    signDrop: mockSignDrop,
  })),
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
const CATCHING_UP =
  "The 6529 Network connection is catching up, so nothing was signed. Try again once it has caught up.";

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
}: {
  readonly isDropMode?: boolean;
  readonly isChatBlockedBySlowMode?: boolean;
  readonly drop?: any;
  readonly waveOverride?: any;
  readonly submitDrop?: jest.Mock;
  readonly activeDrop?: ActiveDropState | null;
} = {}) => {
  const subject = (currentDrop: typeof drop) => (
    <ReactQueryWrapperContext.Provider
      value={{ addOptimisticDrop: mockAddOptimisticDrop } as any}
    >
      <CreateDropContent
        activeDrop={activeDrop}
        onCancelReplyQuote={jest.fn()}
        wave={waveOverride}
        drop={currentDrop}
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
  const view = render(subject(drop));

  return {
    submitDrop,
    // The parent's draft after it applies setDrop.
    rerenderWithDrop: (next: typeof drop) => view.rerender(subject(next)),
    unmount: view.unmount,
  };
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

  describe("a signed entry in a wave on the 6529 Network", () => {
    beforeEach(() => {
      mockGetReadiness.mockReset();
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
      renderSubject({
        isDropMode: true,
        submitDrop,
        waveOverride: signedWave(terms),
      });
      await userEvent.click(screen.getByText("submit"));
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
        const submitDrop = jest.fn(() => true);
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
      const submitDrop = jest.fn(() => true);
      await submit(submitDrop, null);

      await waitFor(() => expect(submitDrop).toHaveBeenCalledTimes(1));
      expect(mockSignDrop).toHaveBeenCalledTimes(1);
      expect(mockGetReadiness.mock.invocationCallOrder[0]).toBeLessThan(
        mockSignDrop.mock.invocationCallOrder[0]!
      );
      expect(submitDrop).toHaveBeenCalledWith(
        expect.objectContaining({
          drop: expect.objectContaining({ signature: "0xabc" }),
        })
      );
      expect(mockSetToast).not.toHaveBeenCalled();
    });

    it("checks the gateway before the terms dialog opens", async () => {
      mockChainWaves = true;
      mockGetReadiness.mockResolvedValue({ ready: true });
      const showTerms = jest.fn((event: Event) => {
        (
          event as CustomEvent<{
            readonly onComplete: (result: {
              success: boolean;
              signature?: string;
            }) => void;
          }>
        ).detail.onComplete({ success: true, signature: "0xdef" });
      });
      document.addEventListener("showTermsModal", showTerms);
      const submitDrop = jest.fn(() => true);
      await submit(submitDrop, "Sign these terms.");

      await waitFor(() => expect(submitDrop).toHaveBeenCalledTimes(1));
      document.removeEventListener("showTermsModal", showTerms);
      expect(showTerms).toHaveBeenCalledTimes(1);
      expect(mockGetReadiness.mock.invocationCallOrder[0]).toBeLessThan(
        showTerms.mock.invocationCallOrder[0]!
      );
      expect(submitDrop).toHaveBeenCalledWith(
        expect.objectContaining({
          drop: expect.objectContaining({ signature: "0xdef" }),
        })
      );
    });

    it("reads nothing in a wave whose writes stay on 6529.io", async () => {
      const submitDrop = jest.fn(() => true);
      await submit(submitDrop, null);

      await waitFor(() => expect(submitDrop).toHaveBeenCalledTimes(1));
      expect(mockGetReadiness).not.toHaveBeenCalled();
      expect(mockSignDrop).toHaveBeenCalledTimes(1);
    });
  });

  describe("a reply whose message is gone", () => {
    const replyTarget: ActiveDropState = {
      action: ActiveDropAction.REPLY,
      drop: { id: "parent" } as ApiDrop,
      partId: 1,
    };
    const replyGone = new Error("Invalid reply. Drop parent/1 doesn't exist");

    /** Sends a reply, and the parent clears the composer's draft. */
    const sendReply = async () => {
      const subject = renderSubject({ activeDrop: replyTarget });
      fireEvent.keyDown(screen.getByTestId("input"), { key: "Enter" });
      await waitFor(() => expect(subject.submitDrop).toHaveBeenCalledTimes(1));
      await waitFor(() => expect(mockSetDrop).toHaveBeenCalledWith(null));
      subject.rerenderWithDrop(null);
      const body = subject.submitDrop.mock.calls[0]?.[0] as DropMutationBody;
      expect(body.drop.reply_to).toEqual({
        drop_id: "parent",
        drop_part_id: 1,
      });
      return { ...subject, body };
    };

    it("reports that it put the draft back when the composer is empty", async () => {
      const { body } = await sendReply();
      const draftRestored = jest.fn();

      act(() => {
        body.onError?.(replyGone, { draftRestored });
      });

      expect(draftRestored).toHaveBeenCalledTimes(1);
    });

    it("reports no restore when the composer holds a new draft", async () => {
      const { body, rerenderWithDrop } = await sendReply();
      rerenderWithDrop(createStoredDrop());
      const draftRestored = jest.fn();

      act(() => {
        body.onError?.(replyGone, { draftRestored });
      });

      expect(draftRestored).not.toHaveBeenCalled();
    });

    it("reports no restore once the composer has unmounted", async () => {
      const { body, unmount } = await sendReply();
      unmount();
      const draftRestored = jest.fn();

      act(() => {
        body.onError?.(replyGone, { draftRestored });
      });

      expect(draftRestored).not.toHaveBeenCalled();
    });
  });
});
