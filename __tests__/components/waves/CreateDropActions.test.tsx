import { DROP_UPLOAD_ACCEPT } from "@/services/uploads/mediaUploadMimeType";
import CreateDropActions from "@/components/waves/CreateDropActions";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";

// Mock ResizeObserver
global.ResizeObserver = jest.fn().mockImplementation(() => ({
  observe: jest.fn(),
  unobserve: jest.fn(),
  disconnect: jest.fn(),
}));

let ORIGINAL_GIPHY_KEY: string | undefined;

beforeAll(() => {
  ORIGINAL_GIPHY_KEY = require("@/config/env").publicEnv.GIPHY_API_KEY;
});

afterEach(() => {
  // restore GIPHY key to avoid cross-test leakage
  require("@/config/env").publicEnv.GIPHY_API_KEY = ORIGINAL_GIPHY_KEY;
  jest.clearAllMocks();
});

jest.mock("framer-motion", () => {
  const React = require("react");
  const serializeMotionProp = (value: unknown) =>
    value === undefined ? undefined : JSON.stringify(value);
  const createMotionComponent = (tag: "div" | "button") =>
    React.forwardRef(function MotionComponent(
      {
        children,
        initial,
        animate,
        exit,
        transition,
        ...props
      }: {
        readonly children: React.ReactNode;
        readonly initial?: unknown;
        readonly animate?: unknown;
        readonly exit?: unknown;
        readonly transition?: unknown;
      },
      ref: React.Ref<HTMLElement>
    ) {
      return React.createElement(
        tag,
        {
          ...props,
          ref,
          "data-motion-initial": serializeMotionProp(initial),
          "data-motion-animate": serializeMotionProp(animate),
          "data-motion-exit": serializeMotionProp(exit),
          "data-motion-transition": serializeMotionProp(transition),
        },
        children
      );
    });

  return {
    __esModule: true,
    motion: {
      div: createMotionComponent("div"),
      button: createMotionComponent("button"),
    },
    AnimatePresence: ({
      children,
      mode,
      initial,
    }: {
      readonly children: React.ReactNode;
      readonly mode?: string;
      readonly initial?: boolean;
    }) =>
      React.createElement(
        "div",
        {
          "data-testid": "drop-actions-animate-presence",
          "data-mode": mode,
          "data-initial": String(initial),
        },
        children
      ),
    LayoutGroup: ({ children }: { children: React.ReactNode }) =>
      React.createElement(React.Fragment, null, children),
    useReducedMotion: () => false,
  };
});

jest.mock("@/components/waves/StormButton", () => {
  return function MockStormButton({
    isStormMode,
    isPollActive,
    submitting,
    breakIntoStorm,
  }: any) {
    return (
      <button
        data-testid="storm-button"
        onClick={breakIntoStorm}
        disabled={submitting || isPollActive}
      >
        {isStormMode ? "Storm Mode" : "Storm"}
      </button>
    );
  };
});

jest.mock("@/components/waves/CreateDropGifPicker", () => {
  return function MockCreateDropGifPicker({
    giphyApiKey,
    show,
    setShow,
    onSelect,
  }: any) {
    return show ? (
      <div data-testid="gif-picker" data-api-key={giphyApiKey}>
        <button
          onClick={() => onSelect("test-gif.gif")}
          data-testid="select-gif"
        >
          Select GIF
        </button>
        <button onClick={() => setShow(false)} data-testid="close-gif">
          Close
        </button>
      </div>
    ) : null;
  };
});

jest.mock("@/hooks/isMobileScreen", () => ({
  __esModule: true,
  default: jest.fn(() => false),
}));
const mockSetToast = jest.fn();
jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => ({ setToast: mockSetToast }),
}));
jest.mock("@/hooks/useWavesMovePhase", () => ({
  useWavesWritesPaused: jest.fn(() => false),
  useWaveMovedToChain: jest.fn(() => false),
  useChainPollsActive: jest.fn(() => false),
}));
jest.mock("@/hooks/desktop/useIsDesktopBrowserWallet", () => ({
  useIsDesktopBrowserWallet: jest.fn(() => false),
}));

