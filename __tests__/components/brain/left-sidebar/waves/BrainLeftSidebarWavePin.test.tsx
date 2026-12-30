import { t } from "@/i18n/messages";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import BrainLeftSidebarWavePin from "@/components/brain/left-sidebar/waves/BrainLeftSidebarWavePin";
import {
  MAX_PINNED_WAVES,
  usePinnedWavesServer,
} from "@/hooks/usePinnedWavesServer";
import { useAuth } from "@/components/auth/Auth";
import { formatInteger } from "@/i18n/format";
import { SUPPORTED_LOCALES } from "@/i18n/locales";

// Mock ResizeObserver
global.ResizeObserver = jest.fn().mockImplementation(() => ({
  observe: jest.fn(),
  unobserve: jest.fn(),
  disconnect: jest.fn(),
}));

// Mock react-tooltip
jest.mock("react-tooltip", () => ({
  Tooltip: ({ children, content, id }: any) => (
    <div data-testid={`tooltip-${id}`} role="tooltip">
      {content}
      {children}
    </div>
  ),
}));
jest.mock("@fortawesome/react-fontawesome", () => ({
  FontAwesomeIcon: () => <svg data-testid="icon" />,
}));
jest.mock("@/hooks/usePinnedWavesServer");
jest.mock("@/components/auth/Auth");

const addPinnedWave = jest.fn();
const removePinnedWave = jest.fn();
const setToast = jest.fn();

type AuthMock = {
  readonly setToast: typeof setToast;
  readonly connectedProfile: { readonly handle: string } | null;
  readonly activeProfileProxy: { readonly id: string } | null;
};

const connectedAuth: AuthMock = {
  setToast,
  connectedProfile: { handle: "testuser" },
  activeProfileProxy: null,
};
const loggedOutAuth: AuthMock = {
  setToast,
  connectedProfile: null,
  activeProfileProxy: null,
};
const proxyAuth: AuthMock = {
  setToast,
  connectedProfile: { handle: "testuser" },
  activeProfileProxy: { id: "proxy-1" },
};
const mockedUsePinnedWavesServer = usePinnedWavesServer as jest.Mock;
const mockedUseAuth = useAuth as jest.Mock;

function setup(
  isPinned = false,
  storedPinned: string[] = [],
  canPinWave = (waveId: string) => isPinned || !storedPinned.includes(waveId),
  auth: AuthMock = connectedAuth,
  compact = false
) {
  mockedUsePinnedWavesServer.mockReturnValue({
    pinWave: addPinnedWave,
    unpinWave: removePinnedWave,
    pinnedIds: storedPinned,
    isOperationInProgress: jest.fn().mockReturnValue(false),
    canPinWave: jest.fn().mockImplementation(canPinWave),
  });
  mockedUseAuth.mockReturnValue(auth);
  return render(
    <BrainLeftSidebarWavePin waveId="1" isPinned={isPinned} compact={compact} />
  );
}

