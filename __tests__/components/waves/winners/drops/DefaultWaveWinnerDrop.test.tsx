import { saveLanguagePreference } from "@/i18n/languagePreference";
import { t } from "@/i18n/messages";
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DefaultWaveWinnersDrop } from "@/components/waves/winners/drops/DefaultWaveWinnerDrop";

const mockMobileMenuOpenClick = jest.fn();
const mockWaveWinnersDropContent = jest.fn();

jest.mock("@/helpers/waves/drop.helpers", () => ({
  convertApiDropToExtendedDrop: jest.fn(() => ({
    id: "ext-drop",
    wave: { id: "wave-1" },
    serial_no: 12,
  })),
}));

jest.mock(
  "@/components/waves/winners/drops/header/WaveWinnersDropHeader",
  () => ({
    WaveWinnersDropHeader: () => <div data-testid="header" />,
  })
);
jest.mock(
  "@/components/waves/winners/drops/header/WaveWinnersDropHeaderAuthorPfp",
  () => () => <div data-testid="pfp" />
);
jest.mock(
  "@/components/waves/winners/drops/header/WaveWinnersDropHeaderTotalVotes",
  () => () => <div data-testid="votes" />
);
jest.mock(
  "@/components/waves/winners/drops/header/WaveWinnersDropHeaderVoters",
  () => (props: any) => (
    <div
      data-testid="voters"
      data-is-approval-wave={props.isApprovalWave ? "true" : undefined}
    />
  )
);
jest.mock(
  "@/components/waves/winners/drops/header/WaveWinnersDropOutcome",
  () => () => <div data-testid="outcome" />
);
jest.mock("@/components/waves/winners/drops/WaveWinnersDropContent", () => ({
  WaveWinnersDropContent: (props: unknown) => {
    mockWaveWinnersDropContent(props);
    return <div data-testid="content" />;
  },
}));
jest.mock("@/components/waves/winners/identity/WaveWinnerIdentity", () => ({
  WaveWinnerIdentity: () => <div data-testid="identity" />,
}));
jest.mock("@/components/waves/drops/WaveDropActionsOpen", () => () => (
  <button
    type="button"
    data-testid="desktop-open-action"
    onClick={(event) => event.stopPropagation()}
  >
    Open drop
  </button>
));
jest.mock(
  "@/components/content-moderation/ContentModerationDropActions",
  () => ({
    __esModule: true,
    default: ({ onReport }: { onReport: () => void }) => (
      <button type="button" onClick={onReport}>
        Report
      </button>
    ),
  })
);
jest.mock("@/components/content-moderation/ReportDropModal", () => ({
  __esModule: true,
  default: ({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) =>
    isOpen
      ? jest
          .requireActual<typeof import("react-dom")>("react-dom")
          .createPortal(
            <button type="button" onClick={onClose}>
              Cancel report
            </button>,
            document.body
          )
      : null,
}));
jest.mock("@/components/waves/drops/WaveDropMobileMenuOpen", () => ({
  __esModule: true,
  default: (props: { onOpenChange: () => void }) => (
    <button
      type="button"
      data-testid="mobile-menu"
      onClick={() => {
        mockMobileMenuOpenClick();
        props.onOpenChange();
      }}
    >
      Open drop
    </button>
  ),
}));
jest.mock(
  "@/components/utils/select/dropdown/CommonDropdownItemsMobileWrapper",
  () =>
    (props: {
      isOpen: boolean;
      setOpen: (isOpen: boolean) => void;
      children: React.ReactNode;
    }) =>
      props.isOpen ? (
        <div data-testid="mobile-wrapper">
          <button type="button" onClick={() => props.setOpen(false)}>
            Close panel
          </button>
          {props.children}
        </div>
      ) : null
);
jest.mock("@/hooks/useDeviceInfo", () => ({
  __esModule: true,
  default: jest.fn(),
}));
jest.mock("@/hooks/useLongPressInteraction", () => ({
  __esModule: true,
  default: jest.fn(),
}));
jest.mock("@/contexts/SeizeSettingsContext", () => ({
  useSeizeSettings: () => ({
    isMemesWave: () => false,
    isQuorumWave: () => false,
  }),
}));

const useDeviceInfo = require("@/hooks/useDeviceInfo").default as jest.Mock;
const useLongPressInteraction = require("@/hooks/useLongPressInteraction")
  .default as jest.Mock;

const winner = {
  place: 1,
  drop: {
    id: "drop-1",
    wave: { voting_credit_type: "REP" },
    context_profile_context: null,
    author: {},
  },
} as any;

describe("DefaultWaveWinnerDrop", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockMobileMenuOpenClick.mockClear();
    mockWaveWinnersDropContent.mockClear();
    useDeviceInfo.mockReturnValue({ hasTouchScreen: false });
    useLongPressInteraction.mockReturnValue({
      isActive: false,
      setIsActive: jest.fn(),
      touchHandlers: {},
    });
  });

  it.each([false, true])(
    "opens the winner once per activation with touch=%s",
    async (touch) => {
      useDeviceInfo.mockReturnValue({ hasTouchScreen: touch });
      const user = userEvent.setup();
      const onDropClick = jest.fn();
      render(
        <DefaultWaveWinnersDrop
          winner={{
            ...winner,
            drop: { ...winner.drop, title: null, serial_no: 12 },
          }}
          onDropClick={onDropClick}
        />
      );
      const action = screen.getByRole("button", { name: "Open Drop #12" });
      expect(action).not.toContainElement(screen.getByTestId("content"));
      await user.tab();
      expect(action).toHaveFocus();
      await user.keyboard("{Enter}");
      expect(onDropClick).toHaveBeenCalledWith(
        expect.objectContaining({ id: "ext-drop" })
      );
      expect(onDropClick).toHaveBeenCalledTimes(1);
      await user.keyboard(" ");
      expect(onDropClick).toHaveBeenCalledTimes(2);
      await user.click(action);
      expect(onDropClick).toHaveBeenCalledTimes(3);
    }
  );

  it("localizes an unknown voting unit and retains the negative sign", () => {
    const view = render(
      <DefaultWaveWinnersDrop
        winner={{
          ...winner,
          drop: {
            ...winner.drop,
            wave: { voting_credit_type: "UNKNOWN" },
            context_profile_context: { rating: -12345 },
          },
        }}
        onDropClick={jest.fn()}
      />
    );
    try {
      expect(screen.getByText("-12,345")).toBeVisible();
      expect(screen.getByText("votes")).toBeVisible();
      act(() => saveLanguagePreference("de-DE"));
      expect(screen.getByText("-12.345")).toBeVisible();
      expect(
        screen.getByText(
          t("de-DE", "memes.waveFooter.uncastPower.votesVisible")
        )
      ).toBeVisible();
    } finally {
      view.unmount();
      saveLanguagePreference(null);
    }
  });

  it("renders the winner identity section", () => {
    render(<DefaultWaveWinnersDrop winner={winner} onDropClick={jest.fn()} />);

    expect(screen.getByTestId("identity")).toBeInTheDocument();
    expect(screen.getByTestId("desktop-open-action")).toBeInTheDocument();
    expect(screen.queryByTestId("more-actions")).not.toBeInTheDocument();
  });

  it("opens from the direct action without triggering the winner card", async () => {
    const user = userEvent.setup();
    const onDropClick = jest.fn();

    render(
      <DefaultWaveWinnersDrop winner={winner} onDropClick={onDropClick} />
    );

    await user.click(screen.getByTestId("desktop-open-action"));

    expect(onDropClick).not.toHaveBeenCalled();
  });

  it("forwards content presentation to drop content", () => {
    render(
      <DefaultWaveWinnersDrop
        winner={winner}
        onDropClick={jest.fn()}
        contentPresentation="quorumCompact"
      />
    );

    expect(mockWaveWinnersDropContent).toHaveBeenCalledWith(
      expect.objectContaining({
        contentPresentation: "quorumCompact",
      })
    );
  });

  it("does not pass approval wave state to the lower voter row", () => {
    render(
      <DefaultWaveWinnersDrop
        winner={winner}
        onDropClick={jest.fn()}
        isApprovalWave={true}
      />
    );

    expect(screen.getByTestId("voters")).not.toHaveAttribute(
      "data-is-approval-wave"
    );
  });

  it("top-aligns approval identity and content with the author image", () => {
    render(
      <DefaultWaveWinnersDrop
        winner={winner}
        onDropClick={jest.fn()}
        isApprovalWave={true}
      />
    );

    const contentColumn = screen.getByTestId("header").parentElement;
    const identityRow = contentColumn?.parentElement;

    expect(contentColumn).toHaveClass("tw-gap-y-2");
    expect(identityRow).toHaveClass("tw-items-start", "tw-gap-x-3", "tw-pb-3");
  });

  it("keeps native tap behavior for touch long-press handlers", () => {
    useDeviceInfo.mockReturnValue({ hasTouchScreen: true });

    render(<DefaultWaveWinnersDrop winner={winner} onDropClick={jest.fn()} />);

    expect(useLongPressInteraction).toHaveBeenCalledWith({
      hasTouchScreen: true,
      onInteractionStart: expect.any(Function),
      preventDefault: false,
    });
  });

  it("suppresses the click that follows a long press", async () => {
    const user = userEvent.setup();
    const onDropClick = jest.fn();
    useDeviceInfo.mockReturnValue({ hasTouchScreen: true });

    const { container } = render(
      <DefaultWaveWinnersDrop winner={winner} onDropClick={onDropClick} />
    );

    const longPressOptions = useLongPressInteraction.mock.calls[0][0];
    longPressOptions.onInteractionStart();

    await user.click(container.firstElementChild as HTMLElement);
    expect(onDropClick).not.toHaveBeenCalled();

    await user.click(container.firstElementChild as HTMLElement);
    expect(onDropClick).toHaveBeenCalledTimes(1);
  });

  it.each(["Close panel", "Copy link", "Report"])(
    "handles %s after a real long press without opening the winner card",
    async (action) => {
      const user = userEvent.setup();
      const onDropClick = jest.fn();
      useDeviceInfo.mockReturnValue({ hasTouchScreen: true });
      const longPress = jest.requireActual<
        typeof import("@/hooks/useLongPressInteraction")
      >("@/hooks/useLongPressInteraction");
      useLongPressInteraction.mockImplementation(longPress.default);
      render(
        <DefaultWaveWinnersDrop winner={winner} onDropClick={onDropClick} />
      );

      const content = screen.getByTestId("content");
      jest.useFakeTimers();
      try {
        fireEvent.touchStart(content, {
          touches: [{ clientX: 5, clientY: 10 }],
        });
        act(() => {
          jest.advanceTimersByTime(longPress.DEFAULT_LONG_PRESS_DURATION_MS);
        });
        fireEvent.touchEnd(content);
      } finally {
        jest.useRealTimers();
      }

      await user.click(screen.getByRole("button", { name: action }));
      expect(screen.queryByTestId("mobile-wrapper")).not.toBeInTheDocument();
      if (action === "Copy link") {
        expect(await navigator.clipboard.readText()).toContain(
          "/waves/wave-1?serialNo=12"
        );
      }
      if (action === "Report") {
        await user.click(screen.getByRole("button", { name: "Cancel report" }));
      }
      expect(
        screen.queryByRole("button", { name: "Cancel report" })
      ).not.toBeInTheDocument();
      expect(onDropClick).not.toHaveBeenCalled();
      await user.click(content);
      expect(onDropClick).toHaveBeenCalledTimes(1);
    }
  );

  it("lets the first portal menu tap run after a long press", async () => {
    const user = userEvent.setup();
    const onDropClick = jest.fn();
    const setIsActive = jest.fn();
    useDeviceInfo.mockReturnValue({ hasTouchScreen: true });
    useLongPressInteraction.mockReturnValue({
      isActive: true,
      setIsActive,
      touchHandlers: {},
    });

    const { container } = render(
      <DefaultWaveWinnersDrop winner={winner} onDropClick={onDropClick} />
    );

    const longPressOptions = useLongPressInteraction.mock.calls[0][0];
    longPressOptions.onInteractionStart();

    await user.click(screen.getByTestId("mobile-menu"));
    expect(mockMobileMenuOpenClick).toHaveBeenCalledTimes(1);
    expect(setIsActive).toHaveBeenCalledWith(false);
    expect(onDropClick).not.toHaveBeenCalled();

    await user.click(container.firstElementChild as HTMLElement);
    expect(onDropClick).toHaveBeenCalledTimes(1);
  });
});
