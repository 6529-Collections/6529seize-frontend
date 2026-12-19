import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DefaultWaveLeaderboardDrop } from "@/components/waves/leaderboard/drops/DefaultWaveLeaderboardDrop";

jest.mock("next/navigation", () => ({
  useRouter: jest.fn(() => ({ push: jest.fn() })),
  usePathname: () => "/",
  useSearchParams: () => ({ toString: () => "", get: () => null }),
}));
jest.mock("@/hooks/drops/useDropInteractionRules", () => ({
  useDropInteractionRules: jest.fn(),
}));
jest.mock("@/hooks/useDeviceInfo", () => jest.fn());
jest.mock("@/hooks/isMobileScreen", () => jest.fn());
jest.mock("@/hooks/useLongPressInteraction", () => jest.fn());
jest.mock("@/utils/monitoring/dropOpenTiming", () => ({
  startDropOpen: jest.fn(),
}));
jest.mock("@/components/voting", () => ({
  VotingModal: ({
    isOpen,
    preferMobile,
  }: {
    readonly isOpen: boolean;
    readonly preferMobile?: boolean;
  }) => (
    <div data-testid={preferMobile ? "mobile" : "modal"}>
      {String(isOpen)}
      {isOpen && <input aria-label="Vote draft" defaultValue="0" />}
    </div>
  ),
}));
jest.mock("@/components/voting/VotingModalButton", () => (p: any) => (
  <button data-testid="vote-btn" onClick={p.onClick} />
));
jest.mock("@/components/waves/drops/WaveDropActionsOpen", () => () => (
  <button
    type="button"
    data-testid="desktop-open-action"
    onClick={(event) => event.stopPropagation()}
  />
));
jest.mock("@/components/waves/drops/WaveDropActionsOptions", () => () => (
  <button
    type="button"
    data-testid="desktop-delete-action"
    onClick={(event) => event.stopPropagation()}
  />
));
jest.mock("@/components/content-moderation/ContentModerationDropActions", () =>
  jest.fn(() => null)
);
jest.mock("@/components/content-moderation/ReportDropModal", () =>
  jest.fn(() => null)
);
jest.mock("@/components/waves/drops/WaveDropMobileMenuOpen", () => (p: any) => (
  <button
    type="button"
    data-testid="mobile-open"
    onClick={() => p.onOpenChange(false)}
  />
));
jest.mock(
  "@/components/waves/drops/WaveDropMobileMenuCopyLink",
  () => (p: any) => (
    <button
      type="button"
      data-testid="mobile-copy"
      onClick={() => p.onCopy()}
    />
  )
);
jest.mock(
  "@/components/waves/drops/WaveDropMobileMenuDelete",
  () => (p: any) => (
    <button
      type="button"
      data-testid="mobile-delete"
      onClick={() => p.onDropDeleted()}
    />
  )
);
jest.mock(
  "@/components/utils/select/dropdown/CommonDropdownItemsMobileWrapper",
  () => (p: any) =>
    p.isOpen ? (
      <div data-testid="mobile-wrapper">
        <button
          type="button"
          data-testid="mobile-backdrop"
          onClick={() => p.setOpen(false)}
        />
        {p.children}
      </div>
    ) : null
);
jest.mock(
  "@/components/waves/leaderboard/drops/header/WaveLeaderboardDropHeader",
  () => ({ WaveLeaderboardDropHeader: () => <div data-testid="header" /> })
);
jest.mock(
  "@/components/waves/leaderboard/content/WaveLeaderboardDropContent",
  () => ({
    WaveLeaderboardDropContent: () => (
      <div data-testid="content">
        <span>Selectable caption</span>
        <a href="#artist">
          <svg data-testid="artist-icon" aria-hidden="true" />
          Artist
        </a>
      </div>
    ),
  })
);
jest.mock(
  "@/components/waves/leaderboard/drops/header/WaveleaderboardDropRaters",
  () => ({
    WaveLeaderboardDropRaters: () => (
      <button
        type="button"
        data-testid="vote-details-trigger"
        onClick={(event) => event.stopPropagation()}
      >
        vote details
      </button>
    ),
  })
);

const useRules = require("@/hooks/drops/useDropInteractionRules")
  .useDropInteractionRules as jest.Mock;