describe("BrainLeftSidebarWavePin", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    addPinnedWave.mockReset().mockResolvedValue(undefined);
    removePinnedWave.mockReset().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "maxTouchPoints", {
      configurable: true,
      value: 0,
    });
    localStorage.clear();
  });

  it.each(SUPPORTED_LOCALES)(
    "keeps pin labels and limit feedback available for %s",
    async (locale) => {
      const languages = jest
        .spyOn(navigator, "languages", "get")
        .mockReturnValue([locale]);
      try {
        setup(false, [], () => false);
        const count = formatInteger(locale, MAX_PINNED_WAVES);
        const button = screen.getByRole("button", {
          name: t(locale, "waves.sidebar.pinControl.pinAriaLabel"),
        });
        await userEvent.setup().click(button);
        expect(button).toHaveAttribute(
          "data-tooltip-content",
          t(locale, "waves.sidebar.pinControl.limitTooltip", { count })
        );
        expect(setToast).toHaveBeenCalledWith({
          type: "error",
          message: t(locale, "waves.sidebar.pinControl.limitMessage", {
            count,
          }),
        });
      } finally {
        languages.mockRestore();
      }
    }
  );

  it("does not render pin button for logged-out users", () => {
    const { container } = setup(false, [], undefined, loggedOutAuth);
    expect(container.firstChild).toBeNull();
    expect(
      screen.queryByRole("button", { name: /pin wave/i })
    ).not.toBeInTheDocument();
  });

  it("does not render pin button for proxy users", () => {
    const { container } = setup(false, [], undefined, proxyAuth);
    expect(container.firstChild).toBeNull();
    expect(
      screen.queryByRole("button", { name: /pin wave/i })
    ).not.toBeInTheDocument();
  });

  it("unpins wave when already pinned", async () => {
    const user = userEvent.setup();
    setup(true, ["1"]);
    await user.click(screen.getByRole("button", { name: /unpin wave/i }));
    expect(removePinnedWave).toHaveBeenCalledWith("1");
    expect(addPinnedWave).not.toHaveBeenCalled();
  });

  it("pins wave when under max limit", async () => {
    const user = userEvent.setup();
    setup(false, []);
    await user.click(screen.getByRole("button", { name: /pin wave/i }));
    expect(addPinnedWave).toHaveBeenCalledWith("1");
    expect(removePinnedWave).not.toHaveBeenCalled();
  });

  it.each([true, false])(
    "shows a failure when the async pin action rejects (pinned: %s)",
    async (isPinned) => {
      const error = new Error("Network request failed");
      const consoleError = jest
        .spyOn(console, "error")
        .mockImplementation(() => {});
      try {
        (isPinned ? removePinnedWave : addPinnedWave).mockRejectedValue(error);
        setup(isPinned, isPinned ? ["1"] : []);
        await userEvent.setup().click(
          screen.getByRole("button", {
            name: isPinned ? "Unpin wave" : "Pin wave",
          })
        );
        await waitFor(() =>
          expect(setToast).toHaveBeenCalledWith(
            expect.objectContaining({
              type: "error",
              title: isPinned
                ? "Couldn't unpin this wave."
                : "Couldn't pin this wave.",
            })
          )
        );
      } finally {
        consoleError.mockRestore();
      }
    }
  );

  it("collapses compact desktop row width until row hover or direct keyboard focus", () => {
    setup(false, [], undefined, connectedAuth, true);
    const button = screen.getByRole("button", { name: /pin wave/i });

    expect(button).toHaveClass("tw-h-7");
    expect(button).toHaveClass("tw-w-0");
    expect(button).toHaveClass("desktop-hover:group-hover:tw-w-7");
    expect(button).toHaveClass("focus-visible:tw-w-7");
    expect(button).toHaveClass("touch-only:tw-w-7");
    expect(button).not.toHaveClass("group-focus-within:tw-w-7");
    expect(button).not.toHaveClass("focus:tw-w-7");
    expect(button.querySelector("svg")).toHaveClass("tw-size-3.5");
  });

  it("hides pinned desktop controls until row hover or direct keyboard focus", () => {
    setup(true, ["1"]);
    const button = screen.getByRole("button", { name: /unpin wave/i });

    expect(button).toHaveClass("tw-opacity-0");
    expect(button).toHaveClass("desktop-hover:group-hover:tw-opacity-100");
    expect(button).toHaveClass("focus-visible:tw-opacity-100");
    expect(button).toHaveClass("touch-only:tw-opacity-100");
    expect(button).not.toHaveClass("group-focus-within:tw-opacity-100");
    expect(button).not.toHaveClass("focus:tw-opacity-100");
  });

  it.each([true, false])(
    "keeps touch pin controls visible with a large target (pinned: %s)",
    (isPinned) => {
      Object.defineProperty(navigator, "maxTouchPoints", {
        configurable: true,
        value: 1,
      });
      setup(isPinned, isPinned ? ["1"] : [], undefined, connectedAuth, true);
      const button = screen.getByRole("button", {
        name: isPinned ? "Unpin wave" : "Pin wave",
      });

      expect(button).toHaveClass("tw-opacity-100");
      expect(button).toHaveClass("tw-size-11");
      expect(button.querySelector("svg")).toHaveClass("tw-size-3.5");
      expect(button).toHaveAttribute("aria-pressed", String(isPinned));
      expect(button.querySelector("svg")).toHaveAttribute(
        "fill",
        isPinned ? "currentColor" : "none"
      );
    }
  );

  it("renders the pin tooltip outside the sidebar list so sticky filters cannot cover it", () => {
    const { container } = setup();

    const tooltip = screen.getByTestId("tooltip-wave-pin-1");
    expect(tooltip.parentElement).toBe(document.body);
    expect(container).not.toContainElement(tooltip);
    expect(screen.getByRole("button", { name: "Pin wave" })).toHaveAttribute(
      "data-tooltip-id",
      "wave-pin-1"
    );
  });

  it("skips the hover tooltip on touch devices", () => {
    Object.defineProperty(navigator, "maxTouchPoints", {
      configurable: true,
      value: 1,
    });
    setup();

    expect(screen.getByRole("button", { name: "Pin wave" })).toBeVisible();
    expect(screen.queryByTestId("tooltip-wave-pin-1")).toBeNull();
  });

  it("shows tooltip and does not pin when max limit reached", async () => {
    const user = userEvent.setup();
    const maxList = Array(MAX_PINNED_WAVES).fill("x");
    setup(false, maxList, () => false);
    const button = screen.getByRole("button", { name: /pin wave/i });

    expect(button).not.toHaveAttribute("data-tooltip-content");

    await user.click(button);
    expect(addPinnedWave).not.toHaveBeenCalled();
    expect(setToast).toHaveBeenCalledWith({
      type: "error",
      message: `Maximum ${MAX_PINNED_WAVES} pinned waves allowed`,
    });
    expect(screen.getByRole("button", { name: /pin wave/i })).toHaveAttribute(
      "data-tooltip-content",
      `Max ${MAX_PINNED_WAVES} pinned waves. Unpin another wave first.`
    );
  });
});
