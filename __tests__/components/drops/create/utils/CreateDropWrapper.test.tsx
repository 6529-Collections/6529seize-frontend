import React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import CreateDropWrapper, {
  type CreateDropWrapperHandles,
} from "@/components/drops/create/utils/CreateDropWrapper";
import {
  CreateDropType,
  CreateDropViewType,
} from "@/components/drops/create/types";
import type { CreateDropConfig } from "@/entities/IDrop";
import { CreateDropDraftContext } from "@/components/drops/create/CreateDropDraftContext";
import { getWaveQueryKey } from "@/services/api/wave-query";
import { getStructuredApiErrorStatus } from "@/services/api/common-api";

// Mock the SeizeConnectContext
const mockUseSeizeConnectContext = jest.fn();
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: () => {
    const context = mockUseSeizeConnectContext();
    return {
      ...context,
      hasValidWalletAuth:
        context?.hasValidWalletAuth ?? context?.isAuthenticated ?? false,
    };
  },
}));

// Mock react-use breakpoint
jest.mock("react-use", () => ({
  createBreakpoint: () => () => "LG",
}));

let mockMarkdown = "";
const mockExportDropMarkdown = jest.fn(() => mockMarkdown);

// Mock markdown utilities
jest.mock("@/components/waves/drops/normalizeDropMarkdown", () => ({
  __esModule: true,
  default: (value: string) => value,
  normalizeDropMarkdown: (value: string) => value,
  exportDropMarkdown: () => mockExportDropMarkdown(),
}));

// Mock transformers
jest.mock(
  "@/components/drops/create/lexical/transformers/MentionTransformer",
  () => ({
    MENTION_TRANSFORMER: {},
  })
);

jest.mock(
  "@/components/drops/create/lexical/transformers/HastagTransformer",
  () => ({
    HASHTAG_TRANSFORMER: {},
  })
);

jest.mock(
  "@/components/drops/create/lexical/transformers/ImageTransformer",
  () => ({
    IMAGE_TRANSFORMER: {},
  })
);

// Mock components
jest.mock("@/components/drops/create/compact/CreateDropCompact", () => {
  return React.forwardRef(function MockCompact(props: any, ref: any) {
    React.useImperativeHandle(ref, () => ({
      clearEditorState: jest.fn(),
    }));

    return (
      <div
        data-can-add-part={props.canAddPart}
        data-can-submit={props.canSubmit}
        data-submit-on-enter={props.submitOnEnter}
        data-reports-start={props.onInitialEditorState ? "yes" : "no"}
        data-testid="create-drop-compact"
      >
        Compact View
        <button
          data-testid="set-compact-editor-state"
          onClick={() => props.onEditorState({})}
          type="button"
        >
          Set editor
        </button>
        <button
          data-testid="sync-compact-upload-editor-state"
          onClick={() => props.onUploadEditorStateChange({})}
          type="button"
        >
          Sync upload editor
        </button>
        <button
          data-testid="submit-compact-drop"
          onClick={() => props.onDrop()}
          type="button"
        >
          Submit drop
        </button>
      </div>
    );
  });
});

jest.mock("@/components/drops/create/full/CreateDropFull", () => {
  return React.forwardRef(function MockFull(props: any, ref: any) {
    React.useImperativeHandle(ref, () => ({
      clearEditorState: jest.fn(),
    }));

    return (
      <div
        data-can-add-part={props.canAddPart}
        data-can-submit={props.canSubmit}
        data-submit-on-enter={props.submitOnEnter}
        data-reports-start={props.onInitialEditorState ? "yes" : "no"}
        data-testid="create-drop-full"
      >
        Full View
        <button
          data-testid="set-full-editor-state"
          onClick={() => props.onEditorState({})}
          type="button"
        >
          Set editor
        </button>
        <button
          data-testid="report-full-start"
          onClick={() => props.onInitialEditorState?.({})}
          type="button"
        >
          Report start
        </button>
        <button
          data-testid="sync-full-upload-editor-state"
          onClick={() => props.onUploadEditorStateChange({})}
          type="button"
        >
          Sync upload editor
        </button>
        <button
          data-testid="add-full-part"
          onClick={() => props.onDropPart()}
          type="button"
        >
          Add part
        </button>
        <button
          data-testid="submit-full-drop"
          onClick={() => props.onDrop()}
          type="button"
        >
          Submit drop
        </button>
      </div>
    );
  });
});