const useDeviceInfo = require("@/hooks/useDeviceInfo") as jest.Mock;
const useIsMobileScreen = require("@/hooks/isMobileScreen") as jest.Mock;
const useLongPressInteraction =
  require("@/hooks/useLongPressInteraction") as jest.Mock;
const { startDropOpen } = require("@/utils/monitoring/dropOpenTiming") as {
  startDropOpen: jest.Mock;
};

const wave = { id: "w1" } as any;
const drop = {
  id: "d1",
  wave,
  rank: 1,
  author: {
    handle: "testuser",
    pfp: null,
    level: 1,
    cic: 0,
  },
  created_at: new Date().toISOString(),
} as any;

beforeEach(() => {
  jest.clearAllMocks();
  useLongPressInteraction.mockReturnValue({
    isActive: false,
    setIsActive: jest.fn(),
    touchHandlers: {},
  });
});

test("opens voting modal when button clicked", async () => {
  const user = userEvent.setup();
  useRules.mockReturnValue({ canShowVote: true, canDelete: true });
  useDeviceInfo.mockReturnValue({ hasTouchScreen: false });
  useIsMobileScreen.mockReturnValue(false);
  render(<DefaultWaveLeaderboardDrop drop={drop} onDropClick={jest.fn()} />);
  expect(screen.getByTestId("modal")).toHaveTextContent("false");
  await user.click(screen.getByTestId("vote-btn"));
  expect(screen.getByTestId("modal")).toHaveTextContent("true");
  expect(screen.getByTestId("desktop-open-action")).toBeInTheDocument();
  expect(screen.getByTestId("desktop-delete-action")).toBeInTheDocument();
  expect(screen.queryByTestId("more-actions")).not.toBeInTheDocument();
});

test("keeps direct desktop actions from triggering the leaderboard card", async () => {
  const user = userEvent.setup();
  const onDropClick = jest.fn();
  useRules.mockReturnValue({ canShowVote: true, canDelete: true });
  useDeviceInfo.mockReturnValue({ hasTouchScreen: false });
  useIsMobileScreen.mockReturnValue(false);

  render(<DefaultWaveLeaderboardDrop drop={drop} onDropClick={onDropClick} />);

  await user.click(screen.getByTestId("desktop-open-action"));
  await user.click(screen.getByTestId("desktop-delete-action"));

  expect(onDropClick).not.toHaveBeenCalled();
});

test("uses mobile modal and keeps only the direct open action without delete permission", () => {
  useRules.mockReturnValue({ canShowVote: true, canDelete: false });
  useDeviceInfo.mockReturnValue({ hasTouchScreen: false });
  useIsMobileScreen.mockReturnValue(true);
  useLongPressInteraction.mockReturnValue({
    isActive: false,
    setIsActive: jest.fn(),
    touchHandlers: {},
  });
  render(<DefaultWaveLeaderboardDrop drop={drop} onDropClick={jest.fn()} />);
  expect(screen.getByTestId("mobile")).toHaveTextContent("false");
  expect(screen.getByTestId("desktop-open-action")).toBeInTheDocument();
  expect(screen.queryByTestId("desktop-delete-action")).not.toBeInTheDocument();
});

test("keeps the open vote draft when the mobile preference changes", () => {
  useRules.mockReturnValue({ canShowVote: true, canDelete: false });
  useDeviceInfo.mockReturnValue({ hasTouchScreen: false });
  useIsMobileScreen.mockReturnValue(false);
  const onDropClick = jest.fn();
  const { rerender } = render(
    <DefaultWaveLeaderboardDrop drop={drop} onDropClick={onDropClick} />
  );
  fireEvent.click(screen.getByTestId("vote-btn"));
  const draft = screen.getByRole("textbox", { name: "Vote draft" });
  fireEvent.change(draft, { target: { value: "42" } });

  useIsMobileScreen.mockReturnValue(true);
  rerender(
    <DefaultWaveLeaderboardDrop drop={drop} onDropClick={onDropClick} />
  );

  expect(screen.getByTestId("mobile")).toHaveTextContent("true");
  expect(screen.getByRole("textbox", { name: "Vote draft" })).toBe(draft);
  expect(draft).toHaveValue("42");
});