describe("CreateDropActions", () => {
  const motionValue = (value: unknown) => JSON.stringify(value);
  const smoothTransition = motionValue({
    duration: 0.22,
    ease: [0.22, 1, 0.36, 1],
  });

  const getFileInput = (): HTMLInputElement => {
    const fileInput = document.querySelector(
      'input[type="file"]'
    ) as HTMLInputElement | null;
    if (!fileInput) {
      throw new Error("File input not found");
    }
    return fileInput;
  };

  const defaultProps = {
    isStormMode: false,
    isDropMode: true,
    submitting: false,
    isRequiredMetadataMissing: false,
    isRequiredMediaMissing: false,
    canCreatePoll: false,
    isPollActive: false,
    handleFileChange: jest.fn(),
    onAddMetadataClick: jest.fn(),
    onTogglePoll: jest.fn(),
    breakIntoStorm: jest.fn(),
    onGifDrop: jest.fn(),
    showOptions: true,
    animateOptions: false,
    setShowOptions: jest.fn(),
  };

  it("renders chevron button in narrow container initially", () => {
    render(<CreateDropActions {...defaultProps} />);

    // In narrow container, chevron is visible initially (isExpanded=false)
    // Both wide and narrow versions are rendered but one is hidden via CSS
    const buttons = screen.getAllByRole("button");
    expect(buttons.length).toBeGreaterThan(0);
  });

  it("expands when chevron button is clicked and notifies parent", async () => {
    render(<CreateDropActions {...defaultProps} showOptions={false} />);

    // Find and click the chevron button (the one without aria-label in narrow container)
    const buttons = screen.getAllByRole("button");
    const chevronButton = buttons.find((btn) =>
      btn.querySelector('path[d="m8.25 4.5 7.5 7.5-7.5 7.5"]')
    );

    if (chevronButton) {
      await userEvent.click(chevronButton);
      expect(defaultProps.setShowOptions).toHaveBeenCalledWith(true);
    }
  });

  it("animates the stable shell width on first collapse", () => {
    const { rerender } = render(
      <CreateDropActions
        {...defaultProps}
        showOptions={true}
        animateOptions={false}
      />
    );

    expect(screen.getByTestId("drop-actions-motion-shell")).toHaveAttribute(
      "data-motion-animate",
      motionValue({ width: "auto" })
    );
    expect(screen.getByTestId("drop-actions-motion-shell")).toHaveAttribute(
      "data-motion-transition",
      motionValue({ duration: 0 })
    );

    rerender(
      <CreateDropActions
        {...defaultProps}
        showOptions={false}
        animateOptions={true}
      />
    );

    expect(screen.getByTestId("drop-actions-motion-shell")).toHaveAttribute(
      "data-motion-animate",
      motionValue({ width: "32px" })
    );
    expect(screen.getByTestId("drop-actions-motion-shell")).toHaveAttribute(
      "data-motion-transition",
      smoothTransition
    );
  });

  it("crossfades the action group and chevron with sync presence", () => {
    const { rerender } = render(
      <CreateDropActions
        {...defaultProps}
        showOptions={false}
        animateOptions={true}
      />
    );

    expect(screen.getByTestId("drop-actions-animate-presence")).toHaveAttribute(
      "data-mode",
      "sync"
    );
    expect(screen.getByTestId("drop-actions-animate-presence")).toHaveAttribute(
      "data-initial",
      "false"
    );
    expect(screen.getByTestId("drop-actions-chevron-motion")).toHaveAttribute(
      "data-motion-initial",
      motionValue({ opacity: 0, scale: 0.92 })
    );
    expect(screen.getByTestId("drop-actions-chevron-motion")).toHaveAttribute(
      "data-motion-animate",
      motionValue({ opacity: 1, scale: 1 })
    );
    expect(screen.getByTestId("drop-actions-chevron-motion")).toHaveAttribute(
      "data-motion-exit",
      motionValue({ opacity: 0, scale: 0.92 })
    );

    rerender(
      <CreateDropActions
        {...defaultProps}
        showOptions={true}
        animateOptions={true}
      />
    );

    expect(screen.getByTestId("drop-actions-expanded-motion")).toHaveAttribute(
      "data-motion-initial",
      motionValue({ opacity: 0, x: -4 })
    );
    expect(screen.getByTestId("drop-actions-expanded-motion")).toHaveAttribute(
      "data-motion-animate",
      motionValue({ opacity: 1, x: 0 })
    );
    expect(screen.getByTestId("drop-actions-expanded-motion")).toHaveAttribute(
      "data-motion-exit",
      motionValue({ opacity: 0, x: -4 })
    );
  });

  it("renders all action buttons", () => {
    render(<CreateDropActions {...defaultProps} />);

    // Both versions render all buttons (one hidden via CSS)
    expect(screen.getAllByLabelText("Attach files").length).toBeGreaterThan(0);
    expect(screen.getAllByLabelText("Add GIF").length).toBeGreaterThan(0);
    expect(screen.getAllByTestId("storm-button").length).toBeGreaterThan(0);
  });

  it("aligns the full-height desktop actions with the encrypted composer", () => {
    render(<CreateDropActions {...defaultProps} />);

    const actionSlot = screen.getByTestId(
      "drop-actions-motion-shell"
    ).parentElement;
    expect(actionSlot).toHaveClass("tw-self-end");
    expect(screen.getByTestId("drop-actions-motion-shell")).toHaveClass(
      "tw-h-10"
    );
  });

  it("renders poll action for admins and toggles it", async () => {
    render(<CreateDropActions {...defaultProps} canCreatePoll={true} />);

    const pollButton = screen.getByLabelText("Add poll");
    await userEvent.click(pollButton);

    expect(defaultProps.onTogglePoll).toHaveBeenCalled();
  });

  it("offers no new poll while polls move to the 6529 Network", () => {
    const wavesMove = jest.requireMock("@/hooks/useWavesMovePhase");
    wavesMove.useWavesWritesPaused.mockReturnValue(true);
    try {
      render(<CreateDropActions {...defaultProps} canCreatePoll={true} />);
      expect(screen.queryByLabelText("Add poll")).not.toBeInTheDocument();
    } finally {
      wavesMove.useWavesWritesPaused.mockReturnValue(false);
    }
  });

  it("keeps the poll button in a wave that moved and says why polls aren't open", async () => {
    const wavesMove = jest.requireMock("@/hooks/useWavesMovePhase");
    wavesMove.useWavesWritesPaused.mockReturnValue(true);
    wavesMove.useWaveMovedToChain.mockReturnValue(true);
    try {
      render(<CreateDropActions {...defaultProps} canCreatePoll={true} />);
      const pollButton = screen.getByLabelText("Add poll");
      expect(pollButton).toHaveAttribute("aria-disabled", "true");
      expect(pollButton).toHaveAccessibleDescription(
        "New polls aren't open yet. Polls made on the 6529 Network don't show on 6529.io yet."
      );
      await userEvent.click(pollButton);
      expect(defaultProps.onTogglePoll).not.toHaveBeenCalled();
      expect(mockSetToast).toHaveBeenCalledWith({
        message:
          "New polls aren't open yet. Polls made on the 6529 Network don't show on 6529.io yet.",
        type: "warning",
      });
    } finally {
      wavesMove.useWavesWritesPaused.mockReturnValue(false);
      wavesMove.useWaveMovedToChain.mockReturnValue(false);
    }
  });

  it("keeps the poll button in 6529 Desktop and says polls can't be made there yet", async () => {
    const wavesMove = jest.requireMock("@/hooks/useWavesMovePhase");
    const desktop = jest.requireMock(
      "@/hooks/desktop/useIsDesktopBrowserWallet"
    );
    wavesMove.useChainPollsActive.mockReturnValue(true);
    desktop.useIsDesktopBrowserWallet.mockReturnValue(true);
    try {
      render(<CreateDropActions {...defaultProps} canCreatePoll={true} />);
      const pollButton = screen.getByLabelText("Add poll");
      expect(pollButton).toHaveAttribute("aria-disabled", "true");
      expect(pollButton).toHaveAccessibleDescription(
        "Making a poll doesn't work in 6529 Desktop yet. Open this wave on 6529.io in your web browser to do it."
      );
      await userEvent.click(pollButton);
      expect(defaultProps.onTogglePoll).not.toHaveBeenCalled();
      expect(mockSetToast).toHaveBeenCalledWith({
        message:
          "Making a poll doesn't work in 6529 Desktop yet. Open this wave on 6529.io in your web browser to do it.",
        type: "warning",
      });
    } finally {
      wavesMove.useChainPollsActive.mockReturnValue(false);
      desktop.useIsDesktopBrowserWallet.mockReturnValue(false);
    }
  });

  it("opens the poll for the 6529 Network outside 6529 Desktop", async () => {
    const wavesMove = jest.requireMock("@/hooks/useWavesMovePhase");
    wavesMove.useChainPollsActive.mockReturnValue(true);
    wavesMove.useWaveMovedToChain.mockReturnValue(true);
    try {
      render(<CreateDropActions {...defaultProps} canCreatePoll={true} />);
      const pollButton = screen.getByLabelText("Add poll");
      expect(pollButton).not.toHaveAttribute("aria-disabled");
      await userEvent.click(pollButton);
      expect(defaultProps.onTogglePoll).toHaveBeenCalled();
    } finally {
      wavesMove.useChainPollsActive.mockReturnValue(false);
      wavesMove.useWaveMovedToChain.mockReturnValue(false);
    }
  });

  it("keeps the compact tray's poll button in a wave that moved, muted, saying why", async () => {
    const wavesMove = jest.requireMock("@/hooks/useWavesMovePhase");
    wavesMove.useWavesWritesPaused.mockReturnValue(true);
    wavesMove.useWaveMovedToChain.mockReturnValue(true);
    try {
      render(
        <CreateDropActions
          {...defaultProps}
          canCreatePoll={true}
          isCompactLayout={true}
          showOptions={true}
        />
      );
      const tray = screen.getByTestId("drop-actions-compact-tray");
      const pollButton = within(tray).getByRole("button", { name: "Poll" });
      expect(pollButton).toHaveAttribute("aria-disabled", "true");
      expect(pollButton).not.toBeDisabled();
      expect(pollButton).toHaveClass("tw-text-iron-600");
      expect(pollButton).toHaveAccessibleDescription(
        "New polls aren't open yet. Polls made on the 6529 Network don't show on 6529.io yet."
      );
      await userEvent.click(pollButton);
      expect(defaultProps.onTogglePoll).not.toHaveBeenCalled();
      expect(mockSetToast).toHaveBeenCalledWith(
        expect.objectContaining({ type: "warning" })
      );
      expect(defaultProps.setShowOptions).not.toHaveBeenCalled();
    } finally {
      wavesMove.useWavesWritesPaused.mockReturnValue(false);
      wavesMove.useWaveMovedToChain.mockReturnValue(false);
    }
  });

  it("keeps the compact tray open and the focus on its poll button when polls aren't open", async () => {
    const wavesMove = jest.requireMock("@/hooks/useWavesMovePhase");
    wavesMove.useWavesWritesPaused.mockReturnValue(true);
    wavesMove.useWaveMovedToChain.mockReturnValue(true);
    // The tray's open state lives in the composer, as on the page.
    function ComposerActions() {
      const [showOptions, setShowOptions] = useState(true);
      return (
        <CreateDropActions
          {...defaultProps}
          canCreatePoll={true}
          isCompactLayout={true}
          showOptions={showOptions}
          setShowOptions={setShowOptions}
        />
      );
    }
    try {
      render(<ComposerActions />);
      const pollButton = within(
        screen.getByTestId("drop-actions-compact-tray")
      ).getByRole("button", { name: "Poll" });
      pollButton.focus();
      await userEvent.keyboard("{Enter}");
      expect(mockSetToast).toHaveBeenCalledWith(
        expect.objectContaining({ type: "warning" })
      );
      expect(screen.getByTestId("drop-actions-compact-tray")).toContainElement(
        pollButton
      );
      expect(pollButton).toHaveFocus();
    } finally {
      wavesMove.useWavesWritesPaused.mockReturnValue(false);
      wavesMove.useWaveMovedToChain.mockReturnValue(false);
    }
  });

  it("renders poll action before the storm button", () => {
    render(<CreateDropActions {...defaultProps} canCreatePoll={true} />);

    const pollButton = screen.getByLabelText("Add poll");
    const stormButton = screen.getByTestId("storm-button");
    expect(
      pollButton.compareDocumentPosition(stormButton) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("hides the poll action while a poll is active", () => {
    render(
      <CreateDropActions
        {...defaultProps}
        canCreatePoll={true}
        isPollActive={true}
      />
    );

    expect(screen.queryByLabelText("Add poll")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Remove poll")).not.toBeInTheDocument();
  });

  it("uses the compact action slot to indicate an active poll", () => {
    render(
      <CreateDropActions
        {...defaultProps}
        isCompactLayout={true}
        canCreatePoll={true}
        isPollActive={true}
      />
    );

    expect(screen.getByTestId("drop-actions-compact-slot")).toHaveClass(
      "tw-size-10",
      "desktop-hover:tw-size-9"
    );
    expect(
      screen.getByTestId("drop-actions-compact-slot").querySelector("button")
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("drop-actions-toggle-motion")
    ).not.toBeInTheDocument();
  });

  it("keeps compact tray spacing inside its animated height", () => {
    render(
      <CreateDropActions
        {...defaultProps}
        isCompactLayout={true}
        showOptions={true}
      />
    );

    const tray = screen.getByTestId("drop-actions-compact-tray");
    expect(tray).not.toHaveClass("tw-mt-2");
    expect(tray).toHaveClass("tw-col-span-2", "tw-col-start-2");
    expect(tray).not.toHaveClass("md:tw-col-span-1");
    expect(tray.firstElementChild).toHaveClass("tw-h-2");
  });

  it("keeps compact controls touch sized and scales their surfaces for fine pointers", () => {
    render(
      <CreateDropActions
        {...defaultProps}
        isCompactLayout={true}
        showOptions={true}
      />
    );

    const toggle = screen.getByTestId("drop-actions-toggle-motion");
    expect(toggle).toHaveClass("tw-size-10", "desktop-hover:tw-size-9");
    expect(screen.getByTestId("drop-actions-compact-slot")).toHaveClass(
      "tw-self-end",
      "desktop-hover:tw-self-center"
    );

    const tray = screen.getByTestId("drop-actions-compact-tray");
    const firstActionSurface = tray.querySelector("button > span");
    expect(firstActionSurface).toHaveClass(
      "tw-size-10",
      "desktop-hover:tw-size-9"
    );
  });

  it("disables the storm action while a poll is active", () => {
    render(
      <CreateDropActions
        {...defaultProps}
        canCreatePoll={true}
        isPollActive={true}
      />
    );

    expect(screen.getByTestId("storm-button")).toBeDisabled();
  });

  it("disables the poll action while a storm is active", () => {
    render(
      <CreateDropActions
        {...defaultProps}
        canCreatePoll={true}
        isStormMode={true}
      />
    );

    expect(screen.getByLabelText("Add poll")).toBeDisabled();
  });

  it("calls onAddMetadataClick when metadata button is clicked", async () => {
    render(<CreateDropActions {...defaultProps} />);

    await userEvent.click(screen.getByLabelText("Add metadata"));

    expect(defaultProps.onAddMetadataClick).toHaveBeenCalled();
  });

  it("does not render metadata button in chat mode", () => {
    render(<CreateDropActions {...defaultProps} isDropMode={false} />);

    expect(screen.queryByLabelText("Add metadata")).not.toBeInTheDocument();
  });

  it("handles file upload", async () => {
    render(<CreateDropActions {...defaultProps} />);

    const fileInput = getFileInput();
    const file = new File(["test"], "test.jpg", { type: "image/jpeg" });

    await userEvent.upload(fileInput, file);

    expect(defaultProps.handleFileChange).toHaveBeenCalledWith([file]);
  });

  it("shows GIF picker when GIF button is clicked", async () => {
    render(<CreateDropActions {...defaultProps} />);

    const gifButtons = screen.getAllByLabelText("Add GIF");
    await userEvent.click(gifButtons[0]);

    // The picker loads its Giphy chunk on first open.
    const picker = await screen.findByTestId("gif-picker");
    expect(picker).toBeInTheDocument();
    expect(picker).toHaveAttribute("data-api-key", "test-giphy-api-key");
  });

  it("calls onGifDrop when GIF is selected", async () => {
    render(<CreateDropActions {...defaultProps} />);

    const gifButtons = screen.getAllByLabelText("Add GIF");
    await userEvent.click(gifButtons[0]);

    const selectGifButton = await screen.findByTestId("select-gif");
    await userEvent.click(selectGifButton);

    expect(defaultProps.onGifDrop).toHaveBeenCalledWith("test-gif.gif");
  });

  it("hides GIF picker when closed", async () => {
    render(<CreateDropActions {...defaultProps} />);

    const gifButtons = screen.getAllByLabelText("Add GIF");
    await userEvent.click(gifButtons[0]);

    expect(await screen.findByTestId("gif-picker")).toBeInTheDocument();

    const closeButton = screen.getByTestId("close-gif");
    await userEvent.click(closeButton);

    expect(screen.queryByTestId("gif-picker")).not.toBeInTheDocument();
  });

  it("closes GIF picker on Escape key", async () => {
    render(<CreateDropActions {...defaultProps} />);

    const gifButtons = screen.getAllByLabelText("Add GIF");
    await userEvent.click(gifButtons[0]);

    expect(await screen.findByTestId("gif-picker")).toBeInTheDocument();

    fireEvent.keyDown(globalThis as any, { key: "Escape" });

    await waitFor(() => {
      expect(screen.queryByTestId("gif-picker")).not.toBeInTheDocument();
    });
  });

  it("keeps the GIF action visible when API configuration is unavailable", async () => {
    const { publicEnv } = require("@/config/env");
    publicEnv.GIPHY_API_KEY = undefined;
    render(<CreateDropActions {...defaultProps} />);

    const gifButton = screen.getByRole("button", { name: "Add GIF" });
    expect(gifButton).toBeVisible();

    await userEvent.click(gifButton);

    expect(await screen.findByTestId("gif-picker")).not.toHaveAttribute(
      "data-api-key"
    );
  });

  it("highlights metadata button when metadata is missing", () => {
    render(
      <CreateDropActions {...defaultProps} isRequiredMetadataMissing={true} />
    );

    const metadataButton = screen.getByLabelText("Add metadata");
    expect(metadataButton).toHaveClass("tw-text-[#FEDF89]");
  });

  it("highlights upload button when media is missing", () => {
    render(
      <CreateDropActions {...defaultProps} isRequiredMediaMissing={true} />
    );

    const uploadLabels = screen.getAllByLabelText("Attach files");
    expect(uploadLabels[0]).toHaveClass("tw-text-[#FEDF89]");
  });

  it("scopes action tooltips to each mounted composer", () => {
    render(
      <>
        <CreateDropActions {...defaultProps} />
        <CreateDropActions {...defaultProps} />
      </>
    );

    const uploadButtons = screen.getAllByLabelText("Attach files");
    const tooltipIds = uploadButtons.map((button) =>
      button.getAttribute("data-tooltip-id")
    );

    expect(tooltipIds).toHaveLength(2);
    expect(tooltipIds.every(Boolean)).toBe(true);
    expect(new Set(tooltipIds)).toHaveProperty("size", 2);
    expect(
      uploadButtons.every(
        (button) =>
          button.getAttribute("data-tooltip-content") === "Attach files"
      )
    ).toBe(true);
  });

  it("highlights chevron button when any required content is missing", () => {
    render(
      <CreateDropActions
        {...defaultProps}
        showOptions={false}
        isRequiredMetadataMissing={true}
        isRequiredMediaMissing={true}
      />
    );

    const buttons = screen.getAllByRole("button");
    const chevronButton = buttons.find((btn) =>
      btn.querySelector('path[d="m8.25 4.5 7.5 7.5-7.5 7.5"]')
    );
    expect(chevronButton).toHaveClass("tw-text-[#FEDF89]");
  });

  it("accepts multiple file types", () => {
    render(<CreateDropActions {...defaultProps} />);

    const fileInput = getFileInput();
    expect(fileInput).toHaveAttribute("accept", DROP_UPLOAD_ACCEPT);
    expect(fileInput).toHaveAttribute("multiple");
  });

  it("hides the storm action after storm mode starts", () => {
    render(
      <CreateDropActions
        {...defaultProps}
        isStormMode={true}
        submitting={true}
      />
    );

    expect(screen.queryByTestId("storm-button")).not.toBeInTheDocument();
  });

  it("calls breakIntoStorm when storm button is clicked", async () => {
    render(<CreateDropActions {...defaultProps} />);

    const stormButtons = screen.getAllByTestId("storm-button");
    await userEvent.click(stormButtons[0]);

    expect(defaultProps.breakIntoStorm).toHaveBeenCalled();
  });

  it("handles multiple file selection", async () => {
    render(<CreateDropActions {...defaultProps} />);

    const fileInput = getFileInput();
    const files = [
      new File(["test1"], "test1.jpg", { type: "image/jpeg" }),
      new File(["test2"], "test2.png", { type: "image/png" }),
    ];

    await userEvent.upload(fileInput, files);

    expect(defaultProps.handleFileChange).toHaveBeenCalledWith(files);
  });

  it("cleans up event listeners on unmount", async () => {
    const removeEventListenerSpy = jest.spyOn(
      globalThis,
      "removeEventListener"
    );

    const { unmount } = render(<CreateDropActions {...defaultProps} />);

    const gifButtons = screen.getAllByLabelText("Add GIF");
    await userEvent.click(gifButtons[0]);

    unmount();

    expect(removeEventListenerSpy).toHaveBeenCalledWith(
      "keydown",
      expect.any(Function)
    );

    removeEventListenerSpy.mockRestore();
  });

  it("collapses when showOptions changes to false", async () => {
    const { rerender } = render(
      <CreateDropActions {...defaultProps} showOptions={true} />
    );

    // Verify buttons are visible when showOptions is true
    expect(screen.getAllByLabelText("Attach files").length).toBeGreaterThan(0);

    // Then collapse
    rerender(<CreateDropActions {...defaultProps} showOptions={false} />);

    // When showOptions is false, only the chevron button should be visible
    const buttons = screen.getAllByRole("button");
    const chevronButton = buttons.find((btn) =>
      btn.querySelector('path[d="m8.25 4.5 7.5 7.5-7.5 7.5"]')
    );
    expect(chevronButton).toBeInTheDocument();
  });
});
