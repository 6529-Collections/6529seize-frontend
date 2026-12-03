import { render, screen } from "@testing-library/react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/Auth";
import { useNotificationsContext } from "@/components/notifications/NotificationsContext";
import WaveDropsAll from "@/components/waves/drops/wave-drops-all";
import { isWaveDirectMessage } from "@/helpers/waves/wave.helpers";
import { useScrollBehavior } from "@/hooks/useScrollBehavior";
import { useVirtualizedWaveDrops } from "@/hooks/useVirtualizedWaveDrops";
import { useWaveBoostedDrops } from "@/hooks/useWaveBoostedDrops";
import { useWaveIsTyping } from "@/hooks/useWaveIsTyping";

const CUTOFF = Date.parse("2026-12-01T00:00:00Z");
let mockNow = CUTOFF;

jest.mock("@/config/e2eeEnv", () => ({
  ...jest.requireActual("@/config/e2eeEnv"),
  isE2eeEnabled: () => true,
}));
jest.mock("@/components/e2ee/useE2eeNow", () => ({
  useE2eeNow: () => mockNow,
}));
jest.mock("@/helpers/waves/wave.helpers", () => ({
  ...jest.requireActual("@/helpers/waves/wave.helpers"),
  isWaveDirectMessage: jest.fn(),
}));
jest.mock("@/hooks/useVirtualizedWaveDrops");
jest.mock(
  "@/components/waves/drops/reply-threads/WaveReplyThreadsContext",
  () => ({
    ...jest.requireActual(
      "@/components/waves/drops/reply-threads/WaveReplyThreadsContext"
    ),
    useWaveReplyThreads: jest.fn(() => null),
  })
);
jest.mock("@/services/api/drop-reply-thread-target-api");
jest.mock("@/hooks/useScrollBehavior");
jest.mock("@/hooks/useWaveIsTyping");
jest.mock("@/hooks/useWaveBoostedDrops");
jest.mock("@/components/notifications/NotificationsContext");
jest.mock("@/components/auth/Auth");
jest.mock("@/utils/monitoring/mobileLaunchTiming", () => ({
  markMobileLaunchStep: jest.fn(),
}));
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: () => ({ address: undefined }),
}));
jest.mock("@/services/api/common-api");
jest.mock("@/services/auth/auth.utils", () => ({
  getAuthJwt: jest.fn(() => null),
}));
jest.mock("next/navigation");
jest.mock("@/hooks/useDeviceInfo", () => ({
  __esModule: true,
  default: () => ({
    isAppleMobile: false,
    isMobileDevice: false,
    hasTouchScreen: false,
    isApp: false,
  }),
}));

beforeEach(() => {
  mockNow = CUTOFF;
  jest.mocked(useVirtualizedWaveDrops).mockReturnValue({
    waveMessages: {
      isLoading: false,
      isLoadingNextPage: false,
      hasNextPage: false,
      hasMoreLocal: false,
      drops: [],
    },
    fetchNextPage: jest.fn(),
    waitAndRevealDrop: jest.fn(),
  } as unknown as ReturnType<typeof useVirtualizedWaveDrops>);
  jest.mocked(useScrollBehavior).mockReturnValue({
    scrollContainerRef: { current: document.createElement("div") },
    scrollContainerCallbackRef: jest.fn(),
    bottomAnchorRef: { current: document.createElement("div") },
    bottomAnchorCallbackRef: jest.fn(),
    isAtBottom: true,
    shouldPinToBottom: true,
    scrollIntent: "pinned",
    scrollToVisualBottom: jest.fn(),
    forcePinToBottom: jest.fn(),
  } as unknown as ReturnType<typeof useScrollBehavior>);
  jest.mocked(useRouter).mockReturnValue({
    push: jest.fn(),
  } as unknown as ReturnType<typeof useRouter>);
  jest.mocked(useNotificationsContext).mockReturnValue({
    removeWaveDeliveredNotifications: jest.fn(),
  } as unknown as ReturnType<typeof useNotificationsContext>);
  jest.mocked(useAuth).mockReturnValue({
    connectedProfile: null,
    activeProfileProxy: null,
  } as unknown as ReturnType<typeof useAuth>);
  jest.mocked(useWaveIsTyping).mockReturnValue("");
  jest.mocked(useWaveBoostedDrops).mockReturnValue({
    data: undefined,
  } as unknown as ReturnType<typeof useWaveBoostedDrops>);
});

const renderEmptyList = (waveId: string) =>
  render(
    <WaveDropsAll
      waveId={waveId}
      dropId={null}
      onReply={jest.fn()}
      activeDrop={null}
      initialDrop={null}
    />
  );

describe("WaveDropsAll with no messages", () => {
  it("says a closed unencrypted DM has no messages", () => {
    jest.mocked(isWaveDirectMessage).mockReturnValue(true);
    renderEmptyList("dm-wave");
    expect(screen.getByText("No messages")).toBeInTheDocument();
    expect(screen.queryByText("Start the conversation")).toBeNull();
  });

  it("still invites the first message in an open DM", () => {
    mockNow = CUTOFF - 60_000;
    jest.mocked(isWaveDirectMessage).mockReturnValue(true);
    renderEmptyList("dm-wave");
    expect(screen.getByText("Start the conversation")).toBeInTheDocument();
    expect(screen.queryByText("No messages")).toBeNull();
  });

  it("still invites the first message in a wave", () => {
    jest.mocked(isWaveDirectMessage).mockReturnValue(false);
    renderEmptyList("public-wave");
    expect(screen.getByText("Start the conversation")).toBeInTheDocument();
    expect(screen.queryByText("No messages")).toBeNull();
  });
});