test("keeps proposal cards on their read-full path without a duplicate open action", () => {
  useRules.mockReturnValue({ canShowVote: true, canDelete: true });
  useDeviceInfo.mockReturnValue({ hasTouchScreen: false });
  useIsMobileScreen.mockReturnValue(false);

  render(
    <DefaultWaveLeaderboardDrop
      drop={drop}
      onDropClick={jest.fn()}
      contentPresentation="proposalCard"
    />
  );

  expect(screen.queryByTestId("desktop-open-action")).not.toBeInTheDocument();
  expect(screen.getByTestId("desktop-delete-action")).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Open Untitled drop" })
  ).not.toBeInTheDocument();
});

test("keeps native touch scrolling enabled for long-press handlers", () => {
  useRules.mockReturnValue({ canShowVote: true, canDelete: false });
  useDeviceInfo.mockReturnValue({ hasTouchScreen: true });
  useIsMobileScreen.mockReturnValue(true);

  render(<DefaultWaveLeaderboardDrop drop={drop} onDropClick={jest.fn()} />);

  expect(useLongPressInteraction).toHaveBeenCalledWith(
    expect.objectContaining({
      hasTouchScreen: true,
      preventDefault: false,
    })
  );
});

test("opens drop on normal card click", () => {
  useRules.mockReturnValue({ canShowVote: true, canDelete: false });
  useDeviceInfo.mockReturnValue({ hasTouchScreen: true });
  useIsMobileScreen.mockReturnValue(true);
  const onDropClick = jest.fn();

  const { container } = render(
    <DefaultWaveLeaderboardDrop drop={drop} onDropClick={onDropClick} />
  );

  fireEvent.click(container.firstElementChild as HTMLElement);

  expect(startDropOpen).toHaveBeenCalledWith({
    dropId: "d1",
    waveId: "w1",
    source: "leaderboard_list",
    isMobile: true,
  });
  expect(onDropClick).toHaveBeenCalledWith(drop);
});

test.each([false, true])(
  "opens the named card once per activation with touch=%s",
  async (touch) => {
    useRules.mockReturnValue({ canShowVote: true, canDelete: false });
    useDeviceInfo.mockReturnValue({ hasTouchScreen: touch });
    useIsMobileScreen.mockReturnValue(touch);
    const user = userEvent.setup();
    const onDropClick = jest.fn();
    const entry = { ...drop, title: "Field Study" };
    render(
      <DefaultWaveLeaderboardDrop drop={entry} onDropClick={onDropClick} />
    );

    const action = screen.getByRole("button", { name: "Open Field Study" });
    expect(action).toHaveAttribute("type", "button");
    expect(action).not.toContainElement(
      screen.getByRole("link", { name: "Artist" })
    );
    await user.tab();
    expect(action).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(onDropClick).toHaveBeenCalledWith(entry);
    expect(onDropClick).toHaveBeenCalledTimes(1);
    expect(startDropOpen).toHaveBeenCalledWith({
      dropId: entry.id,
      waveId: entry.wave.id,
      source: "leaderboard_list",
      isMobile: touch,
    });
    expect(startDropOpen).toHaveBeenCalledTimes(1);
    await user.keyboard(" ");
    expect(onDropClick).toHaveBeenCalledTimes(2);
    expect(startDropOpen).toHaveBeenCalledTimes(2);
    await user.click(action);
    expect(onDropClick).toHaveBeenCalledTimes(3);
    expect(startDropOpen).toHaveBeenCalledTimes(3);
  }
);

test("preserves links, voting and selection without routing through the card", async () => {
  useRules.mockReturnValue({ canShowVote: true, canDelete: false });
  useDeviceInfo.mockReturnValue({ hasTouchScreen: false });
  useIsMobileScreen.mockReturnValue(false);
  const user = userEvent.setup();
  const onDropClick = jest.fn();
  const onVoteClick = jest.fn();
  render(
    <DefaultWaveLeaderboardDrop
      drop={drop}
      onDropClick={onDropClick}
      onVoteClick={onVoteClick}
    />
  );
  await user.click(screen.getByTestId("artist-icon"));
  await user.click(screen.getByTestId("vote-btn"));
  expect(onVoteClick).toHaveBeenCalledTimes(1);

  const caption = screen.getByText("Selectable caption");
  const selection = globalThis.getSelection()!;
  const range = document.createRange();
  range.selectNodeContents(caption);
  selection.removeAllRanges();
  selection.addRange(range);
  try {
    fireEvent.click(caption);
    expect(onDropClick).not.toHaveBeenCalled();
    expect(startDropOpen).not.toHaveBeenCalled();
  } finally {
    selection.removeAllRanges();
  }
  await user.click(caption);
  expect(onDropClick).toHaveBeenCalledTimes(1);
});

