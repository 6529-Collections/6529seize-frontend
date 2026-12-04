import { render, screen } from "@testing-library/react";
import { createRef, type ComponentProps } from "react";
import { WaveDropsContent } from "@/components/waves/drops/wave-drops-all/subcomponents/WaveDropsContent";

jest.mock("@/contexts/wave/UnreadDividerContext", () => ({
  useUnreadDivider: () => ({
    unreadDividerSerialNo: null,
    setUnreadDividerSerialNo: jest.fn(),
  }),
}));
jest.mock("@/components/waves/PublicWaveFeedReady", () => ({
  usePublicWaveFeedReady: jest.fn(),
}));
jest.mock(
  "@/components/waves/drops/wave-drops-all/subcomponents/WaveDropsMessageListSection",
  () => ({ WaveDropsMessageListSection: () => <div>message list</div> })
);
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));

type Props = ComponentProps<typeof WaveDropsContent>;

/** A loaded conversation with no messages. */
const props = (overrides: Partial<Props> = {}): Props => ({
  waveMessages: {
    drops: [],
    isLoading: false,
    isLoadingNextPage: false,
    isError: false,
  } as unknown as Props["waveMessages"],
  dropId: null,
  scrollContainerRef: createRef<HTMLDivElement>(),
  bottomAnchorRef: createRef<HTMLDivElement>(),
  paginationThreshold: 50,
  onTopIntersection: jest.fn(),
  onReply: jest.fn(),
  queueSerialTarget: jest.fn(),
  activeDrop: null,
  serialTarget: null,
  targetDropRef: createRef<HTMLDivElement>(),
  onQuoteClick: jest.fn(),
  isAtBottom: true,
  scrollToBottom: jest.fn(),
  typingMessage: null,
  pendingCount: 0,
  onRevealPending: jest.fn(),
  ...overrides,
});

describe("WaveDropsContent with no messages", () => {
  it("says a closed unencrypted DM has no messages", () => {
    render(<WaveDropsContent {...props({ closedLegacyDm: true })} />);
    expect(screen.getByText("No messages")).toBeInTheDocument();
    expect(screen.queryByText("Start the conversation")).toBeNull();
  });

  it("still invites the first message in waves and open DMs", () => {
    render(<WaveDropsContent {...props()} />);
    expect(screen.getByText("Start the conversation")).toBeInTheDocument();
    expect(screen.queryByText("No messages")).toBeNull();
  });
});
