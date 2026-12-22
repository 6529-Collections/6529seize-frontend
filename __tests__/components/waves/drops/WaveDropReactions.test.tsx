import WaveDropReactions from "@/components/waves/drops/WaveDropReactions";
import { useAuth } from "@/components/auth/Auth";
import { saveLanguagePreference } from "@/i18n/languagePreference";
import { t } from "@/i18n/messages";
import { QueryKey as AppQueryKey } from "@/components/react-query-wrapper/ReactQueryWrapper";
import { useEmoji } from "@/contexts/EmojiContext";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import { DropSize } from "@/helpers/waves/drop.helpers";
import { ChatRestriction } from "@/hooks/useDropPriviledges";
import * as commonApi from "@/services/api/common-api";
import { __resetDropReactionMonitoringForTests } from "@/utils/monitoring/dropReactionMonitoring";
import { __resetDropReactionAuthRecoveryForTests } from "@/hooks/drops/useDropReactionAuthRecovery";
import {
  __resetDropReactionRequestQueueForTests,
  DropReactionRequestTimeoutError,
} from "@/helpers/reactions/dropReactionRequestQueue";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import React from "react";
import { useQuery } from "@tanstack/react-query";

const mockQueryCacheFindAll = jest.fn(() => []);
const mockSetQueryData = jest.fn();

jest.mock("@/contexts/wave/MyStreamContext", () => ({
  useMyStreamActions: jest.fn(() => ({
    applyOptimisticDropUpdate: jest.fn(() => ({ rollback: jest.fn() })),
  })),
}));

jest.mock("@/contexts/EmojiContext", () => ({
  useEmoji: jest.fn(),
}));

jest.mock("@/components/auth/Auth", () => ({
  useAuth: jest.fn(),
}));

jest.mock("@/helpers/Helpers", () => ({
  formatLargeNumber: (num: number) => `${num}`,
}));

jest.mock("@/services/api/common-api", () => ({
  commonApiPost: jest.fn(),
  commonApiDelete: jest.fn(),
}));

jest.mock("@/services/api/drop-api", () => ({
  fetchDropByIdBatched: jest.fn().mockResolvedValue(null),
}));

jest.mock(
  "@/components/react-query-wrapper/utils/updateAttachmentInCachedDrops",
  () => ({
    updateDropInCachedDrops: jest.fn(),
  })
);

jest.mock("@tanstack/react-query", () => ({
  useQuery: jest.fn(() => ({ data: undefined, isLoading: false })),
  useQueryClient: jest.fn(() => ({
    getQueryCache: jest.fn(() => ({ findAll: mockQueryCacheFindAll })),
    setQueryData: mockSetQueryData,
    setQueriesData: jest.fn(),
  })),
}));

jest.mock("@sentry/nextjs", () => ({
  __esModule: true,
  addBreadcrumb: jest.fn(),
  withScope: jest.fn((callback: (scope: any) => void) => {
    const scope = {
      setLevel: jest.fn(),
      setFingerprint: jest.fn(),
      setTag: jest.fn(),
      setExtras: jest.fn(),
    };
    callback(scope);
  }),
  captureException: jest.fn(),
}));

jest.mock("@/services/websocket/useWebSocketMessage", () => ({
  useWebsocketStatus: jest.fn(() => "connected"),
}));

jest.mock("@/hooks/useIsTouchDevice", () => ({
  __esModule: true,
  default: jest.fn(() => false),
}));

jest.mock("@/hooks/useLongPressInteraction", () => ({
  __esModule: true,
  default: jest.fn(() => ({
    longPressTriggered: false,
    touchHandlers: {
      onTouchStart: jest.fn(),
      onTouchMove: jest.fn(),
      onTouchEnd: jest.fn(),
      onTouchCancel: jest.fn(),
    },
  })),
}));

const mockUseEmoji = useEmoji as jest.Mock;
const mockUseAuth = useAuth as jest.Mock;
const { fetchDropByIdBatched } = require("@/services/api/drop-api");
const setToastMock = jest.fn();
const mockGetEligibility = jest.fn();
const mockUpdateEligibility = jest.fn();
const requestAuthMock = jest.fn(async () => ({ success: true }));

jest.mock("@/contexts/wave/WaveEligibilityContext", () => ({
  useWaveEligibility: jest.fn(() => ({
    getEligibility: mockGetEligibility,
    updateEligibility: mockUpdateEligibility,
  })),
}));
const createStructuredReactionError = ({
  body,
  headers,
  message = "technical error",
  status,
  statusText,
}: {
  body?: unknown;
  headers?: unknown;
  message?: string;
  status?: number;
  statusText?: string;
}): Error & {
  headers?: unknown;
  status?: number;
  response: {
    body?: unknown;
    headers?: unknown;
    status?: number;
    statusText?: string;
  };
} =>
  Object.assign(new Error(message), {
    ...(headers !== undefined ? { headers } : {}),
    ...(status !== undefined ? { status } : {}),
    response: {
      ...(body !== undefined ? { body } : {}),
      ...(headers !== undefined ? { headers } : {}),
      ...(status !== undefined ? { status } : {}),
      ...(statusText !== undefined ? { statusText } : {}),
    },
  });

type NativeEmojiMock = { skins: Array<{ native: string }> };

const createEmojiContextValue = (
  emojiMap: Array<{
    category: string;
    emojis: Array<{ id: string; skins: Array<{ src: string }> }>;
  }> = [],
  findNativeEmoji: (id: string) => NativeEmojiMock | null = () => null
) => ({
  emojiMap,
  emojiData: {},
  loading: false,
  categories: [],
  categoryIcons: {},
  findNativeEmoji,
  findCustomEmoji: (id: string) => {
    const normalized = id.replaceAll(":", "");
    for (const category of emojiMap) {
      const found = category.emojis.find((emoji) => emoji.id === normalized);
      if (found) {
        return found;
      }
    }
    return null;
  },
  loadCustomEmojis: jest.fn(() => Promise.resolve(emojiMap)),
  loadNativeEmojis: jest.fn(() => Promise.resolve({})),
  loadEmojiData: jest.fn(() => Promise.resolve()),
});