test("does not open drop when vote details trigger is clicked", () => {
  useRules.mockReturnValue({ canShowVote: true, canDelete: false });
  useDeviceInfo.mockReturnValue({ hasTouchScreen: false });
  useIsMobileScreen.mockReturnValue(false);
  const onDropClick = jest.fn();

  render(<DefaultWaveLeaderboardDrop drop={drop} onDropClick={onDropClick} />);

  fireEvent.click(screen.getByTestId("vote-details-trigger"));

  expect(startDropOpen).not.toHaveBeenCalled();
  expect(onDropClick).not.toHaveBeenCalled();
});

test("does not open drop from synthetic click after long press", () => {
  useRules.mockReturnValue({ canShowVote: true, canDelete: false });
  useDeviceInfo.mockReturnValue({ hasTouchScreen: true });
  useIsMobileScreen.mockReturnValue(true);
  const onDropClick = jest.fn();

  const { container } = render(
    <DefaultWaveLeaderboardDrop drop={drop} onDropClick={onDropClick} />
  );
  const hookOptions = useLongPressInteraction.mock.calls[0][0];

  hookOptions.onInteractionStart();
  fireEvent.click(container.firstElementChild as HTMLElement);

  expect(startDropOpen).not.toHaveBeenCalled();
  expect(onDropClick).not.toHaveBeenCalled();
});

test("consumes synthetic click from portaled mobile menu after long press", () => {
  const setIsActive = jest.fn();
  useRules.mockReturnValue({ canShowVote: true, canDelete: false });
  useDeviceInfo.mockReturnValue({ hasTouchScreen: true });
  useIsMobileScreen.mockReturnValue(true);
  useLongPressInteraction.mockReturnValue({
    isActive: true,
    setIsActive,
    touchHandlers: {},
  });
  const onDropClick = jest.fn();

  render(<DefaultWaveLeaderboardDrop drop={drop} onDropClick={onDropClick} />);
  const hookOptions = useLongPressInteraction.mock.calls[0][0];

  hookOptions.onInteractionStart();
  fireEvent.click(screen.getByTestId("mobile-backdrop"));

  expect(setIsActive).not.toHaveBeenCalled();
  expect(startDropOpen).not.toHaveBeenCalled();
  expect(onDropClick).not.toHaveBeenCalled();
});

test("allows real mobile menu tap after pending long-press click is cleared", () => {
  const setIsActive = jest.fn();
  useRules.mockReturnValue({ canShowVote: true, canDelete: false });
  useDeviceInfo.mockReturnValue({ hasTouchScreen: true });
  useIsMobileScreen.mockReturnValue(true);
  useLongPressInteraction.mockReturnValue({
    isActive: true,
    setIsActive,
    touchHandlers: {},
  });

  render(<DefaultWaveLeaderboardDrop drop={drop} onDropClick={jest.fn()} />);
  const hookOptions = useLongPressInteraction.mock.calls[0][0];
  const mobileOpen = screen.getByTestId("mobile-open");

  hookOptions.onInteractionStart();
  fireEvent.touchStart(mobileOpen);
  fireEvent.click(mobileOpen);

  expect(setIsActive).toHaveBeenCalledWith(false);
});

test("shows copy link in the touch action sheet", () => {
  useRules.mockReturnValue({ canShowVote: true, canDelete: false });
  useDeviceInfo.mockReturnValue({ hasTouchScreen: true });
  useIsMobileScreen.mockReturnValue(true);
  useLongPressInteraction.mockReturnValue({
    isActive: true,
    setIsActive: jest.fn(),
    touchHandlers: {},
  });

  render(<DefaultWaveLeaderboardDrop drop={drop} onDropClick={jest.fn()} />);

  expect(screen.getByTestId("mobile-copy")).toBeInTheDocument();
});