jest.mock("@/components/utils/animation/CommonAnimationHeight", () => {
  return function MockAnimationHeight({
    children,
  }: {
    children: React.ReactNode;
  }) {
    return <div>{children}</div>;
  };
});

describe("CreateDropWrapper Authentication Validation", () => {
  let queryClient: QueryClient;

  const mockProfile = {
    id: "test-profile",
    handle: "testuser",
    pfp: null,
    cic: 0,
    rep: 0,
    tdh: 0,
    level: 1,
    consolidation: {
      id: "1",
      classification: "test",
      balance_tdh: 0,
      primary_wallet: "0x1234567890123456789012345678901234567890",
      wallets: [],
      tdh: 0,
      rep: 0,
      cic: 0,
      level: 1,
      consolidation_display: "test",
      consolidation_key: "test",
    },
  };

  const defaultProps = {
    profile: mockProfile,
    quotedDrop: null,
    type: CreateDropType.DROP,
    loading: false,
    title: null,
    metadata: [],
    mentionedUsers: [],
    mentionedWaves: [],
    referencedNfts: [],
    drop: null,
    viewType: CreateDropViewType.COMPACT,
    showSubmit: true,
    wave: null,
    waveId: null,
    children: null,
    setIsStormMode: jest.fn(),
    setViewType: jest.fn(),
    setDrop: jest.fn(),
    setMentionedUsers: jest.fn(),
    onMentionedUser: jest.fn(),
    onMentionedWave: jest.fn(),
    setReferencedNfts: jest.fn(),
    setTitle: jest.fn(),
    setMetadata: jest.fn(),
    onSubmitDrop: jest.fn(),
  };

  beforeEach(() => {
    mockMarkdown = "";
    mockExportDropMarkdown.mockClear();
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });
    jest.clearAllMocks();
  });

  const renderComponent = (props = {}) => {
    return render(
      <QueryClientProvider client={queryClient}>
        <CreateDropWrapper {...defaultProps} {...props} />
      </QueryClientProvider>
    );
  };

  it("preserves an HTTP access rejection from the composer metadata read in the shared wave cache", async () => {
    mockUseSeizeConnectContext.mockReturnValue({
      isAuthenticated: true,
      address: "0x1234567890123456789012345678901234567890",
      isSafeWallet: false,
    });
    const fetchSpy = jest.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: false,
      status: 403,
      statusText: "Forbidden",
      headers: new Headers(),
      text: async () => JSON.stringify({ message: "Wave access denied" }),
    } as Response);
    try {
      renderComponent({
        wave: { id: "composer-wave" },
        waveId: "composer-wave",
      });
      const key = getWaveQueryKey("composer-wave");
      await waitFor(() =>
        expect(queryClient.getQueryState(key)?.status).toBe("error")
      );
      expect(
        getStructuredApiErrorStatus(queryClient.getQueryState(key)?.error)
      ).toBe(403);
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    } finally {
      fetchSpy.mockRestore();
      queryClient.clear();
    }
  });

  describe("Authentication validation - fail-fast behavior", () => {
    it("throws when wallet is not authenticated", () => {
      mockUseSeizeConnectContext.mockReturnValue({
        isAuthenticated: false,
        address: "0x1234567890123456789012345678901234567890",
        isSafeWallet: false,
      });

      // Mock console.error to suppress error output in test
      const consoleSpy = jest
        .spyOn(console, "error")
        .mockImplementation(() => {});

      expect(() => {
        renderComponent();
      }).toThrow(
        "Wallet validation failed: Authentication required for drop creation. Please connect and authenticate your wallet."
      );

      consoleSpy.mockRestore();
    });

    it("throws when authenticated wallet address is missing", () => {
      mockUseSeizeConnectContext.mockReturnValue({
        isAuthenticated: true,
        address: undefined,
        isSafeWallet: false,
      });

      // Mock console.error to suppress error output in test
      const consoleSpy = jest
        .spyOn(console, "error")
        .mockImplementation(() => {});

      expect(() => {
        renderComponent();
      }).toThrow(
        "Wallet validation failed: Authenticated wallet address is missing. Please reconnect your wallet."
      );

      consoleSpy.mockRestore();
    });

    it("throws when address is null", () => {
      mockUseSeizeConnectContext.mockReturnValue({
        isAuthenticated: true,
        address: null,
        isSafeWallet: false,
      });

      // Mock console.error to suppress error output in test
      const consoleSpy = jest
        .spyOn(console, "error")
        .mockImplementation(() => {});

      expect(() => {
        renderComponent();
      }).toThrow(
        "Wallet validation failed: Authenticated wallet address is missing. Please reconnect your wallet."
      );

      consoleSpy.mockRestore();
    });

    it("throws when address is empty string", () => {
      mockUseSeizeConnectContext.mockReturnValue({
        isAuthenticated: true,
        address: "",
        isSafeWallet: false,
      });

      // Mock console.error to suppress error output in test
      const consoleSpy = jest
        .spyOn(console, "error")
        .mockImplementation(() => {});

      expect(() => {
        renderComponent();
      }).toThrow(
        "Wallet validation failed: Authenticated wallet address is missing. Please reconnect your wallet."
      );

      consoleSpy.mockRestore();
    });

    it("renders successfully when properly authenticated", () => {
      mockUseSeizeConnectContext.mockReturnValue({
        isAuthenticated: true,
        address: "0x1234567890123456789012345678901234567890",
        isSafeWallet: false,
      });

      const { getByTestId } = renderComponent();

      expect(getByTestId("create-drop-compact")).toBeInTheDocument();
    });

    it("works with Safe wallets when properly authenticated", () => {
      mockUseSeizeConnectContext.mockReturnValue({
        isAuthenticated: true,
        address: "0x1234567890123456789012345678901234567890",
        isSafeWallet: true,
      });

      const { getByTestId } = renderComponent();

      expect(getByTestId("create-drop-compact")).toBeInTheDocument();
    });

    it("passes submitOnEnter true by default", () => {
      mockUseSeizeConnectContext.mockReturnValue({
        isAuthenticated: true,
        address: "0x1234567890123456789012345678901234567890",
        isSafeWallet: false,
      });

      const { getByTestId } = renderComponent();

      expect(getByTestId("create-drop-compact")).toHaveAttribute(
        "data-submit-on-enter",
        "true"
      );
    });

    it("passes explicit submitOnEnter false to compact and full views", () => {
      mockUseSeizeConnectContext.mockReturnValue({
        isAuthenticated: true,
        address: "0x1234567890123456789012345678901234567890",
        isSafeWallet: false,
      });

      const compact = renderComponent({ submitOnEnter: false });

      expect(compact.getByTestId("create-drop-compact")).toHaveAttribute(
        "data-submit-on-enter",
        "false"
      );

      compact.unmount();

      const full = renderComponent({
        submitOnEnter: false,
        viewType: CreateDropViewType.FULL,
      });

      expect(full.getByTestId("create-drop-full")).toHaveAttribute(
        "data-submit-on-enter",
        "false"
      );
    });
  });

  describe("Integration with drop creation", () => {
    it("uses address directly for signer_address when authenticated", () => {
      mockUseSeizeConnectContext.mockReturnValue({
        isAuthenticated: true,
        address: "0x1234567890123456789012345678901234567890",
        isSafeWallet: false,
      });

      const component = React.createRef<CreateDropWrapperHandles>();
      render(
        <QueryClientProvider client={queryClient}>
          <CreateDropWrapper ref={component} {...defaultProps} />
        </QueryClientProvider>
      );

      let result: any;
      act(() => {
        result = component.current!.requestDrop();
      });

      expect(result).toMatchObject({
        signer_address: "0x1234567890123456789012345678901234567890",
        is_safe_signature: false,
        signature: null,
        title: null,
        parts: [],
        mentioned_users: [],
        referenced_nfts: [],
        metadata: [],
      });
    });

    it("maintains Safe wallet flag in drop configuration", () => {
      mockUseSeizeConnectContext.mockReturnValue({
        isAuthenticated: true,
        address: "0x1234567890123456789012345678901234567890",
        isSafeWallet: true,
      });

      const component = React.createRef<CreateDropWrapperHandles>();
      render(
        <QueryClientProvider client={queryClient}>
          <CreateDropWrapper ref={component} {...defaultProps} />
        </QueryClientProvider>
      );

      let result: any;
      act(() => {
        result = component.current!.requestDrop();
      });

      expect(result.is_safe_signature).toBe(true);
      expect(result.signer_address).toBe(
        "0x1234567890123456789012345678901234567890"
      );
    });

    it("getDropSnapshot returns current editor content without calling setDrop", () => {
      mockMarkdown = "draft text @[alice] #[Wave One] $[Token One]";
      mockUseSeizeConnectContext.mockReturnValue({
        isAuthenticated: true,
        address: "0x1234567890123456789012345678901234567890",
        isSafeWallet: false,
      });

      const metadata = { data_key: "format", data_value: "markdown" };
      const mentionedUser = {
        mentioned_profile_id: "profile-1",
        handle_in_content: "alice",
      };
      const mentionedWave = {
        wave_id: "wave-1",
        wave_name_in_content: "Wave One",
      };
      const referencedNft = {
        contract: "0xabc",
        token: "1",
        name: "Token One",
      };
      const setDrop = jest.fn();
      const component = React.createRef<CreateDropWrapperHandles>();
      const { getByTestId } = render(
        <QueryClientProvider client={queryClient}>
          <CreateDropWrapper
            ref={component}
            {...defaultProps}
            title="Draft title"
            metadata={[metadata]}
            mentionedUsers={[mentionedUser]}
            mentionedWaves={[mentionedWave]}
            referencedNfts={[referencedNft]}
            setDrop={setDrop}
            viewType={CreateDropViewType.FULL}
          />
        </QueryClientProvider>
      );

      fireEvent.click(getByTestId("set-full-editor-state"));

      const result = component.current!.getDropSnapshot();

      expect(setDrop).not.toHaveBeenCalled();
      expect(result.parts).toHaveLength(1);
      expect(result.parts[0]).toMatchObject({
        content: "draft text @[alice] #[Wave One] $[Token One]",
        quoted_drop: null,
        media: [],
      });
      expect(result.parts[0]!.clientId).toEqual(expect.any(String));
      expect(result).toMatchObject({
        title: "Draft title",
        metadata: [metadata],
        mentioned_users: [mentionedUser],
        mentioned_waves: [mentionedWave],
        referenced_nfts: [referencedNft],
        signature: null,
        is_safe_signature: false,
        signer_address: "0x1234567890123456789012345678901234567890",
      });
    });

    it("getDropSnapshot includes existing storm parts plus current draft once", () => {
      mockMarkdown = "second part";
      mockUseSeizeConnectContext.mockReturnValue({
        isAuthenticated: true,
        address: "0x1234567890123456789012345678901234567890",
        isSafeWallet: false,
      });

      const existingPart = {
        clientId: "existing-part",
        content: "first part",
        quoted_drop: null,
        media: [],
      };
      const drop: CreateDropConfig = {
        title: null,
        parts: [existingPart],
        mentioned_users: [],
        mentioned_waves: [],
        referenced_nfts: [],
        metadata: [],
        signature: null,
      };
      const setDrop = jest.fn();
      const component = React.createRef<CreateDropWrapperHandles>();
      const { getByTestId } = render(
        <QueryClientProvider client={queryClient}>
          <CreateDropWrapper
            ref={component}
            {...defaultProps}
            drop={drop}
            setDrop={setDrop}
            viewType={CreateDropViewType.FULL}
          />
        </QueryClientProvider>
      );

      fireEvent.click(getByTestId("set-full-editor-state"));

      const firstSnapshot = component.current!.getDropSnapshot();
      const secondSnapshot = component.current!.getDropSnapshot();

      expect(setDrop).not.toHaveBeenCalled();
      expect(drop.parts).toHaveLength(1);
      expect(firstSnapshot.parts.map((part: any) => part.content)).toEqual([
        "first part",
        "second part",
      ]);
      expect(firstSnapshot.parts[0]!.clientId).toBe("existing-part");
      expect(firstSnapshot.parts[1]!.clientId).toEqual(expect.any(String));
      expect(secondSnapshot.parts.map((part: any) => part.content)).toEqual([
        "first part",
        "second part",
      ]);
    });

    const draftContext = {
      initialDrop: null,
      onChange: jest.fn(),
      label: "Words",
      errorId: "words-error",
      invalid: false,
      autoFocus: false,
    };

    it("reports an edit's start with every part, from the state the editor reports", () => {
      mockMarkdown = "second part";
      mockUseSeizeConnectContext.mockReturnValue({
        isAuthenticated: true,
        address: "0x1234567890123456789012345678901234567890",
        isSafeWallet: false,
      });
      const drop: CreateDropConfig = {
        title: null,
        parts: [
          {
            clientId: "existing-part",
            content: "first part",
            quoted_drop: null,
            media: [],
          },
        ],
        mentioned_users: [],
        mentioned_waves: [],
        referenced_nfts: [],
        metadata: [],
        signature: null,
      };
      const onReady = jest.fn();
      const { getByTestId } = render(
        <QueryClientProvider client={queryClient}>
          <CreateDropDraftContext.Provider value={{ ...draftContext, onReady }}>
            <CreateDropWrapper
              {...defaultProps}
              drop={drop}
              viewType={CreateDropViewType.FULL}
            />
          </CreateDropDraftContext.Provider>
        </QueryClientProvider>
      );

      // The wrapper holds no editor state of its own yet: the last part's
      // words come from the state the editor reports.
      fireEvent.click(getByTestId("report-full-start"));

      expect(onReady).toHaveBeenCalledTimes(1);
      const shown: CreateDropConfig = onReady.mock.calls[0][0];
      expect(shown.parts.map((part) => part.content)).toEqual([
        "first part",
        "second part",
      ]);
    });

    it("asks the editor for no start report when no embedder takes one", () => {
      mockUseSeizeConnectContext.mockReturnValue({
        isAuthenticated: true,
        address: "0x1234567890123456789012345678901234567890",
        isSafeWallet: false,
      });
      // No draft context at all, as in a wave's own composer.
      const { getByTestId, rerender } = renderComponent();
      expect(getByTestId("create-drop-compact")).toHaveAttribute(
        "data-reports-start",
        "no"
      );
      // A draft context without onReady, as in a new wave's description.
      rerender(
        <QueryClientProvider client={queryClient}>
          <CreateDropDraftContext.Provider value={draftContext}>
            <CreateDropWrapper
              {...defaultProps}
              viewType={CreateDropViewType.FULL}
            />
          </CreateDropDraftContext.Provider>
        </QueryClientProvider>
      );
      expect(getByTestId("create-drop-full")).toHaveAttribute(
        "data-reports-start",
        "no"
      );
    });

    it("requestDrop still calls setDrop", () => {
      mockMarkdown = "saved draft";
      mockUseSeizeConnectContext.mockReturnValue({
        isAuthenticated: true,
        address: "0x1234567890123456789012345678901234567890",
        isSafeWallet: false,
      });

      const setDrop = jest.fn();
      const component = React.createRef<CreateDropWrapperHandles>();
      const { getByTestId } = render(
        <QueryClientProvider client={queryClient}>
          <CreateDropWrapper
            ref={component}
            {...defaultProps}
            setDrop={setDrop}
            viewType={CreateDropViewType.FULL}
          />
        </QueryClientProvider>
      );

      fireEvent.click(getByTestId("set-full-editor-state"));
      let result: any;
      act(() => {
        result = component.current!.requestDrop();
      });

      expect(setDrop).toHaveBeenCalledWith(result);
      expect(result.parts[0].content).toBe("saved draft");
    });

    it("ignores editor state and storm part changes while loading", () => {
      mockMarkdown = "locked draft";
      mockUseSeizeConnectContext.mockReturnValue({
        isAuthenticated: true,
        address: "0x1234567890123456789012345678901234567890",
        isSafeWallet: false,
      });

      const setDrop = jest.fn();
      const component = React.createRef<CreateDropWrapperHandles>();
      const { getByTestId } = render(
        <QueryClientProvider client={queryClient}>
          <CreateDropWrapper
            ref={component}
            {...defaultProps}
            loading={true}
            setDrop={setDrop}
            viewType={CreateDropViewType.FULL}
          />
        </QueryClientProvider>
      );

      fireEvent.click(getByTestId("set-full-editor-state"));
      fireEvent.click(getByTestId("add-full-part"));

      const result = component.current!.getDropSnapshot();

      expect(setDrop).not.toHaveBeenCalled();
      expect(result.parts).toEqual([]);
    });

    it("syncs upload editor state while loading", () => {
      mockMarkdown = "uploaded ![Seize](https://cdn.example/image.png)";
      mockUseSeizeConnectContext.mockReturnValue({
        isAuthenticated: true,
        address: "0x1234567890123456789012345678901234567890",
        isSafeWallet: false,
      });

      const setDrop = jest.fn();
      const component = React.createRef<CreateDropWrapperHandles>();
      const { getByTestId } = render(
        <QueryClientProvider client={queryClient}>
          <CreateDropWrapper
            ref={component}
            {...defaultProps}
            loading={true}
            setDrop={setDrop}
            viewType={CreateDropViewType.FULL}
          />
        </QueryClientProvider>
      );

      fireEvent.click(getByTestId("sync-full-upload-editor-state"));

      const result = component.current!.getDropSnapshot();

      expect(setDrop).not.toHaveBeenCalled();
      expect(result.parts[0]!.content).toBe(
        "uploaded ![Seize](https://cdn.example/image.png)"
      );
    });

    it("disables adding a storm part while inline image upload markdown is pending", async () => {
      mockUseSeizeConnectContext.mockReturnValue({
        isAuthenticated: true,
        address: "0x1234567890123456789012345678901234567890",
        isSafeWallet: false,
      });

      const component = React.createRef<CreateDropWrapperHandles>();
      const { getByTestId } = render(
        <QueryClientProvider client={queryClient}>
          <CreateDropWrapper
            ref={component}
            {...defaultProps}
            viewType={CreateDropViewType.FULL}
          />
        </QueryClientProvider>
      );

      mockMarkdown = "ready part";
      fireEvent.click(getByTestId("set-full-editor-state"));

      await waitFor(() => {
        expect(getByTestId("create-drop-full")).toHaveAttribute(
          "data-can-add-part",
          "true"
        );
      });

      mockMarkdown = "pending ![Seize](loading)";
      fireEvent.click(getByTestId("set-full-editor-state"));

      await waitFor(() => {
        expect(getByTestId("create-drop-full")).toHaveAttribute(
          "data-can-add-part",
          "false"
        );
      });
    });

    it("allows a 25,000-character Storm part and rejects the next character", async () => {
      mockUseSeizeConnectContext.mockReturnValue({
        isAuthenticated: true,
        hasValidWalletAuth: true,
        address: "0x1234567890123456789012345678901234567890",
        isSafeWallet: false,
      });

      const setDrop = jest.fn();
      const onSubmitDrop = jest.fn();
      const component = React.createRef<CreateDropWrapperHandles>();
      const { getByTestId } = render(
        <QueryClientProvider client={queryClient}>
          <CreateDropWrapper
            ref={component}
            {...defaultProps}
            setDrop={setDrop}
            onSubmitDrop={onSubmitDrop}
            viewType={CreateDropViewType.FULL}
          />
        </QueryClientProvider>
      );

      mockMarkdown = "a".repeat(25_000);
      fireEvent.click(getByTestId("set-full-editor-state"));

      await waitFor(() => {
        expect(getByTestId("create-drop-full")).toHaveAttribute(
          "data-can-add-part",
          "true"
        );
        expect(getByTestId("create-drop-full")).toHaveAttribute(
          "data-can-submit",
          "true"
        );
      });

      mockMarkdown = "a".repeat(25_001);
      fireEvent.click(getByTestId("set-full-editor-state"));

      await waitFor(() => {
        expect(getByTestId("create-drop-full")).toHaveAttribute(
          "data-can-add-part",
          "false"
        );
        expect(getByTestId("create-drop-full")).toHaveAttribute(
          "data-can-submit",
          "false"
        );
      });

      let requestResult: unknown;
      act(() => {
        requestResult = component.current!.requestDrop();
      });
      fireEvent.click(getByTestId("add-full-part"));
      fireEvent.click(getByTestId("submit-full-drop"));

      expect(requestResult).toBeNull();
      expect(setDrop).not.toHaveBeenCalled();
      expect(onSubmitDrop).not.toHaveBeenCalled();
    });

    it("rejects a Storm part above the UTF-8 byte limit", async () => {
      mockUseSeizeConnectContext.mockReturnValue({
        isAuthenticated: true,
        hasValidWalletAuth: true,
        address: "0x1234567890123456789012345678901234567890",
        isSafeWallet: false,
      });

      const { getByTestId } = render(
        <QueryClientProvider client={queryClient}>
          <CreateDropWrapper
            {...defaultProps}
            viewType={CreateDropViewType.FULL}
          />
        </QueryClientProvider>
      );

      mockMarkdown = "界".repeat(21_846);
      fireEvent.click(getByTestId("set-full-editor-state"));

      await waitFor(() => {
        expect(getByTestId("create-drop-full")).toHaveAttribute(
          "data-can-add-part",
          "false"
        );
      });
    });

    it("blocks every submission path when individually valid parts exceed the Storm total", async () => {
      mockMarkdown = "c".repeat(10_001);
      mockUseSeizeConnectContext.mockReturnValue({
        isAuthenticated: true,
        hasValidWalletAuth: true,
        address: "0x1234567890123456789012345678901234567890",
        isSafeWallet: false,
      });

      const drop: CreateDropConfig = {
        title: null,
        parts: ["a", "b"].map((character, index) => ({
          clientId: `existing-part-${index}`,
          content: character.repeat(20_000),
          quoted_drop: null,
          media: [],
        })),
        mentioned_users: [],
        mentioned_waves: [],
        referenced_nfts: [],
        metadata: [],
        signature: null,
      };
      const setDrop = jest.fn();
      const onSubmitDrop = jest.fn();
      const component = React.createRef<CreateDropWrapperHandles>();
      const { getByTestId } = render(
        <QueryClientProvider client={queryClient}>
          <CreateDropWrapper
            ref={component}
            {...defaultProps}
            drop={drop}
            setDrop={setDrop}
            onSubmitDrop={onSubmitDrop}
            viewType={CreateDropViewType.FULL}
          />
        </QueryClientProvider>
      );

      fireEvent.click(getByTestId("set-full-editor-state"));

      await waitFor(() => {
        expect(getByTestId("create-drop-full")).toHaveAttribute(
          "data-can-add-part",
          "false"
        );
        expect(getByTestId("create-drop-full")).toHaveAttribute(
          "data-can-submit",
          "false"
        );
      });

      let requestResult: unknown;
      act(() => {
        requestResult = component.current!.requestDrop();
      });
      fireEvent.click(getByTestId("add-full-part"));
      fireEvent.click(getByTestId("submit-full-drop"));

      expect(requestResult).toBeNull();
      expect(setDrop).not.toHaveBeenCalled();
      expect(onSubmitDrop).not.toHaveBeenCalled();
    });

    it("does not save a storm part while inline image upload markdown is pending", () => {
      mockMarkdown = "pending ![Seize](loading)";
      mockUseSeizeConnectContext.mockReturnValue({
        isAuthenticated: true,
        address: "0x1234567890123456789012345678901234567890",
        isSafeWallet: false,
      });

      const setDrop = jest.fn();
      const setIsStormMode = jest.fn();
      const component = React.createRef<CreateDropWrapperHandles>();
      const { getByTestId } = render(
        <QueryClientProvider client={queryClient}>
          <CreateDropWrapper
            ref={component}
            {...defaultProps}
            setDrop={setDrop}
            setIsStormMode={setIsStormMode}
            viewType={CreateDropViewType.FULL}
          />
        </QueryClientProvider>
      );

      fireEvent.click(getByTestId("set-full-editor-state"));
      fireEvent.click(getByTestId("add-full-part"));

      const result = component.current!.getDropSnapshot();

      expect(setDrop).not.toHaveBeenCalled();
      expect(setIsStormMode).not.toHaveBeenCalled();
      expect(result.parts[0]!.content).toBe("pending ![Seize](loading)");
    });

    it("does not submit while inline image upload markdown is pending", async () => {
      mockMarkdown = "pending ![Seize](loading)";
      mockUseSeizeConnectContext.mockReturnValue({
        isAuthenticated: true,
        address: "0x1234567890123456789012345678901234567890",
        isSafeWallet: false,
      });

      const setDrop = jest.fn();
      const onSubmitDrop = jest.fn();
      const component = React.createRef<CreateDropWrapperHandles>();
      const { getByTestId } = render(
        <QueryClientProvider client={queryClient}>
          <CreateDropWrapper
            ref={component}
            {...defaultProps}
            setDrop={setDrop}
            onSubmitDrop={onSubmitDrop}
            viewType={CreateDropViewType.FULL}
          />
        </QueryClientProvider>
      );

      fireEvent.click(getByTestId("set-full-editor-state"));

      await waitFor(() => {
        expect(getByTestId("create-drop-full")).toHaveAttribute(
          "data-can-submit",
          "false"
        );
      });

      fireEvent.click(getByTestId("submit-full-drop"));

      const result = component.current!.getDropSnapshot();

      expect(setDrop).not.toHaveBeenCalled();
      expect(onSubmitDrop).not.toHaveBeenCalled();
      expect(result.parts[0]!.content).toBe("pending ![Seize](loading)");
    });

    it("saves a storm part once inline image markdown has an uploaded URL", () => {
      mockMarkdown = "ready ![Seize](https://cdn.example/image.png)";
      mockUseSeizeConnectContext.mockReturnValue({
        isAuthenticated: true,
        address: "0x1234567890123456789012345678901234567890",
        isSafeWallet: false,
      });

      const setDrop = jest.fn();
      const setIsStormMode = jest.fn();
      const { getByTestId } = render(
        <QueryClientProvider client={queryClient}>
          <CreateDropWrapper
            {...defaultProps}
            setDrop={setDrop}
            setIsStormMode={setIsStormMode}
            viewType={CreateDropViewType.FULL}
          />
        </QueryClientProvider>
      );

      fireEvent.click(getByTestId("set-full-editor-state"));
      fireEvent.click(getByTestId("add-full-part"));

      expect(setIsStormMode).toHaveBeenCalledWith(true);
      expect(setDrop).toHaveBeenCalledWith(
        expect.objectContaining({
          parts: [
            expect.objectContaining({
              content: "ready ![Seize](https://cdn.example/image.png)",
            }),
          ],
        })
      );
    });

    it("lets an embedder measure the words each part sends, in place of its own check", async () => {
      mockMarkdown = "a".repeat(25_001);
      mockUseSeizeConnectContext.mockReturnValue({
        isAuthenticated: true,
        hasValidWalletAuth: true,
        address: "0x1234567890123456789012345678901234567890",
        isSafeWallet: false,
      });
      const withinLimits = jest.fn<boolean, [readonly string[]]>(() => true);
      const setDrop = jest.fn();
      const setIsStormMode = jest.fn();
      const component = React.createRef<CreateDropWrapperHandles>();
      const { getByTestId } = render(
        <QueryClientProvider client={queryClient}>
          <CreateDropDraftContext.Provider
            value={{ ...draftContext, withinLimits }}
          >
            <CreateDropWrapper
              ref={component}
              {...defaultProps}
              setDrop={setDrop}
              setIsStormMode={setIsStormMode}
              viewType={CreateDropViewType.FULL}
            />
          </CreateDropDraftContext.Provider>
        </QueryClientProvider>
      );

      // Past a part's 25,000 characters by the editor's own check, and
      // within them by the embedder's, which counts.
      fireEvent.click(getByTestId("set-full-editor-state"));
      await waitFor(() => {
        expect(getByTestId("create-drop-full")).toHaveAttribute(
          "data-can-submit",
          "true"
        );
      });
      expect(getByTestId("create-drop-full")).toHaveAttribute(
        "data-can-add-part",
        "true"
      );
      expect(withinLimits).toHaveBeenLastCalledWith(["a".repeat(25_001)]);
      fireEvent.click(getByTestId("add-full-part"));
      expect(setIsStormMode).toHaveBeenCalledWith(true);
      let requestResult: unknown;
      act(() => {
        requestResult = component.current!.requestDrop();
      });
      expect(requestResult).not.toBeNull();

      // Short words the embedder's measure refuses stay refused.
      withinLimits.mockReturnValue(false);
      mockMarkdown = "short";
      fireEvent.click(getByTestId("set-full-editor-state"));
      await waitFor(() => {
        expect(getByTestId("create-drop-full")).toHaveAttribute(
          "data-can-submit",
          "false"
        );
        expect(getByTestId("create-drop-full")).toHaveAttribute(
          "data-can-add-part",
          "false"
        );
      });
    });

    it("measures again once the editor reports its start", async () => {
      mockMarkdown = "a".repeat(25_001);
      mockUseSeizeConnectContext.mockReturnValue({
        isAuthenticated: true,
        hasValidWalletAuth: true,
        address: "0x1234567890123456789012345678901234567890",
        isSafeWallet: false,
      });
      // A measure that needs the start the editor reports.
      let started = false;
      const { getByTestId } = render(
        <QueryClientProvider client={queryClient}>
          <CreateDropDraftContext.Provider
            value={{
              ...draftContext,
              onReady: () => {
                started = true;
              },
              withinLimits: () => started,
            }}
          >
            <CreateDropWrapper
              {...defaultProps}
              viewType={CreateDropViewType.FULL}
            />
          </CreateDropDraftContext.Provider>
        </QueryClientProvider>
      );

      fireEvent.click(getByTestId("set-full-editor-state"));
      await waitFor(() => {
        expect(getByTestId("create-drop-full")).toHaveAttribute(
          "data-can-submit",
          "false"
        );
      });
      fireEvent.click(getByTestId("report-full-start"));
      await waitFor(() => {
        expect(getByTestId("create-drop-full")).toHaveAttribute(
          "data-can-submit",
          "true"
        );
      });
    });
  });
});