const createMockDrop = (overrides: Record<string, unknown> = {}) => ({
  id: "test-drop",
  wave: { id: "test-wave", authenticated_user_eligible_to_chat: true },
  reactions: [],
  ...overrides,
});

type MockNotificationQuery = {
  readonly queryKey: readonly unknown[];
  state: {
    data: unknown;
  };
};

const createDeferred = <T,>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((promiseResolve, promiseReject) => {
    resolve = promiseResolve;
    reject = promiseReject;
  });

  return { promise, resolve, reject };
};

describe("WaveDropReactions", () => {
  it("disables hidden details after a local last-reaction removal with unchanged parent data", async () => {
    mockUseEmoji.mockReturnValue(
      createEmojiContextValue([], () => ({ skins: [{ native: "👍" }] }))
    );
    const drop = createMockDrop({
      reactions: [
        {
          reaction: ":+1:",
          count: 1,
          profiles: [{ id: "profile-1", handle: "alice" }],
        },
      ],
      context_profile_context: { reaction: ":+1:" },
    }) as unknown as ApiDrop;
    const detailQuery = () =>
      jest
        .mocked(useQuery)
        .mock.calls.findLast(
          ([options]) => options.queryKey[0] === AppQueryKey.DROP_REACTIONS
        )?.[0];
    render(<WaveDropReactions drop={drop} />);
    const chip = screen.getByRole("button");
    fireEvent.mouseOver(chip);
    await waitFor(() => expect(detailQuery()?.enabled).toBe(true));

    fireEvent.click(chip);
    await waitFor(() => expect(chip).not.toBeInTheDocument());
    expect(drop.reactions[0]).toMatchObject({ count: 1 });
    await waitFor(() => expect(detailQuery()?.enabled).toBe(false));
  });
  it("keeps a stable chip synchronized with externally updated count and selection", async () => {
    mockUseEmoji.mockReturnValue(
      createEmojiContextValue([
        {
          category: "people",
          emojis: [{ id: "gm", skins: [{ src: "/gm.png" }] }],
        },
      ])
    );
    const drop = createMockDrop({
      reactions: [
        {
          reaction: ":gm:",
          count: 1,
          profiles: [{ id: "other", handle: "other" }],
        },
      ],
      context_profile_context: { reaction: null },
    }) as unknown as ApiDrop;
    const { rerender } = render(<WaveDropReactions drop={drop} />);
    const originalButton = screen.getAllByRole("button")[0]!;
    expect(originalButton).toHaveAttribute("aria-pressed", "false");
    const updatedReaction = { ...drop.reactions[0]!, count: 3 };
    rerender(
      <WaveDropReactions
        drop={{
          ...drop,
          context_profile_context: {
            ...drop.context_profile_context!,
            reaction: ":gm:",
          },
          reactions: [updatedReaction],
        }}
      />
    );
    await waitFor(() => expect(originalButton).toHaveTextContent("3"));
    expect(originalButton).toHaveClass("tw-border-primary-500");
    expect(originalButton).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("3")).toHaveClass("tw-underline");
    expect(screen.getAllByRole("button")[0]).toBe(originalButton);
    rerender(<WaveDropReactions drop={drop} />);
    await waitFor(() => expect(originalButton).toHaveTextContent("1"));
    expect(originalButton).not.toHaveClass("tw-border-primary-500");
    expect(originalButton).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText("1")).not.toHaveClass("tw-underline");
  });
  describe.each([
    ["timeout", () => new DropReactionRequestTimeoutError()],
    ["network", () => new TypeError("Failed to fetch")],
    [
      "response transfer",
      () => new Error("Failed to parse response as JSON: Network error"),
    ],
  ])("uncertain %s outcome", (_kind, createError) => {
    it.each([null, ":wave:", ":gm:"])(
      "reconciles a saved chip reaction after an uncertain response (previous %s)",
      async (previous) => {
        mockUseEmoji.mockReturnValue(
          createEmojiContextValue(
            [
              {
                category: "people",
                emojis: [{ id: "gm", skins: [{ src: "/gm.png" }] }],
              },
            ],
            () => null
          )
        );
        const rollback = jest.fn();
        getMyStreamMock().mockReturnValue({
          applyOptimisticDropUpdate: jest.fn(() => ({ rollback })),
        });
        const drop = createMockDrop({
          reactions: [
            {
              reaction: ":gm:",
              profiles: [{ id: "another", handle: "another" }],
            },
          ],
          context_profile_context: { reaction: previous },
        });
        const intended = previous === ":gm:" ? null : ":gm:";
        const request =
          intended === null
            ? jest.mocked(commonApi.commonApiDelete)
            : jest.mocked(commonApi.commonApiPost);
        request.mockRejectedValueOnce(createError());
        (fetchDropByIdBatched as jest.Mock).mockResolvedValue({
          ...drop,
          context_profile_context: { reaction: intended },
          reactions: [
            {
              reaction: ":gm:",
              profiles: [],
              count: intended === null ? 1 : 2,
            },
          ],
        });
        render(<WaveDropReactions drop={drop as unknown as ApiDrop} />);
        const button = screen.getAllByRole("button")[0]!;
        await act(async () => {
          fireEvent.click(button);
        });
        expect(setToastMock).not.toHaveBeenCalled();
        expect(rollback).not.toHaveBeenCalled();
        expect(request).toHaveBeenCalledTimes(1);
        const reconciledButton = screen.getAllByRole("button")[0]!;
        expect(reconciledButton).toHaveTextContent(
          intended === null ? "1" : "2"
        );
        if (intended === null)
          expect(reconciledButton).not.toHaveClass("tw-border-primary-500");
        else expect(reconciledButton).toHaveClass("tw-border-primary-500");
      }
    );
  });
  it("keeps an unconfirmed network outcome bounded without rolling back or replaying the chip", async () => {
    jest.useFakeTimers();
    try {
      mockUseEmoji.mockReturnValue(
        createEmojiContextValue([], () => ({ skins: [{ native: "👍" }] }))
      );
      const rollback = jest.fn();
      getMyStreamMock().mockReturnValue({
        applyOptimisticDropUpdate: jest.fn(() => ({ rollback })),
      });
      jest
        .mocked(commonApi.commonApiPost)
        .mockRejectedValueOnce(new TypeError("Failed to fetch"));
      (fetchDropByIdBatched as jest.Mock).mockRejectedValue(
        new Error("Offline")
      );
      const drop = createMockDrop({
        reactions: [
          { reaction: ":gm:", profiles: [{ id: "other", handle: "other" }] },
        ],
        context_profile_context: { reaction: null },
      }) as unknown as ApiDrop;
      render(<WaveDropReactions drop={drop} />);
      await act(async () => {
        fireEvent.click(screen.getAllByRole("button")[0]!);
        await jest.advanceTimersByTimeAsync(9_000);
      });
      expect(setToastMock).toHaveBeenCalledWith({
        title:
          "Could not confirm your reaction. Refresh to check before trying again.",
        type: "warning",
        autoClose: 8_000,
      });
      expect(rollback).not.toHaveBeenCalled();
      expect(commonApi.commonApiPost).toHaveBeenCalledTimes(1);
      expect(fetchDropByIdBatched).toHaveBeenCalledTimes(3);
    } finally {
      jest.useRealTimers();
    }
  });

  it.each([true, false])(
    "keeps failure feedback scoped to the containing drop when its last chip disappears (drop visible: %s)",
    async (visible) => {
      mockUseEmoji.mockReturnValue(
        createEmojiContextValue(
          [
            {
              category: "people",
              emojis: [{ id: "gm", skins: [{ src: "/gm.png" }] }],
            },
          ],
          () => null
        )
      );
      const request = createDeferred<void>();
      jest
        .mocked(commonApi.commonApiDelete)
        .mockReturnValueOnce(request.promise);
      const rollback = jest.fn();
      getMyStreamMock().mockReturnValue({
        applyOptimisticDropUpdate: jest.fn(() => ({ rollback })),
      });
      const drop = createMockDrop({
        context_profile_context: { reaction: ":gm:" },
        reactions: [
          {
            reaction: ":gm:",
            profiles: [{ id: "profile-1", handle: "alice" }],
          },
        ],
      }) as unknown as ApiDrop;
      const { rerender, unmount } = render(<WaveDropReactions drop={drop} />);
      fireEvent.click(screen.getAllByRole("button")[0]!);
      if (visible)
        rerender(<WaveDropReactions drop={{ ...drop, reactions: [] }} />);
      else unmount();
      await act(async () => {
        request.reject(new Error("Reaction unavailable"));
      });
      expect(rollback).toHaveBeenCalledTimes(1);
      if (visible)
        expect(setToastMock).toHaveBeenCalledWith({
          message: "Reaction unavailable",
          type: "error",
        });
      else expect(setToastMock).not.toHaveBeenCalled();
    }
  );
  const getMyStreamMock = () =>
    (
      require("@/contexts/wave/MyStreamContext") as {
        useMyStreamActions: jest.Mock;
      }
    ).useMyStreamActions;

  beforeEach(() => {
    // Reset call history without removing default implementations
    jest.clearAllMocks();
    __resetDropReactionMonitoringForTests();
    __resetDropReactionAuthRecoveryForTests();
    __resetDropReactionRequestQueueForTests();
    requestAuthMock.mockResolvedValue({ success: true });
    mockQueryCacheFindAll.mockReset();
    mockQueryCacheFindAll.mockReturnValue([]);
    mockSetQueryData.mockReset();
    mockGetEligibility.mockReturnValue(null);
    mockUseAuth.mockReturnValue({
      isAuthenticated: true,
      isDirectProfileSession: true,
      fetchingProfile: false,
      connectedProfile: { id: "profile-1", handle: "alice" },
      activeProfileProxy: null,
      requestAuth: requestAuthMock,
      setToast: setToastMock,
    });
    getMyStreamMock().mockReturnValue({
      applyOptimisticDropUpdate: jest.fn(() => ({ rollback: jest.fn() })),
    });
    (fetchDropByIdBatched as jest.Mock).mockResolvedValue(null);
  });

  it("renders multiple WaveDropReaction buttons", () => {
    mockUseEmoji.mockReturnValue(
      createEmojiContextValue(
        [
          {
            category: "people",
            emojis: [{ id: "gm", skins: [{ src: "/gm.png" }] }],
          },
          {
            category: "people",
            emojis: [{ id: "gm1", skins: [{ src: "/gm1.png" }] }],
          },
        ],
        (id: string) =>
          id === "nonexistent" ? { skins: [{ native: "😊" }] } : null
      )
    );

    render(
      <WaveDropReactions
        drop={
          createMockDrop({
            reactions: [
              {
                reaction: ":gm:",
                profiles: [{ handle: "test-handle-1", id: "1" }],
              },
              {
                reaction: ":gm1:",
                profiles: [{ handle: "test-handle-2", id: "2" }],
              },
            ],
          }) as any
        }
      />
    );

    // Check that buttons render (should match emojiList length)
    const buttons = screen.getAllByRole("button");
    expect(buttons).toHaveLength(2);
  });

  it("renders with emoji image when emoji found", () => {
    mockUseEmoji.mockReturnValue(
      createEmojiContextValue(
        [
          {
            category: "people",
            emojis: [{ id: "gm", skins: [{ src: "/gm.png" }] }],
          },
        ],
        () => null
      )
    );

    render(
      <WaveDropReactions
        drop={
          createMockDrop({
            reactions: [
              {
                reaction: ":gm:",
                profiles: [{ handle: "test-handle-1", id: "1" }],
              },
            ],
          }) as any
        }
      />
    );
    const img = screen
      .getAllByRole("img")
      .find((el) => el.getAttribute("src")?.includes("gm.png"));
    expect(img).toBeInTheDocument();
  });

  it("renders with native emoji when not found in emojiMap", () => {
    mockUseEmoji.mockReturnValue(
      createEmojiContextValue([], (id: string) =>
        id === "grinning" ? { skins: [{ native: "😊" }] } : null
      )
    );

    render(
      <WaveDropReactions
        drop={
          createMockDrop({
            reactions: [
              {
                reaction: ":grinning:",
                profiles: [{ handle: "test-handle-1", id: "1" }],
              },
            ],
          }) as any
        }
      />
    );
    const span = screen.getAllByText("😊")[0];
    expect(span).toBeInTheDocument();
  });

  it("returns null if no emoji found", () => {
    mockUseEmoji.mockReturnValue(createEmojiContextValue());

    render(<WaveDropReactions drop={createMockDrop() as any} />);
    // Since no emoji is found, these buttons will render nothing
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("toggles count and selected state on button click", async () => {
    mockUseEmoji.mockReturnValue(
      createEmojiContextValue(
        [
          {
            category: "people",
            emojis: [{ id: "gm", skins: [{ src: "/gm.png" }] }],
          },
        ],
        () => null
      )
    );

    (commonApi.commonApiPost as jest.Mock).mockResolvedValue({
      id: "test-drop",
    });
    (commonApi.commonApiDelete as jest.Mock).mockResolvedValue({
      id: "test-drop",
    });

    render(
      <WaveDropReactions
        drop={
          createMockDrop({
            reactions: [
              {
                reaction: ":gm:",
                profiles: [
                  { handle: "test-handle-1", id: "1" },
                  { handle: "test-handle-2", id: "2" },
                ],
              },
            ],
          }) as any
        }
      />
    );
    const button = screen.getAllByRole("button")[0];

    // Initial count text should match initialCount from emojiList
    expect(button).toHaveTextContent("2");

    // Click button to increment
    fireEvent.click(button);
    await waitFor(() => {
      expect(button).toHaveTextContent("3");
    });
    expect(commonApi.commonApiPost).toHaveBeenCalledWith({
      endpoint: "drops/test-drop/reaction",
      body: { reaction: ":gm:" },
      errorMode: "structured",
      signal: expect.any(AbortSignal),
    });

    // Click button again to decrement
    fireEvent.click(button);
    await waitFor(() => {
      expect(button).toHaveTextContent("2");
    });
    expect(commonApi.commonApiDelete).toHaveBeenCalledWith({
      endpoint: "drops/test-drop/reaction",
      errorMode: "structured",
      signal: expect.any(AbortSignal),
    });
  });

  it("disables reaction chips when chat and reactions are disabled for the wave", () => {
    mockGetEligibility.mockReturnValue({
      authenticated_user_eligible_to_chat: false,
      authenticated_user_chat_restriction: ChatRestriction.DISABLED,
    });
    mockUseEmoji.mockReturnValue(
      createEmojiContextValue(
        [
          {
            category: "people",
            emojis: [{ id: "gm", skins: [{ src: "/gm.png" }] }],
          },
        ],
        () => null
      )
    );

    render(
      <WaveDropReactions
        drop={
          createMockDrop({
            reactions: [
              {
                reaction: ":gm:",
                profiles: [{ handle: "test-handle-1", id: "1" }],
              },
            ],
          }) as any
        }
      />
    );

    const button = screen.getByRole("button");
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(commonApi.commonApiPost).not.toHaveBeenCalled();
    expect(commonApi.commonApiDelete).not.toHaveBeenCalled();
  });

  it("keeps reaction chips enabled when the viewer lacks chat-group permission", async () => {
    mockGetEligibility.mockReturnValue({
      authenticated_user_eligible_to_chat: false,
      authenticated_user_chat_restriction: ChatRestriction.NO_PERMISSION,
    });
    mockUseEmoji.mockReturnValue(
      createEmojiContextValue(
        [
          {
            category: "people",
            emojis: [{ id: "gm", skins: [{ src: "/gm.png" }] }],
          },
        ],
        () => null
      )
    );
    (commonApi.commonApiPost as jest.Mock).mockResolvedValue({
      id: "test-drop",
    });

    render(
      <WaveDropReactions
        drop={
          createMockDrop({
            reactions: [
              {
                reaction: ":gm:",
                profiles: [{ handle: "test-handle-1", id: "1" }],
              },
            ],
          }) as any
        }
      />
    );

    const button = screen.getByRole("button");
    expect(button).toBeEnabled();
    fireEvent.click(button);
    await waitFor(() => {
      expect(commonApi.commonApiPost).toHaveBeenCalledTimes(1);
    });
  });

  it("updates cached notification drops when removing a chip reaction", async () => {
    mockUseEmoji.mockReturnValue(
      createEmojiContextValue(
        [
          {
            category: "people",
            emojis: [{ id: "gm", skins: [{ src: "/gm.png" }] }],
          },
        ],
        () => null
      )
    );

    const drop = createMockDrop({
      context_profile_context: { reaction: ":gm:" },
      reactions: [
        {
          reaction: ":gm:",
          count: 1,
          profiles: [{ handle: "alice", id: "profile-1" }],
        },
      ],
    }) as ApiDrop;
    const notificationQuery: MockNotificationQuery = {
      queryKey: [AppQueryKey.IDENTITY_NOTIFICATIONS, { identity: "alice" }],
      state: {
        data: {
          pages: [
            {
              notifications: [
                {
                  id: 1,
                  related_drops: [drop],
                },
              ],
            },
          ],
          pageParams: [null],
        },
      },
    };
    mockQueryCacheFindAll.mockImplementation(
      ({
        predicate,
      }: {
        readonly predicate: (query: MockNotificationQuery) => boolean;
      }) => [notificationQuery].filter((query) => predicate(query))
    );
    (commonApi.commonApiDelete as jest.Mock).mockResolvedValueOnce({});

    render(<WaveDropReactions drop={drop} />);

    fireEvent.click(screen.getByRole("button"));

    await waitFor(() => {
      expect(commonApi.commonApiDelete).toHaveBeenCalledWith({
        endpoint: "drops/test-drop/reaction",
        errorMode: "structured",
        signal: expect.any(AbortSignal),
      });
    });
    expect(mockSetQueryData).toHaveBeenCalledWith(
      notificationQuery.queryKey,
      expect.objectContaining({
        pages: [
          {
            notifications: [
              expect.objectContaining({
                related_drops: [
                  expect.objectContaining({
                    id: "test-drop",
                    context_profile_context: expect.objectContaining({
                      reaction: null,
                    }),
                    reactions: [],
                  }),
                ],
              }),
            ],
          },
        ],
      })
    );
  });

  it("shows the structured API error message when a chip reaction fails", async () => {
    mockUseEmoji.mockReturnValue(
      createEmojiContextValue(
        [
          {
            category: "people",
            emojis: [{ id: "gm", skins: [{ src: "/gm.png" }] }],
          },
        ],
        () => null
      )
    );

    (commonApi.commonApiPost as jest.Mock).mockRejectedValueOnce(
      createStructuredReactionError({
        body: JSON.stringify({ message: "Unauthorized" }),
        message: "unexpected raw error",
      })
    );

    render(
      <WaveDropReactions
        drop={
          createMockDrop({
            reactions: [
              {
                reaction: ":gm:",
                profiles: [{ handle: "test-handle-1", id: "1" }],
              },
            ],
          }) as any
        }
      />
    );

    fireEvent.click(screen.getAllByRole("button")[0]);

    await waitFor(() => {
      expect(setToastMock).toHaveBeenCalledWith({
        message: "Unauthorized",
        type: "error",
      });
    });
    expect(requestAuthMock).not.toHaveBeenCalled();
  });

  it("marks chat and reactions disabled after the exact backend 403", async () => {
    mockUseEmoji.mockReturnValue(
      createEmojiContextValue(
        [
          {
            category: "people",
            emojis: [{ id: "gm", skins: [{ src: "/gm.png" }] }],
          },
        ],
        () => null
      )
    );
    (commonApi.commonApiPost as jest.Mock).mockRejectedValueOnce(
      createStructuredReactionError({
        body: JSON.stringify({
          error: "Chatting and reacting is not enabled in this wave",
        }),
        message: "Chatting and reacting is not enabled in this wave",
        status: 403,
      })
    );

    render(
      <WaveDropReactions
        drop={
          createMockDrop({
            reactions: [
              {
                reaction: ":gm:",
                profiles: [{ handle: "test-handle-1", id: "1" }],
              },
            ],
          }) as any
        }
      />
    );

    fireEvent.click(screen.getByRole("button"));

    await waitFor(() => {
      expect(mockUpdateEligibility).toHaveBeenCalledWith("test-wave", {
        authenticated_user_eligible_to_chat: false,
        authenticated_user_chat_restriction: ChatRestriction.DISABLED,
      });
    });
  });

  it("recovers after a raw 401 and sends another reaction only on an explicit retry", async () => {
    mockUseEmoji.mockReturnValue(
      createEmojiContextValue(
        [
          {
            category: "people",
            emojis: [{ id: "gm", skins: [{ src: "/gm.png" }] }],
          },
        ],
        () => null
      )
    );
    const recovery = createDeferred<{ success: boolean }>();
    requestAuthMock.mockReturnValueOnce(recovery.promise);
    (commonApi.commonApiPost as jest.Mock).mockRejectedValueOnce(
      createStructuredReactionError({
        body: "Unauthorized",
        headers: new Headers({ "Content-Type": "application/json" }),
        message: "Unauthorized",
        status: 401,
      })
    );

    render(
      <WaveDropReactions
        drop={
          createMockDrop({
            reactions: [
              {
                reaction: ":gm:",
                profiles: [{ handle: "test-handle-1", id: "1" }],
              },
            ],
          }) as any
        }
      />
    );

    const button = screen.getByRole("button");
    fireEvent.click(button);

    await waitFor(() => {
      expect(requestAuthMock).toHaveBeenCalledWith({
        serverRejected: true,
        expectedAuthStateFingerprint: expect.any(String),
      });
      expect(button).toBeDisabled();
    });
    expect(setToastMock).toHaveBeenCalledWith({
      message: "Unauthorized",
      type: "error",
    });
    fireEvent.click(button);
    expect(commonApi.commonApiPost).toHaveBeenCalledTimes(1);

    await act(async () => {
      recovery.resolve({ success: true });
      await recovery.promise;
    });

    await waitFor(() => expect(button).toBeEnabled());
    expect(commonApi.commonApiPost).toHaveBeenCalledTimes(1);
    expect(button).toHaveTextContent("1");
    expect(button).not.toHaveClass("tw-border-primary-500");

    (commonApi.commonApiPost as jest.Mock).mockResolvedValueOnce({});
    fireEvent.click(button);

    await waitFor(() => {
      expect(commonApi.commonApiPost).toHaveBeenCalledTimes(2);
      expect(button).toBeEnabled();
    });
    expect(commonApi.commonApiPost).toHaveBeenLastCalledWith({
      endpoint: "drops/test-drop/reaction",
      body: { reaction: ":gm:" },
      errorMode: "structured",
      signal: expect.any(AbortSignal),
    });
    expect(button).toHaveTextContent("2");
    expect(button).toHaveClass("tw-border-primary-500");
    expect(commonApi.commonApiDelete).not.toHaveBeenCalled();
    expect(requestAuthMock).toHaveBeenCalledTimes(1);
    expect(setToastMock).toHaveBeenCalledTimes(1);
  });

  it("shows rate-limit guidance and rolls back chip state after a 429", async () => {
    mockUseEmoji.mockReturnValue(
      createEmojiContextValue(
        [
          {
            category: "people",
            emojis: [{ id: "gm", skins: [{ src: "/gm.png" }] }],
          },
        ],
        () => null
      )
    );

    const request = createDeferred<unknown>();
    (commonApi.commonApiPost as jest.Mock).mockReturnValueOnce(request.promise);

    render(
      <WaveDropReactions
        drop={
          createMockDrop({
            reactions: [
              {
                reaction: ":gm:",
                count: 1,
                profiles: [{ handle: "test-handle-1", id: "1" }],
              },
            ],
          }) as any
        }
      />
    );

    const button = screen.getByRole("button");
    expect(button).toHaveTextContent("1");

    fireEvent.click(button);

    await waitFor(() => {
      expect(button).toHaveTextContent("2");
    });

    await act(async () => {
      request.reject(
        createStructuredReactionError({
          body: JSON.stringify({ error: "Rate limit exceeded" }),
          headers: new Headers({ "retry-after": "2" }),
          message: "Rate limit exceeded",
          status: 429,
          statusText: "Too Many Requests",
        })
      );
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(setToastMock).toHaveBeenCalledWith({
        message: "You are reacting too quickly. Try again in 2 seconds.",
        type: "error",
      });
    });
    expect(button).toHaveTextContent("1");
  });

  it("ignores a stale chip failure after a newer click", async () => {
    const firstRollback = jest.fn();
    const secondRollback = jest.fn();
    getMyStreamMock().mockReturnValue({
      applyOptimisticDropUpdate: jest
        .fn()
        .mockReturnValueOnce({ rollback: firstRollback })
        .mockReturnValueOnce({ rollback: secondRollback }),
    });
    mockUseEmoji.mockReturnValue(
      createEmojiContextValue(
        [
          {
            category: "people",
            emojis: [{ id: "gm", skins: [{ src: "/gm.png" }] }],
          },
        ],
        () => null
      )
    );

    const firstRequest = createDeferred<unknown>();
    const secondRequest = createDeferred<unknown>();
    (commonApi.commonApiPost as jest.Mock).mockReturnValueOnce(
      firstRequest.promise
    );
    (commonApi.commonApiDelete as jest.Mock).mockReturnValueOnce(
      secondRequest.promise
    );

    render(
      <WaveDropReactions
        drop={
          createMockDrop({
            reactions: [
              {
                reaction: ":gm:",
                profiles: [{ handle: "user1", id: "1" }],
              },
            ],
          }) as any
        }
      />
    );

    const button = screen.getByRole("button");
    expect(button).toHaveTextContent("1");

    fireEvent.click(button);
    await waitFor(() => {
      expect(button).toHaveTextContent("2");
    });

    fireEvent.click(button);
    await waitFor(() => {
      expect(button).toHaveTextContent("1");
    });
    expect(commonApi.commonApiDelete).not.toHaveBeenCalled();
    expect(firstRollback).not.toHaveBeenCalled();
    expect(secondRollback).not.toHaveBeenCalled();

    await act(async () => {
      firstRequest.reject(new Error("first request failed"));
      await Promise.resolve();
    });

    await waitFor(() =>
      expect(commonApi.commonApiDelete).toHaveBeenCalledTimes(1)
    );
    expect(button).toHaveTextContent("1");
    expect(setToastMock).not.toHaveBeenCalled();
    expect(firstRollback).not.toHaveBeenCalled();
    expect(secondRollback).not.toHaveBeenCalled();

    await act(async () => {
      secondRequest.reject(new Error("second request failed"));
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(button).toHaveTextContent("2");
    });
    expect(setToastMock).toHaveBeenCalledWith({
      message: "second request failed",
      type: "error",
    });
    expect(secondRollback).toHaveBeenCalledTimes(1);
    expect(fetchDropByIdBatched).toHaveBeenCalledWith("test-drop");
  });

  it("does not let a stale chip success clear the newer rollback", async () => {
    const firstRollback = jest.fn();
    const secondRollback = jest.fn();
    getMyStreamMock().mockReturnValue({
      applyOptimisticDropUpdate: jest
        .fn()
        .mockReturnValueOnce({ rollback: firstRollback })
        .mockReturnValueOnce({ rollback: secondRollback }),
    });
    mockUseEmoji.mockReturnValue(
      createEmojiContextValue(
        [
          {
            category: "people",
            emojis: [{ id: "gm", skins: [{ src: "/gm.png" }] }],
          },
        ],
        () => null
      )
    );

    const firstRequest = createDeferred<unknown>();
    const secondRequest = createDeferred<unknown>();
    (commonApi.commonApiPost as jest.Mock).mockReturnValueOnce(
      firstRequest.promise
    );
    (commonApi.commonApiDelete as jest.Mock).mockReturnValueOnce(
      secondRequest.promise
    );

    render(
      <WaveDropReactions
        drop={
          createMockDrop({
            reactions: [
              {
                reaction: ":gm:",
                profiles: [{ handle: "user1", id: "1" }],
              },
            ],
          }) as any
        }
      />
    );

    const button = screen.getByRole("button");
    fireEvent.click(button);
    await waitFor(() => {
      expect(button).toHaveTextContent("2");
    });

    fireEvent.click(button);
    await waitFor(() => {
      expect(button).toHaveTextContent("1");
    });

    await act(async () => {
      firstRequest.resolve({});
      await Promise.resolve();
    });

    expect(button).toHaveTextContent("1");
    expect(secondRollback).not.toHaveBeenCalled();

    await act(async () => {
      secondRequest.reject(new Error("second request failed"));
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(button).toHaveTextContent("2");
    });
    expect(secondRollback).toHaveBeenCalledTimes(1);
  });

  it("uses draft state when replacing one optimistic chip with another", async () => {
    let secondDraft: any = null;
    const applyOptimisticDropUpdate = jest.fn(({ update }) => {
      if (applyOptimisticDropUpdate.mock.calls.length === 2) {
        const draft = {
          id: "test-drop",
          wave: { id: "test-wave" },
          type: DropSize.FULL,
          stableKey: "test-drop",
          stableHash: "test-drop",
          context_profile_context: { reaction: ":gm:" },
          reactions: [
            {
              reaction: ":gm:",
              count: 2,
              profiles: [
                { id: "profile-1", handle: "alice" },
                { id: "profile-2", handle: "bob" },
              ],
            },
            {
              reaction: ":wave:",
              count: 1,
              profiles: [{ id: "profile-3", handle: "carol" }],
            },
          ],
        };
        update(draft);
        secondDraft = draft;
      }

      return { rollback: jest.fn() };
    });

    getMyStreamMock().mockReturnValue({ applyOptimisticDropUpdate });
    mockUseEmoji.mockReturnValue(
      createEmojiContextValue(
        [
          {
            category: "people",
            emojis: [
              { id: "gm", skins: [{ src: "/gm.png" }] },
              { id: "wave", skins: [{ src: "/wave.png" }] },
            ],
          },
        ],
        () => null
      )
    );

    const firstRequest = createDeferred<unknown>();
    const secondRequest = createDeferred<unknown>();
    (commonApi.commonApiPost as jest.Mock)
      .mockReturnValueOnce(firstRequest.promise)
      .mockReturnValueOnce(secondRequest.promise);

    render(
      <WaveDropReactions
        drop={
          createMockDrop({
            context_profile_context: { reaction: null },
            reactions: [
              {
                reaction: ":gm:",
                count: 1,
                profiles: [{ handle: "user1", id: "1" }],
              },
              {
                reaction: ":wave:",
                count: 1,
                profiles: [{ handle: "user2", id: "2" }],
              },
            ],
          }) as any
        }
      />
    );

    const buttons = screen.getAllByRole("button");
    fireEvent.click(buttons[0]!);
    fireEvent.click(buttons[1]!);

    await waitFor(() => {
      expect(applyOptimisticDropUpdate).toHaveBeenCalledTimes(2);
    });

    expect(secondDraft.context_profile_context.reaction).toBe(":wave:");
    const gmReaction = secondDraft.reactions.find(
      (item: any) => item.reaction === ":gm:"
    );
    const waveReaction = secondDraft.reactions.find(
      (item: any) => item.reaction === ":wave:"
    );
    expect(gmReaction.count).toBe(1);
    expect(
      gmReaction.profiles.some((profile: any) => profile.id === "profile-1")
    ).toBe(false);
    expect(waveReaction.count).toBe(2);
    expect(
      waveReaction.profiles.some((profile: any) => profile.id === "profile-1")
    ).toBe(true);

    expect(commonApi.commonApiPost).toHaveBeenCalledTimes(1);
    await act(async () => {
      firstRequest.resolve({});
      await firstRequest.promise;
    });
    await waitFor(() =>
      expect(commonApi.commonApiPost).toHaveBeenCalledTimes(2)
    );
    await act(async () => {
      secondRequest.resolve({});
      await secondRequest.promise;
    });
  });

  it("shows the safe status-text message when a chip reaction gets an empty structured response", async () => {
    mockUseEmoji.mockReturnValue(
      createEmojiContextValue(
        [
          {
            category: "people",
            emojis: [{ id: "gm", skins: [{ src: "/gm.png" }] }],
          },
        ],
        () => null
      )
    );

    (commonApi.commonApiPost as jest.Mock).mockRejectedValueOnce(
      createStructuredReactionError({
        body: "   ",
        message: "   ",
        status: 404,
        statusText: "Not Found",
      })
    );

    render(
      <WaveDropReactions
        drop={
          createMockDrop({
            reactions: [
              {
                reaction: ":gm:",
                profiles: [{ handle: "test-handle-1", id: "1" }],
              },
            ],
          }) as any
        }
      />
    );

    fireEvent.click(screen.getAllByRole("button")[0]);

    await waitFor(() => {
      expect(setToastMock).toHaveBeenCalledWith({
        message: "Not Found",
        type: "error",
      });
    });
  });

  it.each([
    ["disconnected", { connectedProfile: null }],
    ["unauthenticated", { isAuthenticated: false }],
    ["remaining proxy role", { isDirectProfileSession: false }],
    ["loading profile", { fetchingProfile: true }],
  ])("keeps counts readable without reacting when %s", (_state, overrides) => {
    mockUseAuth.mockReturnValue({
      ...mockUseAuth(),
      ...overrides,
    });
    mockUseEmoji.mockReturnValue(
      createEmojiContextValue(
        [
          {
            category: "people",
            emojis: [{ id: "gm", skins: [{ src: "/gm.png" }] }],
          },
        ],
        () => null
      )
    );

    render(
      <WaveDropReactions
        drop={
          createMockDrop({
            reactions: [
              {
                reaction: ":gm:",
                profiles: [
                  { handle: "user1", id: "1" },
                  { handle: "user2", id: "2" },
                  { handle: "user3", id: "3" },
                  { handle: "user4", id: "4" },
                ],
              },
            ],
          }) as any
        }
      />
    );

    const button = screen.getByRole("button");
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("data-tooltip-id", "reaction-test-drop-gm");
    expect(button).toHaveTextContent("4");

    fireEvent.click(button);

    expect(button).toHaveTextContent("4");
    expect(commonApi.commonApiPost).not.toHaveBeenCalled();
    expect(commonApi.commonApiDelete).not.toHaveBeenCalled();
    expect(screen.queryByText("Reactions")).not.toBeInTheDocument();
  });

  it("renders reaction pills as non-interactive in proxy mode", () => {
    mockUseAuth.mockReturnValue({
      isAuthenticated: true,
      isDirectProfileSession: true,
      fetchingProfile: false,
      connectedProfile: { id: "profile-1", handle: "alice" },
      activeProfileProxy: { id: "proxy-1" },
      setToast: setToastMock,
    });
    mockUseEmoji.mockReturnValue(
      createEmojiContextValue(
        [
          {
            category: "people",
            emojis: [{ id: "gm", skins: [{ src: "/gm.png" }] }],
          },
        ],
        () => null
      )
    );

    render(
      <WaveDropReactions
        drop={
          createMockDrop({
            reactions: [
              {
                reaction: ":gm:",
                profiles: [{ handle: "user1", id: "1" }],
              },
            ],
          }) as any
        }
      />
    );

    const button = screen.getByRole("button");
    expect(button).toBeDisabled();

    fireEvent.click(button);

    expect(commonApi.commonApiPost).not.toHaveBeenCalled();
    expect(commonApi.commonApiDelete).not.toHaveBeenCalled();
  });

  it("opens reaction details from the keyboard without changing the selection", async () => {
    mockUseEmoji.mockReturnValue(
      createEmojiContextValue([], () => ({ skins: [{ native: "👍" }] }))
    );
    const drop = createMockDrop({
      reactions: [
        {
          reaction: ":+1:",
          profiles: [{ id: "1", handle: "alice" }],
        },
      ],
    }) as unknown as ApiDrop;
    render(<WaveDropReactions drop={drop} />);
    const chip = screen.getByRole("button", { name: "👍 1" });
    expect(chip).toHaveAttribute("aria-keyshortcuts", "ArrowDown");
    fireEvent.keyDown(chip, { key: "ArrowDown", altKey: true });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    fireEvent.keyDown(chip, { key: "ArrowDown" });
    expect(await screen.findByText("Reactions")).toBeInTheDocument();
    expect(chip).toHaveAttribute("aria-pressed", "false");
    expect(commonApi.commonApiPost).not.toHaveBeenCalled();
    expect(commonApi.commonApiDelete).not.toHaveBeenCalled();
  });

  it("shows the number of additional reactors in the tooltip", async () => {
    mockUseEmoji.mockReturnValue(
      createEmojiContextValue(
        [
          {
            category: "people",
            emojis: [{ id: "gm", skins: [{ src: "/gm.png" }] }],
          },
        ],
        () => null
      )
    );

    const { container, unmount } = render(
      <WaveDropReactions
        drop={
          createMockDrop({
            reactions: [
              {
                reaction: ":gm:",
                profiles: [
                  { handle: "user1", id: "1" },
                  { handle: "user2", id: "2" },
                  { handle: "user3", id: "3" },
                  { handle: "user4", id: "4" },
                  { handle: "user5", id: "5" },
                ],
              },
            ],
          }) as any
        }
      />
    );

    const reactionButton = screen.getAllByRole("button")[0];
    fireEvent.mouseEnter(reactionButton);

    await waitFor(() => {
      const moreButton = screen.getByRole("button", { name: "+2 more" });
      expect(moreButton).toBeInTheDocument();
      expect(moreButton.closest("body")).toBe(document.body);
      expect(container.contains(moreButton)).toBe(false);
    });
    try {
      act(() => saveLanguagePreference("ru-RU"));
      const translated = t("ru-RU", "waveDropControls.reactions.more.few", {
        count: "2",
      });
      expect(
        await screen.findByRole("button", { name: translated })
      ).toHaveAttribute("aria-haspopup", "dialog");
      expect(screen.getByRole("link", { name: "user2" })).toHaveAttribute(
        "href",
        "/user2"
      );
    } finally {
      unmount();
      saveLanguagePreference(null);
    }
  });

  it("opens the details dialog from the additional reactor count", async () => {
    mockUseEmoji.mockReturnValue(
      createEmojiContextValue(
        [
          {
            category: "people",
            emojis: [{ id: "gm", skins: [{ src: "/gm.png" }] }],
          },
        ],
        () => null
      )
    );

    render(
      <WaveDropReactions
        drop={
          createMockDrop({
            reactions: [
              {
                reaction: ":gm:",
                profiles: [
                  { handle: "user1", id: "1" },
                  { handle: "user2", id: "2" },
                  { handle: "user3", id: "3" },
                  { handle: "user4", id: "4" },
                ],
              },
            ],
          }) as any
        }
      />
    );

    const reactionButton = screen.getAllByRole("button")[0];
    fireEvent.mouseEnter(reactionButton);

    await waitFor(() => {
      const moreButton = screen.getByRole("button", { name: "+1 more" });
      fireEvent.click(moreButton);
    });

    expect(
      await screen.findByRole("dialog", { name: "Reactions" })
    ).toBeVisible();
  });

  it("adds touch handlers for long press on touch devices", () => {
    const mockUseIsTouchDevice = require("@/hooks/useIsTouchDevice").default;
    mockUseIsTouchDevice.mockReturnValue(true);

    mockUseEmoji.mockReturnValue(
      createEmojiContextValue(
        [
          {
            category: "people",
            emojis: [{ id: "gm", skins: [{ src: "/gm.png" }] }],
          },
        ],
        () => null
      )
    );

    render(
      <WaveDropReactions
        drop={
          createMockDrop({
            reactions: [
              {
                reaction: ":gm:",
                profiles: [{ handle: "user1", id: "1" }],
              },
            ],
          }) as any
        }
      />
    );

    const reactionButton = screen.getAllByRole("button")[0];
    expect(reactionButton).toBeInTheDocument();

    mockUseIsTouchDevice.mockReturnValue(false);
  });

  it("renders profile handles as clickable links in tooltip", async () => {
    mockUseEmoji.mockReturnValue(
      createEmojiContextValue(
        [
          {
            category: "people",
            emojis: [{ id: "gm", skins: [{ src: "/gm.png" }] }],
          },
        ],
        () => null
      )
    );

    render(
      <WaveDropReactions
        drop={
          createMockDrop({
            reactions: [
              {
                reaction: ":gm:",
                profiles: [
                  { handle: "user1", id: "1" },
                  { handle: "user2", id: "2" },
                ],
              },
            ],
          }) as any
        }
      />
    );

    const reactionButton = screen.getAllByRole("button")[0];
    fireEvent.mouseEnter(reactionButton);

    await waitFor(() => {
      const user1Link = screen.getByRole("link", { name: "user1" });
      expect(user1Link).toHaveAttribute("href", "/user1");
    });
  });
});
